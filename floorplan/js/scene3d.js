// Builds and renders the 3D apartment from the plan state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { floorTexture } from './textures.js';
import { buildFurniture, CATALOG, BULBS, resolve } from './furniture.js';
import * as MT from './materials.js';
import { insetPolygon, matchOpening, centroid, signedArea, bbox } from './geom.js';

// A look-at point toward `to`, tilted down by a gentle fixed angle (radians).
function levelTarget(from, to, eyeY, tilt = 0.17) {
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz) || 1;
  return [from[0] + (dx / L) * 10, eyeY - Math.tan(tilt) * 10, from[1] + (dz / L) * 10];
}

const LIGHT = BULBS;

// Sun position / color for a time of day (hours, 0 to 24).
export function sunFor(t, angleDeg = 0) {
  const f = (t - 6) / 12; // 0 = sunrise, 1 = sunset
  const up = f > -0.04 && f < 1.04;
  const el = Math.sin(Math.PI * Math.max(0, Math.min(1, f))) * 1.05; // max ~60 degrees
  const az = Math.PI * Math.max(0, Math.min(1, f));
  const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.max(0.05, Math.sin(el)), 0.55 * Math.cos(el) + 0.2).normalize();
  // angleDeg: where the midday sun sits relative to the plan (0 top, 90 right, 180 bottom, 270 left)
  dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), ((180 - angleDeg) * Math.PI) / 180);
  const k = Math.max(0, Math.min(1, Math.sin(el) / 0.45)); // 0 near horizon, 1 by mid morning
  const color = new THREE.Color('#ff9b54').lerp(new THREE.Color('#fff4e4'), k);
  const intensity = up ? 3.6 * Math.min(1, Math.sin(el) * 4) : 0;
  const day = up ? Math.min(1, Math.sin(el) * 3) : 0;
  const skyTop = new THREE.Color('#0d1424').lerp(new THREE.Color(k < 0.5 && up ? '#5b7db5' : '#6fa6dc'), day);
  const skyBottom = new THREE.Color('#1f2638').lerp(new THREE.Color(k < 0.6 && up ? '#f4b98a' : '#d9ebf7'), day);
  return { dir, color, intensity, day, skyTop: '#' + skyTop.getHexString(), skyBottom: '#' + skyBottom.getHexString() };
}

export class Scene3D {
  constructor(container) {
    this.container = container;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    RectAreaLightUniformsLib.init();
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    r.domElement.style.touchAction = 'none';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e7e2da');
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
    this.camera.position.set(0, 40, 40);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 4; this.controls.maxDistance = 220;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener('start', () => { this._userMoved = true; });

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.mode = 'orbit';
    this.views = { overview: null, rooms: {} };
    this.currentView = null;
    this.yaw = 0; this.pitch = 0;
    this.cx = 0; this.cz = 0;

    // Post processing: ambient occlusion (soft contact shadows) + a gentle glow on bright lights.
    this.quality = 'high';
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = new GTAOPass(this.scene, this.camera, 300, 200);
    this.gtao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.4, thickness: 1.5, scale: 1.1, samples: 16 });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
    this.gtao.blendIntensity = 0.9;
    this.composer.addPass(this.gtao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(300, 200), 0.35, 0.5, 2.2);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this._bindLook();
    this.selGroup = new THREE.Group();
    this.scene.add(this.selGroup);
    this.selMat = new THREE.MeshBasicMaterial({ color: '#ff7a2e', toneMapped: false });
    this._bindPick();
    this.dirty = true;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      requestAnimationFrame(loop);
      if (!this.container.offsetParent) return;
      if (this.mode === 'orbit' && this.controls.update()) this.dirty = true;
      if (!this.dirty) return;
      this.dirty = false;
      this.render();
    };
    loop();
  }

  render() {
    if (this.quality === 'high') this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  setQuality(q) {
    this.quality = q === 'fast' ? 'fast' : 'high';
    this.renderer.setPixelRatio(this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    if (this.mode === 'orbit' && this.currentView && !this._userMoved) this._placeOrbit(this.currentView);
  }

  _bindLook() {
    const el = this.renderer.domElement;
    let drag = null;
    const pts = new Map();
    el.addEventListener('pointerdown', e => {
      if (this.mode !== 'eye') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY };
      if (pts.size === 2) { const [a, b] = [...pts.values()]; drag.pinch = Math.hypot(a.x - b.x, a.y - b.y); drag.fov = this.camera.fov; }
    });
    el.addEventListener('pointermove', e => {
      if (this.mode !== 'eye' || !drag) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && drag.pinch) {
        const [a, b] = [...pts.values()];
        const dd = Math.hypot(a.x - b.x, a.y - b.y);
        this.setFov(drag.fov * (drag.pinch / dd));
        return;
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      this.yaw += dx * 0.0045; this.pitch += dy * 0.0045;
      this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch));
      this._applyLook();
    });
    const up = e => { pts.delete(e.pointerId); if (!pts.size) drag = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => {
      if (this.mode !== 'eye') return;
      e.preventDefault();
      this.setFov(this.camera.fov + e.deltaY * 0.03);
    }, { passive: false });
  }

  setFov(f) { this.camera.fov = Math.max(30, Math.min(105, f)); this.camera.updateProjectionMatrix(); this.dirty = true; }
  _applyLook() { this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.dirty = true; }

  setView(v) {
    if (!v) v = this.views.overview;
    if (!v) return;
    const newMode = v.kind === 'eye' ? 'eye' : 'orbit';
    const rebuild = newMode !== this.mode;
    this.mode = newMode;
    this.currentView = v;
    this.dirty = true;
    if (rebuild && this.state) this.build(this.state);
    const cam = this.camera;
    cam.position.set(...v.pos);
    this._userMoved = false;
    if (newMode === 'eye') {
      this.controls.enabled = false;
      cam.fov = v.fov || 70; cam.updateProjectionMatrix();
      const d = new THREE.Vector3(...v.target).sub(cam.position);
      this.yaw = Math.atan2(-d.x, -d.z);
      this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      this._applyLook();
    } else {
      this.controls.enabled = true;
      cam.fov = 50; cam.updateProjectionMatrix();
      this._placeOrbit(v);
    }
  }

  _placeOrbit(v) {
    // pull back on narrow viewports so the whole target fits
    const cam = this.camera, tg = new THREE.Vector3(...v.target);
    const k = Math.max(1, 1.15 / Math.max(0.3, cam.aspect));
    cam.position.set(...v.pos).sub(tg).multiplyScalar(k).add(tg);
    this.controls.target.copy(tg);
    cam.lookAt(tg);
    this.controls.update();
  }

  snapshot() {
    this.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  // Render the current view at an exact size (for Full HD / 4K pictures), then restore.
  renderImage(w, h) {
    const r = this.renderer, pr = r.getPixelRatio(), cam = this.camera, aspect = cam.aspect;
    const sel = this.selGroup.visible; this.selGroup.visible = false;
    r.setPixelRatio(1); r.setSize(w, h, false);
    this.composer.setPixelRatio(1); this.composer.setSize(w, h);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    this.render();
    const url = r.domElement.toDataURL('image/jpeg', 0.93);
    this.selGroup.visible = sel;
    r.setPixelRatio(pr); cam.aspect = aspect; cam.updateProjectionMatrix();
    this.resize();
    return url;
  }

  // ---- picking: click things in 3D to select them
  _pickAt(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this._ray = this._ray || new THREE.Raycaster();
    this._ray.setFromCamera(v, this.camera);
    const hits = this._ray.intersectObject(this.root, true);
    for (const hgt of hits) {
      let o = hgt.object;
      if (o.material && o.material.transparent && o.material.opacity < 0.5) continue; // see through glass
      while (o && !o.userData.pick) o = o.parent;
      if (o) return o.userData.pick;
    }
    return null;
  }

  _bindPick() {
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
    el.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
      const pick = this._pickAt(e.clientX, e.clientY);
      if (down.b === 0 && this.onPick) this.onPick(pick, e);
      if (down.b === 2 && this.onContext) this.onContext(pick, e);
      down = null;
    });
    el.addEventListener('dblclick', e => { const pick = this._pickAt(e.clientX, e.clientY); if (pick && this.onDblPick) this.onDblPick(pick); });
    let raf = 0;
    el.addEventListener('pointermove', e => {
      if (e.buttons || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const pick = this._pickAt(e.clientX, e.clientY);
        el.style.cursor = pick && pick.type !== 'room' ? 'pointer' : this.mode === 'eye' ? 'grab' : '';
        if (this.onHover) this.onHover(pick, e);
      });
    });
    el.addEventListener('pointerleave', () => { if (this.onHover) this.onHover(null); });
  }

  setSelection(sel) { this.selection = sel; this._drawSel(); }

  // An orange outline on the floor around the selected furniture or room.
  _drawSel() {
    const grp = this.selGroup;
    while (grp.children.length) { const c = grp.children.pop(); c.geometry.dispose(); }
    const sel = this.selection, st = this.state;
    this.dirty = true;
    if (!sel || !st) return;
    const S = st.scale, W = p => [p.x / S - this.cx, p.y / S - this.cz];
    const bar = (a, b, y) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.04, 0.09), this.selMat);
      m.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
      m.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      grp.add(m);
    };
    if (sel.type === 'furniture') {
      const f = st.furniture.find(x => x.id === sel.id); if (!f) return;
      const sp = resolve(f), [x, z] = W(f), a = (-(f.rot || 0) * Math.PI) / 180, pad = 0.25;
      const hw = sp.w / 2 + pad, hd = sp.d / 2 + pad;
      const c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)]);
      for (let i = 0; i < 4; i++) bar(c[i], c[(i + 1) % 4], 0.05);
    } else if (sel.type === 'room') {
      const r = st.rooms.find(x => x.id === sel.id); if (!r || r.pts.length < 3) return;
      const P = insetPolygon(r.pts.map(W), st.settings.wallThickness + 0.12);
      for (let i = 0; i < P.length; i++) bar(P[i], P[(i + 1) % P.length], 0.04);
    }
  }

  // Ceiling light fixture meshes. Returns the light height.
  fixture(lt, col, on, H, rd, eye, root) {
    const [x, z] = rd.cen;
    const fin = { white: '#f2f0ec', black: '#1f1f21', brass: '#c9a86a', nickel: '#b9bcc0', wood: '#9b7653' }[lt.finish] || '#f2f0ec';
    const metal = new THREE.MeshStandardMaterial({ color: fin, metalness: lt.finish === 'white' || lt.finish === 'wood' ? 0 : 0.85, roughness: 0.35 });
    const glow = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: on ? col : '#000', emissiveIntensity: on ? 2.2 * (lt.brightness ?? 1) : 0, roughness: 0.6 });
    const M = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); root.add(o); return o; };
    if (!eye) return { y: H - 0.9 };
    switch (lt.type) {
      case 'pendant': {
        M(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6), metal, x, H - 1.1, z);
        const sh = M(new THREE.SphereGeometry(0.85, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.3), metal, x, H - 2.6, z); sh.material = metal.clone(); sh.material.side = THREE.DoubleSide;
        M(new THREE.SphereGeometry(0.14, 16, 10), glow, x, H - 2.75, z);
        return { y: H - 2.95 };
      }
      case 'chandelier': {
        M(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6), metal, x, H - 0.8, z);
        const ring = M(new THREE.TorusGeometry(1.0, 0.035, 8, 40), metal, x, H - 2.2, z); ring.rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, px = x + Math.cos(a) * 1.0, pz = z + Math.sin(a) * 1.0;
          M(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10), metal, px, H - 2.05, pz);
          M(new THREE.SphereGeometry(0.09, 12, 8), glow, px, H - 1.82, pz).scale.y = 1.6;
        }
        return { y: H - 1.9 };
      }
      case 'recessed': {
        const b = rd.P.reduce((m, p) => ({ x0: Math.min(m.x0, p[0]), x1: Math.max(m.x1, p[0]), z0: Math.min(m.z0, p[1]), z1: Math.max(m.z1, p[1]) }), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
        const nx = Math.max(1, Math.min(3, Math.round((b.x1 - b.x0) / 6))), nz = Math.max(1, Math.min(3, Math.round((b.z1 - b.z0) / 6)));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const px = b.x0 + ((b.x1 - b.x0) * (i + 0.5)) / nx, pz = b.z0 + ((b.z1 - b.z0) * (j + 0.5)) / nz;
          M(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 24), metal, px, H - 0.01, pz);
          M(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24), glow, px, H - 0.02, pz);
        }
        return { y: H - 0.4 };
      }
      case 'fan': {
        M(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), metal, x, H - 0.4, z);
        M(new THREE.CylinderGeometry(0.4, 0.45, 0.35, 24), metal, x, H - 0.95, z);
        const blade = new THREE.MeshStandardMaterial({ color: lt.finish === 'white' ? '#efece6' : '#8a6a4f', roughness: 0.6 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2, bl = M(new THREE.BoxGeometry(2.0, 0.03, 0.45), blade, x + Math.cos(a) * 1.3, H - 0.95, z + Math.sin(a) * 1.3);
          bl.rotation.y = -a; bl.castShadow = true;
        }
        const bowl = M(new THREE.SphereGeometry(0.4, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glow, x, H - 1.12, z); void bowl;
        return { y: H - 1.5 };
      }
      default: { // flush mount
        M(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 32), metal, x, H - 0.025, z);
        M(new THREE.SphereGeometry(0.58, 32, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glow, x, H - 0.05, z).scale.y = 0.35;
        return { y: H - 0.6 };
      }
    }
  }

  build(state) {
    this.state = state;
    this.dirty = true;
    const old = this.root;
    old.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
    });
    this.scene.remove(old);
    const root = (this.root = new THREE.Group());
    this.scene.add(root);

    const S = state.scale, st = state.settings;
    const eye = this.mode === 'eye';
    const Hfull = st.wallHeight, t = st.wallThickness;
    const H = !eye && st.cutaway ? Math.min(Hfull, 3.3) : Hfull;
    const bright = st.brightness ?? 1;
    // ---- time of day, sky and exposure
    const sun = sunFor(st.time ?? 14, st.sunAngle ?? 0);
    const sunOn = st.sunlight !== false;
    const day = sunOn ? sun.day : 0;
    this.renderer.toneMappingExposure = 0.95 * bright;
    if (eye) this.scene.background = MT.skyTexture(sun.skyTop, sun.skyBottom);
    else this.scene.background = new THREE.Color('#1c212b').lerp(new THREE.Color('#dcd6cc'), Math.max(day, 0.15));
    const lightsOn = st.lightsOn !== false;

    // Center of the world = center of all rooms (or the image).
    const allPts = state.rooms.flatMap(r => r.pts);
    const bb = allPts.length ? bbox(allPts) : { x0: 0, y0: 0, x1: state.imgW, y1: state.imgH };
    this.cx = (bb.x0 + bb.x1) / 2 / S; this.cz = (bb.y0 + bb.y1) / 2 / S;
    const span = Math.max((bb.x1 - bb.x0) / S, (bb.y1 - bb.y0) / S, 10);
    const W = p => [p.x / S - this.cx, p.y / S - this.cz];

    const matCache = new Map();
    const M = (color, rough = 0.9, extra = {}) => {
      const key = color + '|' + rough + '|' + JSON.stringify(extra);
      if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.45, ...extra }));
      return matCache.get(key);
    };
    const prism = (pts, y0, y1, m, cast = true) => {
      if (y1 - y0 < 0.005) return;
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
      const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = y0; mesh.castShadow = cast; mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };

    // ---- rooms
    const roomData = new Map();
    for (const r of state.rooms) {
      if (r.pts.length < 3) continue;
      const P = r.pts.map(W);
      const Q = insetPolygon(P, t);
      const sg = signedArea(r.pts) >= 0 ? 1 : -1;
      const edges = P.map((a, i) => {
        const b = P[(i + 1) % P.length];
        let dx = b[0] - a[0], dz = b[1] - a[1];
        const L = Math.hypot(dx, dz) || 1e-9; dx /= L; dz /= L;
        const e = { a, b, L, d: [dx, dz], n: [-dz * sg, dx * sg], qa: Q[i], qb: Q[(i + 1) % P.length], gaps: [] };
        e.sq0 = (e.qa[0] - a[0]) * dx + (e.qa[1] - a[1]) * dz;
        e.sq1 = (e.qb[0] - a[0]) * dx + (e.qb[1] - a[1]) * dz;
        return e;
      });
      const c = centroid(r.pts);
      roomData.set(r.id, { r, P, Q, edges, sg, cen: W(c) });
    }

    // ---- openings -> gaps on matching edges
    const tolPx = Math.max(1.6, t * 3) * S;
    const placed = [];
    for (const o of state.openings) {
      const ms = matchOpening(state.rooms.filter(r => roomData.has(r.id)), o, tolPx);
      if (!ms.length) continue;
      const list = [];
      for (const m of ms) {
        const e = roomData.get(m.room.id).edges[m.i];
        const s = m.s / S, w = o.width || 3;
        const lo = Math.max(0.05, e.sq0 + 0.05), hi = Math.min(e.L - 0.05, e.sq1 - 0.05);
        const gap = { s0: Math.max(lo, s - w / 2), s1: Math.min(hi, s + w / 2), o, e, room: m.room };
        if (gap.s1 - gap.s0 < 0.3) continue;
        e.gaps.push(gap); list.push(gap);
      }
      if (list.length) placed.push(list);
    }

    // ---- floors, ceilings, walls
    for (const rd of roomData.values()) {
      const { r, P, edges } = rd;
      const ft = floorTexture(r.floor, this.renderer.capabilities.getMaxAnisotropy());
      const coat = { wood: 0.35, herringbone: 0.35, tile: 0.5, checker: 0.5, marble: 0.8, concrete: 0.25 }[r.floor.type] || 0;
      const fm = coat
        ? new THREE.MeshPhysicalMaterial({ map: ft.map, roughness: ft.roughness, clearcoat: coat, clearcoatRoughness: 0.25, envMapIntensity: 0.55 })
        : new THREE.MeshStandardMaterial({ map: ft.map, roughness: ft.roughness, envMapIntensity: 0.4 });
      rd.floorMat = fm;
      const fg = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p[0], -p[1]))));
      fg.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(fg, fm); floor.receiveShadow = true; floor.userData.pick = { type: 'room', id: r.id }; root.add(floor);

      if (eye) {
        const cg = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1]))));
        cg.rotateX(Math.PI / 2);
        const ceil = new THREE.Mesh(cg, M(r.ceiling || st.ceilingColor, 0.95));
        ceil.position.y = Hfull; ceil.receiveShadow = true; ceil.castShadow = true; root.add(ceil);
      }

      edges.forEach((e, i) => {
        const wm = M((r.accents && r.accents[i]) || r.wall, 0.93);
        const Pt = s => [e.a[0] + e.d[0] * s, e.a[1] + e.d[1] * s];
        const In = s => (s <= 1e-6 ? e.qa : s >= e.L - 1e-6 ? e.qb : [Pt(s)[0] + e.n[0] * t, Pt(s)[1] + e.n[1] * t]);
        const seg = (s0, s1, y0, y1) => { if (s1 - s0 > 0.01 && y1 - y0 > 0.01) prism([Pt(s0), Pt(s1), In(s1), In(s0)], y0, y1, wm).userData.pick = { type: 'room', id: r.id, wall: i }; };
        const gaps = e.gaps.slice().sort((g1, g2) => g1.s0 - g2.s0);
        let cur = 0;
        for (const gp of gaps) {
          seg(cur, gp.s0, 0, H);
          const o = gp.o;
          if (o.type === 'window') {
            seg(Math.max(cur, gp.s0), gp.s1, 0, Math.min(H, o.sill));
            seg(Math.max(cur, gp.s0), gp.s1, Math.min(H, o.sill + o.height), H);
          } else {
            const top = o.type === 'door' ? st.doorHeight : o.height || 7;
            seg(Math.max(cur, gp.s0), gp.s1, Math.min(H, top), H);
          }
          cur = Math.max(cur, gp.s1);
        }
        seg(cur, e.L, 0, H);

        // baseboard (broken at doors / openings)
        const bm = M(r.baseboard || st.trimColor, 0.45);
        const bd = 0.05, bh = Math.min(0.38, H);
        const base = (s0, s1) => {
          if (s1 - s0 < 0.05) return;
          const a = In(s0), b = In(s1);
          prism([a, b, [b[0] + e.n[0] * bd, b[1] + e.n[1] * bd], [a[0] + e.n[0] * bd, a[1] + e.n[1] * bd]], 0, bh, bm, false);
        };
        let c2 = 0;
        for (const gp of gaps.filter(g => g.o.type !== 'window')) { base(c2, gp.s0 - 0.16); c2 = Math.max(c2, gp.s1 + 0.16); }
        base(c2, e.L);
        if (st.crown && eye) {
          const a = In(0), b = In(e.L), cd = 0.14;
          prism([a, b, [b[0] + e.n[0] * cd, b[1] + e.n[1] * cd], [a[0] + e.n[0] * cd, a[1] + e.n[1] * cd]], Hfull - 0.32, Hfull, bm, false);
        }
      });
    }

    // ---- door / window / opening fixtures
    const oriented = (e, w, h, depth, s, nOff, y0, m, cast = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), m);
      mesh.position.set(e.a[0] + e.d[0] * s + e.n[0] * nOff, y0 + h / 2, e.a[1] + e.d[1] * s + e.n[1] * nOff);
      mesh.rotation.y = Math.atan2(-e.d[1], e.d[0]);
      mesh.castShadow = cast; mesh.receiveShadow = true;
      root.add(mesh); return mesh;
    };
    let mark = root.children.length, prevId = null;
    const tagSince = () => { for (let k = mark; k < root.children.length; k++) root.children[k].userData.pick = { type: 'opening', id: prevId }; mark = root.children.length; };
    for (const list of placed) {
      if (prevId) tagSince(); else mark = root.children.length;
      prevId = list[0].o.id;
      const g0 = list[0], e = g0.e, o = g0.o;
      let lo = 0, hi = t;
      for (const gk of list.slice(1)) {
        const ek = gk.e, sk = (gk.s0 + gk.s1) / 2;
        const pk = [ek.a[0] + ek.d[0] * sk, ek.a[1] + ek.d[1] * sk];
        const off = (pk[0] - e.a[0]) * e.n[0] + (pk[1] - e.a[1]) * e.n[1];
        const dn = ek.n[0] * e.n[0] + ek.n[1] * e.n[1];
        lo = Math.min(lo, off, off + t * dn); hi = Math.max(hi, off, off + t * dn);
      }
      const s0 = g0.s0, s1 = g0.s1, mid = (s0 + s1) / 2, nMid = (lo + hi) / 2, depth = hi - lo;
      const rd = roomData.get(g0.room.id);

      if (o.type === 'window') {
        const wf = M(o.frameColor || st.windowFrameColor, 0.4);
        const y0 = Math.min(o.sill, H), y1 = Math.min(o.sill + o.height, H);
        if (y1 - y0 < 0.05) continue;
        const ww = s1 - s0, fw = 0.18;
        oriented(e, ww + 0.45, 0.1, depth + 0.3, mid, nMid + 0.12, y0 - 0.1, wf);
        oriented(e, fw, y1 - y0, depth + 0.06, s0 + fw / 2, nMid, y0, wf);
        oriented(e, fw, y1 - y0, depth + 0.06, s1 - fw / 2, nMid, y0, wf);
        if (o.sill + o.height <= H) oriented(e, ww, fw, depth + 0.06, mid, nMid, y1 - fw, wf);
        const glass = oriented(e, ww - fw * 2, y1 - y0 - fw, 0.03, mid, nMid, y0, new THREE.MeshPhysicalMaterial({ color: '#d7ebf7', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 1.2 }), false);
        glass.renderOrder = 2;
        const midY = o.sill + o.height / 2;
        if (midY < H) oriented(e, ww, 0.12, 0.14, mid, nMid, midY - 0.06, wf);
        if (eye && day > 0.02) {
          // soft daylight pouring in from the window opening
          const wl = new THREE.RectAreaLight(new THREE.Color(sun.skyBottom).lerp(new THREE.Color('#ffffff'), 0.6), 7 * day, ww, y1 - y0);
          const px = e.a[0] + e.d[0] * mid + e.n[0] * (hi + 0.05), pz = e.a[1] + e.d[1] * mid + e.n[1] * (hi + 0.05), py = (y0 + y1) / 2;
          wl.position.set(px, py, pz); wl.lookAt(px + e.n[0], py - 0.15, pz + e.n[1]);
          root.add(wl);
        }
        if (o.grid) {
          for (const f of [1 / 3, 2 / 3]) oriented(e, 0.06, y1 - y0, 0.08, s0 + ww * f, nMid, y0, wf);
          for (const f of [0.25, 0.75]) { const y = o.sill + o.height * f; if (y < H) oriented(e, ww, 0.06, 0.08, mid, nMid, y - 0.03, wf); }
        }
        if (o.treatment === 'curtains') {
          const cm = M(o.treatColor || '#e9e2d4', 1);
          const top = Math.min(Hfull - 0.25, o.sill + o.height + 0.6);
          const nOff = hi + 0.28;
          if (top < H + 0.01) oriented(e, ww + 1.4, 0.07, 0.07, mid, nOff, top, M('#2d2a27', 0.4, { metalness: 0.6 }));
          const ch = Math.min(top, H) - 0.08;
          for (const side of [-1, 1]) {
            const pw = 0.95, start = side < 0 ? s0 - 0.6 : s1 + 0.6 - pw;
            for (let k = 0; k < 5; k++) {
              const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, ch, 10), cm);
              const s = start + (k + 0.5) * (pw / 5);
              cyl.position.set(e.a[0] + e.d[0] * s + e.n[0] * (nOff + (k % 2) * 0.06), 0.06 + ch / 2, e.a[1] + e.d[1] * s + e.n[1] * (nOff + (k % 2) * 0.06));
              cyl.castShadow = true; cyl.receiveShadow = true; root.add(cyl);
            }
          }
        } else if (o.treatment === 'blinds') {
          const bh = (y1 - y0) * 0.38;
          if (y1 <= H) oriented(e, ww - 0.1, bh, 0.04, mid, hi + 0.06, y1 - bh, M(o.treatColor || '#efe9de', 0.9));
        }
        continue;
      }

      // doors and cased openings
      const fw = 0.3;
      const top = o.type === 'door' ? st.doorHeight : o.height || 7;
      const topC = Math.min(top, H);
      const frameM = o.type === 'opening' && o.cased === false ? M(rd.r.wall, 0.93) : M(o.frameColor || st.doorFrameColor, 0.45);
      oriented(e, fw, topC, depth + 0.1, s0, nMid, 0, frameM);
      oriented(e, fw, topC, depth + 0.1, s1, nMid, 0, frameM);
      if (top < H) oriented(e, s1 - s0 + fw, fw, depth + 0.1, mid, nMid, top, frameM);
      oriented(e, s1 - s0, 0.02, depth, mid, nMid, 0, rd.floorMat, false);

      if (o.type === 'door' && o.style !== 'none') {
        const lw = s1 - s0 - fw, lh = topC - 0.04;
        if (lw < 0.3 || lh < 0.5) continue;
        const hingeS = o.hingeRight ? s1 - fw / 2 : s0 + fw / 2;
        const u = o.hingeRight ? [-e.d[0], -e.d[1]] : e.d;
        const sgn = o.swingOut ? -1 : 1;
        const nOff = sgn > 0 ? hi - 0.08 : lo + 0.08;
        const th = ((o.openAngle ?? 70) * Math.PI) / 180;
        const v = [u[0] * Math.cos(th) + e.n[0] * sgn * Math.sin(th), u[1] * Math.cos(th) + e.n[1] * sgn * Math.sin(th)];
        const g = new THREE.Group();
        g.position.set(e.a[0] + e.d[0] * hingeS + e.n[0] * nOff, 0.02, e.a[1] + e.d[1] * hingeS + e.n[1] * nOff);
        g.rotation.y = Math.atan2(-v[1], v[0]);
        const dm = M(o.doorColor || st.doorColor, 0.45);
        const B = (w, h, d, x, y, z, m) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mm.position.set(x, y, z); mm.castShadow = mm.receiveShadow = true; g.add(mm); return mm; };
        if (o.style === 'glass') {
          const sw = 0.4;
          B(sw, lh, 0.14, sw / 2, lh / 2, 0, dm); B(sw, lh, 0.14, lw - sw / 2, lh / 2, 0, dm);
          B(lw, sw, 0.14, lw / 2, lh - sw / 2, 0, dm); B(lw, 0.9, 0.14, lw / 2, 0.45, 0, dm);
          B(lw - 2 * sw, 0.08, 0.1, lw / 2, (lh + 0.9 - sw) / 2, 0, dm);
          const gl = B(lw - 2 * sw, lh - 0.9 - sw, 0.03, lw / 2, 0.9 + (lh - 0.9 - sw) / 2, 0, new THREE.MeshPhysicalMaterial({ color: '#d7ebf7', roughness: 0.05, transparent: true, opacity: 0.25 }));
          gl.castShadow = false;
        } else {
          B(lw, lh, 0.14, lw / 2, lh / 2, 0, dm);
          if (o.style === 'panel') {
            const pm = M(o.doorColor || st.doorColor, 0.5);
            for (const z of [-0.085, 0.085]) {
              B(lw - 0.7, lh * 0.42, 0.03, lw / 2, lh * 0.72, z, pm);
              B(lw - 0.7, lh * 0.36, 0.03, lw / 2, lh * 0.24, z, pm);
            }
          }
        }
        const hm = M('#b9a27e', 0.25, { metalness: 0.85 });
        for (const z of [-0.12, 0.12]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), hm); k.position.set(lw - 0.25, 3, z); g.add(k); }
        root.add(g);
      }
    }


    if (prevId) tagSince();

    // ---- furniture (lamps carry their own lights)
    const env = { ceiling: Hfull, lightsOn };
    for (const f of state.furniture) {
      const cat = CATALOG[f.kind] || {};
      if (H < 5.5 && (f.kind === 'upper' || cat.ceiling || f.kind === 'sconce' || f.kind === 'tv')) continue;
      const g = buildFurniture(f, env);
      const [x, z] = W(f);
      g.position.set(x, 0, z);
      g.rotation.y = (-(f.rot || 0) * Math.PI) / 180;
      g.userData.pick = { type: 'furniture', id: f.id };
      root.add(g);
    }

    // ---- ground + plan image
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 8, span * 8), new THREE.MeshStandardMaterial({ color: eye ? '#b9b4a6' : '#d9d3c9', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; root.add(ground);
    if (state.image && st.planIn3D && !eye) {
      if (this._planSrc !== state.image) {
        if (this._planTex) this._planTex.dispose();
        this._planTex = new THREE.TextureLoader().load(state.image, () => { this.dirty = true; });
        this._planTex.colorSpace = THREE.SRGBColorSpace;
        this._planSrc = state.image;
      }
      const pw = state.imgW / S, ph = state.imgH / S;
      const plan = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: this._planTex, roughness: 1, color: '#d6d0c6' }));
      plan.rotation.x = -Math.PI / 2;
      plan.position.set(pw / 2 - this.cx, -0.03, ph / 2 - this.cz);
      plan.receiveShadow = true; root.add(plan);
    }

    // ---- daylight
    root.add(new THREE.HemisphereLight(eye ? '#dfe9f5' : '#fffaf3', '#b9ad9e', eye ? 0.03 + 0.3 * day : 0.15 + 0.85 * day));
    if (sunOn && sun.intensity > 0) {
      const sl = new THREE.DirectionalLight(sun.color, sun.intensity * (eye ? 1.15 : 0.9));
      sl.position.copy(sun.dir).multiplyScalar(span * 1.6);
      sl.castShadow = true;
      const sc = sl.shadow.camera, ext = span * 0.8;
      sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 0.5; sc.far = span * 4;
      sl.shadow.mapSize.set(this.quality === 'high' ? 4096 : 2048, this.quality === 'high' ? 4096 : 2048);
      sl.shadow.bias = -0.0005; sl.shadow.normalBias = 0.04; sl.shadow.radius = 3;
      root.add(sl); root.add(sl.target);
    }
    if (!sunOn || sun.intensity === 0) {
      const moon = new THREE.DirectionalLight('#9fb4d9', 0.25);
      moon.position.set(-span * 0.4, span, span * 0.3); root.add(moon);
    }

    // ---- ceiling fixtures (one per room, user selectable)
    const activeRoom = eye && this.currentView ? this.currentView.roomId : null;
    for (const rd of roomData.values()) {
      const lt = { type: 'flush', on: true, brightness: 1, bulb: null, finish: 'white', ...(rd.r.light || {}) };
      if (lt.type === 'none') continue;
      const on = lt.on !== false && lightsOn;
      const col = LIGHT[lt.bulb || st.lighting] || LIGHT.warm;
      const [x, z] = rd.cen;
      const a = Math.abs(signedArea(rd.r.pts)) / (S * S);
      const fx = this.fixture(lt, col, on, Hfull, rd, eye, root);
      if (!on) continue;
      const pl = new THREE.PointLight(col, (eye ? 18 : 10) * (lt.brightness ?? 1) * Math.max(1, Math.sqrt(a / 90)), 0, 1.6);
      pl.position.set(x, fx.y, z);
      if (rd.r.id === activeRoom) {
        pl.castShadow = true; pl.shadow.mapSize.set(1024, 1024); pl.shadow.bias = -0.002; pl.shadow.radius = 5;
        pl.shadow.camera.near = 0.3; pl.shadow.camera.far = span * 2;
      }
      root.add(pl);
    }

    // Keep the number of lights reasonable for phones: drop extra lamp lights (their glow stays).
    const lamps = [];
    root.traverse(o => { if (o.isPointLight && o.userData.lamp) lamps.push(o); });
    const budget = this.quality === 'high' ? 14 : 8;
    if (lamps.length > budget) {
      const cam = this.camera.position;
      lamps.sort((p, q) => p.getWorldPosition(new THREE.Vector3()).distanceTo(cam) - q.getWorldPosition(new THREE.Vector3()).distanceTo(cam));
      lamps.slice(budget).forEach(l => l.parent.remove(l));
    }
    // Less sky reflection at night so lamps carry the room.
    const envK = 0.12 + 0.88 * day;
    const seen = new Set();
    root.traverse(o => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (seen.has(m) || m.envMapIntensity === undefined) continue;
        seen.add(m); m.envMapIntensity *= envK;
      }
    });

    // ---- camera views
    const views = { overview: { kind: 'orbit', label: 'Whole home', pos: [span * 0.12, span * 1.05, span * 1.0], target: [0, 0, 0] }, rooms: {} };
    for (const rd of roomData.values()) {
      const list = [], [cx, cz] = rd.cen;
      let n = 0;
      for (const e of rd.edges) for (const gp of e.gaps) {
        if (gp.o.type === 'window') continue;
        const sm = (gp.s0 + gp.s1) / 2;
        // stand just behind the doorway, looking in (like a listing photo)
        const p = [e.a[0] + e.d[0] * sm - e.n[0] * 0.15, e.a[1] + e.d[1] * sm - e.n[1] * 0.15];
        list.push({ kind: 'eye', roomId: rd.r.id, label: `Doorway${++n > 1 ? ' ' + n : ''}`, pos: [p[0], 5.2, p[1]], target: levelTarget(p, [cx, cz], 5.2), fov: 75 });
      }
      let k = 0;
      const np = rd.P.length;
      rd.P.forEach((p, i) => {
        const e1 = rd.edges[(i - 1 + np) % np], e2 = rd.edges[i];
        const cr = e1.d[0] * e2.d[1] - e1.d[1] * e2.d[0];
        if (cr * rd.sg <= 0.2) return; // only convex corners
        const q = rd.Q[i];
        const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
        const pos = [q[0] + (dx / L) * 0.6, 5.6, q[1] + (dz / L) * 0.6];
        // skip corners where an open door would sit right in front of the camera
        const nearDoor = rd.edges.some(ed => ed.gaps.some(gp => {
          if (gp.o.type !== 'door') return false;
          const sm = (gp.s0 + gp.s1) / 2, gx = ed.a[0] + ed.d[0] * sm, gz = ed.a[1] + ed.d[1] * sm;
          return Math.hypot(gx - pos[0], gz - pos[2]) < (gp.s1 - gp.s0) + 1.2;
        }));
        if (nearDoor) return;
        // skip corners where something tall (lamp, plant, shelf, wardrobe) stands where the camera would be
        const blocked = state.furniture.some(f => {
          const sp = resolve(f);
          if (sp.h < 4 && f.kind !== 'lamp') return false;
          const [fx, fz] = W(f), reach = Math.max(sp.w, sp.d) / 2 + (f.kind === 'lamp' && sp.o.style === 'arc' ? 2.2 : 0) + 0.9;
          return Math.hypot(fx - pos[0], fz - pos[2]) < reach;
        });
        if (blocked) return;
        if (k < 6) list.push({ kind: 'eye', roomId: rd.r.id, label: `Corner ${++k}`, pos, target: levelTarget([pos[0], pos[2]], [cx, cz], 5.6, 0.24), fov: 74 });
      });
      const rb = bbox(rd.r.pts), rs = Math.max((rb.x1 - rb.x0) / S, (rb.y1 - rb.y0) / S, 6);
      list.push({ kind: 'orbit', roomId: rd.r.id, label: "Bird's eye", pos: [cx + rs * 0.1, rs * 1.25 + 4, cz + rs * 1.0], target: [cx, 0, cz] });
      views.rooms[rd.r.id] = list;
    }
    this.views = views;
    this._drawSel();
    this.span = span;
    if (!this.currentView) this.setView(views.overview);
  }
}
