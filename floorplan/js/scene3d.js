// Builds and renders the 3D apartment from the plan state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { floorTexture } from './textures.js';
import { buildFurniture } from './furniture.js';
import { insetPolygon, matchOpening, centroid, signedArea, bbox } from './geom.js';

// A look-at point toward `to`, tilted down by a gentle fixed angle (radians).
function levelTarget(from, to, eyeY, tilt = 0.17) {
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz) || 1;
  return [from[0] + (dx / L) * 10, eyeY - Math.tan(tilt) * 10, from[1] + (dz / L) * 10];
}

const LIGHT = { warm: '#ffd2a1', neutral: '#fff1de', cool: '#e4ecff' };

export class Scene3D {
  constructor(container) {
    this.container = container;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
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

    this._bindLook();
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      requestAnimationFrame(loop);
      if (!this.container.offsetParent) return;
      if (this.mode === 'orbit') this.controls.update();
      r.render(this.scene, this.camera);
    };
    loop();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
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

  setFov(f) { this.camera.fov = Math.max(30, Math.min(105, f)); this.camera.updateProjectionMatrix(); }
  _applyLook() { this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); }

  setView(v) {
    if (!v) v = this.views.overview;
    if (!v) return;
    const newMode = v.kind === 'eye' ? 'eye' : 'orbit';
    const rebuild = newMode !== this.mode;
    this.mode = newMode;
    this.currentView = v;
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
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  build(state) {
    this.state = state;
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
      const fm = new THREE.MeshStandardMaterial({ map: ft.map, roughness: ft.roughness, envMapIntensity: 0.55 });
      rd.floorMat = fm;
      const fg = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p[0], -p[1]))));
      fg.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(fg, fm); floor.receiveShadow = true; root.add(floor);

      if (eye) {
        const cg = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1]))));
        cg.rotateX(Math.PI / 2);
        const ceil = new THREE.Mesh(cg, M(r.ceiling || st.ceilingColor, 0.95));
        ceil.position.y = Hfull; ceil.receiveShadow = true; root.add(ceil);
      }

      edges.forEach((e, i) => {
        const wm = M((r.accents && r.accents[i]) || r.wall, 0.93);
        const Pt = s => [e.a[0] + e.d[0] * s, e.a[1] + e.d[1] * s];
        const In = s => (s <= 1e-6 ? e.qa : s >= e.L - 1e-6 ? e.qb : [Pt(s)[0] + e.n[0] * t, Pt(s)[1] + e.n[1] * t]);
        const seg = (s0, s1, y0, y1) => { if (s1 - s0 > 0.01 && y1 - y0 > 0.01) prism([Pt(s0), Pt(s1), In(s1), In(s0)], y0, y1, wm); };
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
    for (const list of placed) {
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

    // ---- furniture
    for (const f of state.furniture) {
      if (f.kind === 'upper' && H < 5) continue;
      const g = buildFurniture(f);
      const [x, z] = W(f);
      g.position.set(x, 0, z);
      g.rotation.y = (-(f.rot || 0) * Math.PI) / 180;
      root.add(g);
    }

    // ---- ground + plan image
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 8, span * 8), new THREE.MeshStandardMaterial({ color: '#d9d3c9', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; root.add(ground);
    if (state.image && st.planIn3D) {
      if (this._planSrc !== state.image) {
        if (this._planTex) this._planTex.dispose();
        this._planTex = new THREE.TextureLoader().load(state.image);
        this._planTex.colorSpace = THREE.SRGBColorSpace;
        this._planSrc = state.image;
      }
      const pw = state.imgW / S, ph = state.imgH / S;
      const plan = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: this._planTex, roughness: 1, color: '#d6d0c6' }));
      plan.rotation.x = -Math.PI / 2;
      plan.position.set(pw / 2 - this.cx, -0.03, ph / 2 - this.cz);
      plan.receiveShadow = true; root.add(plan);
    }

    // ---- lights
    const lc = LIGHT[st.lighting] || LIGHT.warm;
    root.add(new THREE.HemisphereLight('#fffaf3', '#b9ad9e', (eye ? 0.55 : 1.0) * bright));
    if (!eye) {
      const sun = new THREE.DirectionalLight('#fff3e2', 2.2 * bright);
      sun.position.set(span * 0.45, span * 1.1, span * 0.7);
      sun.castShadow = true;
      const sc = sun.shadow.camera; const ext = span * 0.75;
      sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = span * 4;
      sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
      root.add(sun); root.add(sun.target);
    }
    const activeRoom = eye && this.currentView ? this.currentView.roomId : null;
    for (const rd of roomData.values()) {
      const [x, z] = rd.cen;
      const a = Math.abs(signedArea(rd.r.pts)) / (S * S);
      const pl = new THREE.PointLight(lc, (eye ? 26 : 10) * bright * Math.max(1, Math.sqrt(a / 80)), 0, 1.6);
      pl.position.set(x, Hfull - 0.9, z);
      if (rd.r.id === activeRoom) {
        pl.castShadow = true; pl.shadow.mapSize.set(1024, 1024); pl.shadow.bias = -0.002; pl.shadow.radius = 4;
        pl.shadow.camera.near = 0.3; pl.shadow.camera.far = span * 2;
      }
      root.add(pl);
      if (eye) {
        const fix = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.18, 28), new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: lc, emissiveIntensity: 1.4 }));
        fix.position.set(x, Hfull - 0.09, z); root.add(fix);
      }
    }

    // ---- camera views
    const views = { overview: { kind: 'orbit', label: 'Whole home', pos: [span * 0.12, span * 1.05, span * 1.0], target: [0, 0, 0] }, rooms: {} };
    for (const rd of roomData.values()) {
      const list = [], [cx, cz] = rd.cen;
      let n = 0;
      for (const e of rd.edges) for (const gp of e.gaps) {
        if (gp.o.type === 'window') continue;
        const sm = (gp.s0 + gp.s1) / 2;
        // stand just behind the doorway, looking in (like a listing photo)
        const p = [e.a[0] + e.d[0] * sm - e.n[0] * 1.1, e.a[1] + e.d[1] * sm - e.n[1] * 1.1];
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
        if (k < 6) list.push({ kind: 'eye', roomId: rd.r.id, label: `Corner ${++k}`, pos, target: levelTarget([pos[0], pos[2]], [cx, cz], 5.6, 0.24), fov: 74 });
      });
      const rb = bbox(rd.r.pts), rs = Math.max((rb.x1 - rb.x0) / S, (rb.y1 - rb.y0) / S, 6);
      list.push({ kind: 'orbit', roomId: rd.r.id, label: "Bird's eye", pos: [cx + rs * 0.1, rs * 1.25 + 4, cz + rs * 1.0], target: [cx, 0, cz] });
      views.rooms[rd.r.id] = list;
    }
    this.views = views;
    this.span = span;
    if (!this.currentView) this.setView(views.overview);
  }
}
