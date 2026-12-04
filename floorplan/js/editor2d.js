// 2D plan editor: trace rooms over the screenshot, place doors, windows and furniture.
import { centroid, area, pointInPoly, nearestEdge, matchOpening, edgeInfo, fmtFt, fmtArea, isMetric, bbox, projectOnSegment } from './geom.js';
import { CATALOG, resolve, footprint } from './furniture.js';
import { newRoom, newOpening, uid } from './state.js';

const ACCENT = '#d9662b';

export class PlanEditor {
  constructor(canvas, app) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.app = app;
    this.vx = 0; this.vy = 0; this.z = 1;
    this.mode = 'select'; this.draft = []; this.drag = null; this.mouse = null; this.preview = null;
    this.pointers = new Map(); this.ortho = true; this.space = false;
    this.img = null; this._imgSrc = null;
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', e => this.onUp(e));
    canvas.addEventListener('pointerleave', () => { this.mouse = null; this.preview = null; this.draw(); });
    canvas.addEventListener('wheel', e => this.onWheel(e), { passive: false });
    canvas.addEventListener('dblclick', e => this.onDbl(e));
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  get st() { return this.app.state; }

  setImage(src) {
    if (src === this._imgSrc) return;
    this._imgSrc = src;
    if (!src) { this.img = null; this.draw(); return; }
    const im = new Image();
    im.onload = () => { this.img = im; this.draw(); };
    im.src = src;
  }

  resize() {
    const p = this.c.parentElement, dpr = window.devicePixelRatio || 1;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    const first = !this.W;
    this.W = w; this.H = h; this.dpr = dpr;
    this.c.width = w * dpr; this.c.height = h * dpr;
    this.c.style.width = w + 'px'; this.c.style.height = h + 'px';
    if (first) this.fit();
    this.draw();
  }

  fit() {
    if (!this.W) return;
    const s = this.st;
    let b = { x0: 0, y0: 0, x1: s.imgW, y1: s.imgH };
    if (!s.image && s.rooms.length) {
      const rb = bbox(s.rooms.flatMap(r => r.pts));
      const m = 4 * s.scale;
      b = { x0: rb.x0 - m, y0: rb.y0 - m, x1: rb.x1 + m, y1: rb.y1 + m };
    }
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    this.z = Math.min((this.W - 40) / bw, (this.H - 40) / bh);
    this.fitZ = this.z;
    this.vx = (this.W - bw * this.z) / 2 - b.x0 * this.z;
    this.vy = (this.H - bh * this.z) / 2 - b.y0 * this.z;
    this.draw();
  }

  toPlan(sx, sy) { return { x: (sx - this.vx) / this.z, y: (sy - this.vy) / this.z }; }
  toScr(p) { return { x: p.x * this.z + this.vx, y: p.y * this.z + this.vy }; }
  local(e) { const r = this.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  setMode(m) {
    this.mode = m; this.draft = []; this.drag = null; this.preview = null;
    this.c.style.cursor = m === 'select' ? 'default' : 'crosshair';
    this.draw();
  }

  // ---------- snapping
  allVerts(exclude) {
    const out = [];
    for (const r of this.st.rooms) for (const v of r.pts) if (v !== exclude) out.push(v);
    return out;
  }
  snap(p, prev, exclude) {
    const tol = 10 / this.z, verts = this.allVerts(exclude).concat(this.draft);
    let best = null, bd = tol;
    for (const v of verts) { const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; best = v; } }
    if (best) return { x: best.x, y: best.y, snap: 'vertex' };
    const q = { x: p.x, y: p.y };
    let adjusted = false;
    if (prev && this.ortho) {
      const dx = q.x - prev.x, dy = q.y - prev.y;
      if (Math.abs(dy) < Math.abs(dx) * 0.14) { q.y = prev.y; adjusted = true; }
      else if (Math.abs(dx) < Math.abs(dy) * 0.14) { q.x = prev.x; adjusted = true; }
    }
    const at = 7 / this.z; let ax = at, ay = at;
    for (const v of verts) {
      if (Math.abs(v.x - q.x) < ax && !(prev && this.ortho && q.x === prev.x && v !== prev)) { ax = Math.abs(v.x - q.x); q.x = v.x; q.guideX = v; adjusted = true; }
      if (Math.abs(v.y - q.y) < ay && !(prev && this.ortho && q.y === prev.y && v !== prev)) { ay = Math.abs(v.y - q.y); q.y = v.y; q.guideY = v; adjusted = true; }
    }
    if (!adjusted) {
      const ne = nearestEdge(this.st.rooms, p, 8 / this.z);
      if (ne) return { x: ne.x, y: ne.y, snap: 'edge' };
    }
    return q;
  }

  // ---------- hit testing
  furnAt(p) {
    const list = this.st.furniture.slice().reverse();
    list.sort((a, b) => (a.kind === 'rug') - (b.kind === 'rug'));
    for (const f of list) {
      const spec = this.fspec(f), S = this.st.scale;
      const a = (-(f.rot || 0) * Math.PI) / 180, dx = p.x - f.x, dy = p.y - f.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= (spec.w * S) / 2 && Math.abs(ly) <= (spec.d * S) / 2) return f;
    }
    return null;
  }
  fspec(f) { return resolve(f); }
  openingGeom(o) {
    const S = this.st.scale;
    const ms = matchOpening(this.st.rooms, o, Math.max(1.6, this.st.settings.wallThickness * 3) * S);
    if (!ms.length) return null;
    const m = ms[0], e = m.e;
    const cx = e.a.x + e.dx * m.s, cy = e.a.y + e.dy * m.s, hw = ((o.width || 3) * S) / 2;
    return { e, m, c: { x: cx, y: cy }, p0: { x: cx - e.dx * hw, y: cy - e.dy * hw }, p1: { x: cx + e.dx * hw, y: cy + e.dy * hw }, hw };
  }
  openingAt(sp) {
    for (const o of this.st.openings) {
      const gm = this.openingGeom(o);
      const a = gm ? this.toScr(gm.p0) : this.toScr(o), b = gm ? this.toScr(gm.p1) : this.toScr(o);
      if (projectOnSegment(sp, a, b).dist < 9) return o;
    }
    return null;
  }
  roomAt(p) {
    let best = null, ba = Infinity;
    for (const r of this.st.rooms) if (pointInPoly(p, r.pts)) { const a = area(r.pts); if (a < ba) { ba = a; best = r; } }
    return best;
  }
  selRoom() { const s = this.app.sel; return s && s.type === 'room' ? this.st.rooms.find(r => r.id === s.id) : null; }
  selFurn() { const s = this.app.sel; return s && s.type === 'furniture' ? this.st.furniture.find(f => f.id === s.id) : null; }
  // Resize handles at corners and edge midpoints (local sx, sy in -1..1).
  sizeHandles(f) {
    if (f.kind === 'tv') return [];
    const spec = this.fspec(f), S = this.st.scale, a = ((f.rot || 0) * Math.PI) / 180;
    const out = [];
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1]) {
      if (!sx && !sy) continue;
      const lx = (sx * spec.w * S) / 2, ly = (sy * spec.d * S) / 2;
      out.push({ sx, sy, x: f.x + lx * Math.cos(a) - ly * Math.sin(a), y: f.y + lx * Math.sin(a) + ly * Math.cos(a) });
    }
    return out;
  }
  rotHandle(f) {
    const spec = this.fspec(f), S = this.st.scale, a = ((f.rot || 0) * Math.PI) / 180;
    const off = (spec.d * S) / 2 + 22 / this.z;
    return { x: f.x - Math.sin(a) * off, y: f.y + Math.cos(a) * off };
  }

  // What is under a screen point (for menus): furniture, opening or room.
  hitAt(sp) {
    const p = this.toPlan(sp.x, sp.y);
    const o = this.openingAt(sp); if (o) return { type: 'opening', id: o.id };
    const f = this.furnAt(p); if (f) return { type: 'furniture', id: f.id };
    const r = this.roomAt(p); if (r) return { type: 'room', id: r.id };
    return null;
  }

  // Pull a piece of furniture flush against nearby walls (the inside face of the wall).
  // Works when the piece is square to the wall. Returns the walls it snapped to, for drawing.
  snapToWalls(f) {
    if (f.kind === 'rug' || f.kind === 'pendant') return null;
    const S = this.st.scale, spec = this.fspec(f), t = (this.st.settings.wallThickness || 0.4) * S;
    const a = ((f.rot || 0) * Math.PI) / 180, ux = [Math.cos(a), Math.sin(a)], uy = [-Math.sin(a), Math.cos(a)];
    const reach = 12 / this.z, guides = [];
    for (const r of this.st.rooms) {
      if (r.pts.length < 3) continue;
      for (let i = 0; i < r.pts.length; i++) {
        const e = edgeInfo(r.pts, i);
        const al = Math.abs(e.dx * ux[0] + e.dy * ux[1]);
        if (al > 0.06 && al < 0.994) continue; // not square to this wall
        const ext = (Math.abs(e.nx * ux[0] + e.ny * ux[1]) * spec.w * S + Math.abs(e.nx * uy[0] + e.ny * uy[1]) * spec.d * S) / 2;
        const along = (f.x - e.a.x) * e.dx + (f.y - e.a.y) * e.dy;
        const halfAlong = (Math.abs(e.dx * ux[0] + e.dy * ux[1]) * spec.w * S + Math.abs(e.dx * uy[0] + e.dy * uy[1]) * spec.d * S) / 2;
        if (along + halfAlong < 0 || along - halfAlong > e.L) continue;
        const dist = (f.x - e.a.x) * e.nx + (f.y - e.a.y) * e.ny; // distance into the room
        const want = t + ext + 0.02 * S;
        if (dist > 0 && Math.abs(dist - want) < reach) {
          f.x += e.nx * (want - dist); f.y += e.ny * (want - dist);
          guides.push({ a: e.a, b: e.b });
        }
      }
    }
    return guides.length ? guides : null;
  }

  zoomBy(k) {
    const cx = this.W / 2, cy = this.H / 2, p = this.toPlan(cx, cy);
    this.z = Math.max(0.05, Math.min(40, this.z * k));
    this.vx = cx - p.x * this.z; this.vy = cy - p.y * this.z;
    this.draw();
  }

  // ---------- pointer events
  onWheel(e) {
    e.preventDefault();
    const sp = this.local(e), p = this.toPlan(sp.x, sp.y);
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    this.z = Math.max(0.05, Math.min(40, this.z * f));
    this.vx = sp.x - p.x * this.z; this.vy = sp.y - p.y * this.z;
    this.draw();
  }

  onDown(e) {
    const sp = this.local(e);
    this.c.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, sp);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      if (this.drag && this.drag.changed) this.app.changed({ commit: true });
      this.drag = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: this.z, vx: this.vx, vy: this.vy };
      return;
    }
    if (this.pointers.size > 2) return;
    const p = this.toPlan(sp.x, sp.y);
    if (e.button === 1 || e.button === 2 || this.space) { this.drag = { type: 'pan', sx: sp.x, sy: sp.y, vx: this.vx, vy: this.vy, ctx: e.button === 2 }; return; }
    const S = this.st.scale;

    switch (this.mode) {
      case 'select': {
        const room = this.selRoom();
        if (room) {
          for (let i = 0; i < room.pts.length; i++) {
            const v = this.toScr(room.pts[i]);
            if (Math.hypot(v.x - sp.x, v.y - sp.y) < 10) {
              this.app.select({ type: 'room', id: room.id, vertex: i });
              this.drag = { type: 'vertex', room, i, start: sp };
              return;
            }
          }
          for (let i = 0; i < room.pts.length; i++) {
            const a = room.pts[i], b = room.pts[(i + 1) % room.pts.length];
            const m = this.toScr({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            if (Math.hypot(m.x - sp.x, m.y - sp.y) < 8) {
              this.app.checkpoint();
              room.pts.splice(i + 1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
              this.app.select({ type: 'room', id: room.id, vertex: i + 1 });
              this.drag = { type: 'vertex', room, i: i + 1, start: sp, checkpointed: true, changed: true };
              this.app.changed({});
              return;
            }
          }
        }
        const sf = this.selFurn();
        if (sf) {
          const h = this.toScr(this.rotHandle(sf));
          if (Math.hypot(h.x - sp.x, h.y - sp.y) < 10) { this.drag = { type: 'rotate', f: sf, start: sp }; return; }
          for (const hd of this.sizeHandles(sf)) {
            const hs = this.toScr(hd);
            if (Math.hypot(hs.x - sp.x, hs.y - sp.y) < 9) {
              const spec = this.fspec(sf), S = this.st.scale, a = ((sf.rot || 0) * Math.PI) / 180;
              const ax = (-hd.sx * spec.w * S) / 2, ay = (-hd.sy * spec.d * S) / 2;
              const anchor = { x: sf.x + ax * Math.cos(a) - ay * Math.sin(a), y: sf.y + ax * Math.sin(a) + ay * Math.cos(a) };
              this.drag = { type: 'resize', f: sf, hd, anchor, a, w: spec.w, d: spec.d, start: sp };
              return;
            }
          }
        }
        const o = this.openingAt(sp);
        if (o) { this.app.select({ type: 'opening', id: o.id }); this.drag = { type: 'opening', o, start: sp }; return; }
        const f = this.furnAt(p);
        if (f) { this.app.select({ type: 'furniture', id: f.id }); this.drag = { type: 'furn', f, ox: p.x - f.x, oy: p.y - f.y, start: sp }; return; }
        const r = this.roomAt(p);
        if (r) {
          const was = room && room.id === r.id;
          this.app.select({ type: 'room', id: r.id });
          this.drag = was ? { type: 'room', room: r, last: p, start: sp } : { type: 'pan', sx: sp.x, sy: sp.y, vx: this.vx, vy: this.vy, click: true };
          return;
        }
        this.app.select(null);
        this.drag = { type: 'pan', sx: sp.x, sy: sp.y, vx: this.vx, vy: this.vy };
        return;
      }
      case 'room': {
        const prev = this.draft[this.draft.length - 1];
        const q = this.snap(p, prev);
        if (this.draft.length >= 3) {
          const f0 = this.toScr(this.draft[0]);
          if (Math.hypot(f0.x - sp.x, f0.y - sp.y) < 12) { this.finishPolygon(); return; }
        }
        if (prev && Math.hypot(prev.x - q.x, prev.y - q.y) < 2 / this.z) return;
        this.draft.push({ x: q.x, y: q.y });
        this.draw();
        return;
      }
      case 'rect': {
        const q = this.snap(p);
        this.drag = { type: 'rect', a: { x: q.x, y: q.y }, b: { x: q.x, y: q.y } };
        return;
      }
      case 'calibrate':
        this.drag = { type: 'cal', a: p, b: p };
        return;
      case 'measure': {
        const q = this.snap(p);
        this.drag = { type: 'measure', a: { x: q.x, y: q.y }, b: { x: q.x, y: q.y } };
        this.measure = null;
        return;
      }
      case 'door': case 'window': case 'opening': {
        const ne = nearestEdge(this.st.rooms, p, 22 / this.z);
        if (!ne) { this.app.toast('Click on a wall (room edge) to place it.'); return; }
        this.app.checkpoint();
        const o = newOpening(this.mode, ne.x, ne.y);
        this.st.openings.push(o);
        this.app.setMode('select');
        this.app.select({ type: 'opening', id: o.id });
        this.app.changed({ commit: true });
        return;
      }
      case 'wand':
        this.app.autoTrace(p);
        return;
    }
    void S;
  }

  onMove(e) {
    const sp = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, sp);
    const p = this.toPlan(sp.x, sp.y);
    this.mouse = p;
    const d = this.drag;
    if (d && d.type === 'pinch') {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const z = Math.max(0.05, Math.min(40, d.z * (dist / d.d)));
      const pp = { x: (d.cx - d.vx) / d.z, y: (d.cy - d.vy) / d.z };
      this.z = z; this.vx = cx - pp.x * z; this.vy = cy - pp.y * z;
      this.draw(); return;
    }
    if (!d) {
      if (['door', 'window', 'opening'].includes(this.mode)) {
        const ne = nearestEdge(this.st.rooms, p, 22 / this.z);
        this.preview = ne ? { type: this.mode, x: ne.x, y: ne.y } : null;
      }
      if (this.mode === 'select') {
        let cur = 'default';
        if (this.openingAt(sp) || this.furnAt(p)) cur = 'move';
        const sf2 = this.selFurn();
        if (sf2) for (const hd of this.sizeHandles(sf2)) { const q = this.toScr(hd); if (Math.hypot(q.x - sp.x, q.y - sp.y) < 9) cur = 'crosshair'; }
        this.c.style.cursor = cur;
      }
      this.draw(); return;
    }
    const moved = d.start ? Math.hypot(sp.x - d.start.x, sp.y - d.start.y) > 3 : true;
    const begin = () => { if (!d.checkpointed) { this.app.checkpoint(); d.checkpointed = true; } d.changed = true; };
    switch (d.type) {
      case 'pan':
        this.vx = d.vx + sp.x - d.sx; this.vy = d.vy + sp.y - d.sy; break;
      case 'vertex': {
        if (!moved && !d.changed) return;
        begin();
        const pts = d.room.pts, n = pts.length;
        const prev = pts[(d.i - 1 + n) % n];
        const q = this.snap(p, e.shiftKey ? null : prev, pts[d.i]);
        pts[d.i].x = q.x; pts[d.i].y = q.y;
        this.app.changed({});
        break;
      }
      case 'room': {
        if (!moved && !d.changed) return;
        begin();
        const dx = p.x - d.last.x, dy = p.y - d.last.y; d.last = p;
        for (const v of d.room.pts) { v.x += dx; v.y += dy; }
        this.app.changed({});
        break;
      }
      case 'furn': {
        if (!moved && !d.changed) return;
        begin();
        d.f.x = p.x - d.ox; d.f.y = p.y - d.oy;
        this.snapGuides = e.altKey ? null : this.snapToWalls(d.f);
        this.app.changed({});
        break;
      }
      case 'resize': {
        if (!moved && !d.changed) return;
        begin();
        const S = this.st.scale, { hd, anchor, a } = d;
        const vx = p.x - anchor.x, vy = p.y - anchor.y;
        const lx = (vx * Math.cos(a) + vy * Math.sin(a)) / S, ly = (-vx * Math.sin(a) + vy * Math.cos(a)) / S;
        const snap = v => (isMetric() ? Math.round(v * 30.48) / 30.48 : e.shiftKey ? Math.round(v * 24) / 24 : Math.round(v * 12) / 12); // 1 cm, or 1" (1/2" with Shift)
        let w = d.w, dd = d.d;
        if (hd.sx) w = Math.max(0.5, snap(hd.sx * lx));
        if (hd.sy) dd = Math.max(0.5, snap(hd.sy * ly));
        // keep aspect ratio on corners when Alt is held
        if (hd.sx && hd.sy && e.altKey) { const k = Math.max(w / d.w, dd / d.d); w = snap(d.w * k); dd = snap(d.d * k); }
        d.f.w = w; d.f.d = dd;
        const ox = hd.sx ? (hd.sx * w * S) / 2 : 0, oy = hd.sy ? (hd.sy * dd * S) / 2 : 0;
        d.f.x = anchor.x + ox * Math.cos(a) - oy * Math.sin(a);
        d.f.y = anchor.y + ox * Math.sin(a) + oy * Math.cos(a);
        this.app.changed({});
        break;
      }
      case 'rotate': {
        begin();
        let a = (Math.atan2(-(p.x - d.f.x), p.y - d.f.y) * 180) / Math.PI;
        if (!e.shiftKey) a = Math.round(a / 15) * 15;
        d.f.rot = (a + 360) % 360;
        this.app.changed({});
        break;
      }
      case 'opening': {
        if (!moved && !d.changed) return;
        const ne = nearestEdge(this.st.rooms, p, 30 / this.z);
        if (ne) { begin(); d.o.x = ne.x; d.o.y = ne.y; this.app.changed({}); }
        break;
      }
      case 'rect': d.b = this.snap(p); break;
      case 'measure': {
        let q = this.snap(p, e.shiftKey ? null : d.a);
        d.b = { x: q.x, y: q.y };
        break;
      }
      case 'cal': {
        let q = p;
        if (this.ortho) { const dx = p.x - d.a.x, dy = p.y - d.a.y; q = Math.abs(dx) > Math.abs(dy) ? { x: p.x, y: d.a.y } : { x: d.a.x, y: p.y }; }
        d.b = q; break;
      }
    }
    this.draw();
  }

  onUp(e) {
    this.pointers.delete(e.pointerId);
    const d = this.drag;
    if (!d) return;
    if (d.type === 'pinch') { if (this.pointers.size === 0) this.drag = null; return; }
    this.drag = null;
    if (d.type === 'pan' && d.ctx) {
      const sp = this.local(e);
      if (Math.hypot(sp.x - d.sx, sp.y - d.sy) < 5) this.app.planContextMenu(e.clientX, e.clientY, this.hitAt(sp), this.toPlan(sp.x, sp.y));
      return;
    }
    if (d.type === 'measure') { this.measure = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) * this.z > 6 ? { a: d.a, b: d.b } : null; this.draw(); return; }
    if (d.type === 'furn') this.snapGuides = null;
    if (d.type === 'rect') {
      const { a, b } = d;
      if (Math.abs(a.x - b.x) * this.z > 8 && Math.abs(a.y - b.y) * this.z > 8) {
        this.addRoom([{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }]);
      }
    } else if (d.type === 'cal') {
      const len = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
      if (len * this.z > 10) this.app.calibrate(len, d);
    } else if (d.changed) {
      this.app.changed({ commit: true, panel: d.type === 'resize' || d.type === 'rotate' });
    }
    this.draw();
  }

  onDbl(e) {
    if (this.mode === 'room') { this.draft.pop(); this.finishPolygon(); return; }
    if (this.mode === 'select') {
      const sp = this.local(e), p = this.toPlan(sp.x, sp.y);
      if (this.furnAt(p) || this.openingAt(sp)) return;
      const r = this.roomAt(p);
      if (r) this.app.viewRoom(r.id);
    }
  }

  finishPolygon() {
    if (this.draft.length >= 3) this.addRoom(this.draft.slice());
    this.draft = [];
    this.draw();
  }

  addRoom(pts) {
    this.app.checkpoint();
    const n = this.st.rooms.length + 1;
    const r = newRoom(`Room ${n}`, pts, 'wood');
    this.st.rooms.push(r);
    this.app.setMode('select');
    this.app.select({ type: 'room', id: r.id });
    this.app.changed({ commit: true, panel: true });
    this.app.toast('Room added. Rename it and pick finishes in the panel.');
  }

  key(e) {
    if (e.key === 'Escape') {
      if (this.draft.length) { this.draft = []; this.draw(); return true; }
      if (this.measure) { this.measure = null; this.draw(); return true; }
      if (this.mode !== 'select') { this.app.setMode('select'); return true; }
      this.app.select(null); return true;
    }
    if (e.key === 'Enter' && this.mode === 'room') { this.finishPolygon(); return true; }
    if (e.key === 'Backspace' && this.mode === 'room' && this.draft.length) { this.draft.pop(); this.draw(); return true; }
    return false;
  }

  // ---------- drawing
  draw() {
    if (!this.W || this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = null; this._draw(); });
  }

  _draw() {
    if (this.onZoom) this.onZoom(this.z);
    const g = this.g, s = this.st, S = s.scale, z = this.z, dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#efebe4'; g.fillRect(0, 0, this.W, this.H);
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * this.vx, dpr * this.vy);

    // background: image or grid
    if (this.img && s.image) {
      g.fillStyle = '#fff'; g.fillRect(0, 0, s.imgW, s.imgH);
      g.globalAlpha = s.settings.planOpacity ?? 0.85;
      g.drawImage(this.img, 0, 0, s.imgW, s.imgH);
      g.globalAlpha = 1;
    } else {
      const tl = this.toPlan(0, 0), br = this.toPlan(this.W, this.H);
      const step = S * (z * S < 6 ? 5 : 1);
      g.lineWidth = 1 / z;
      for (let x = Math.floor(tl.x / step) * step; x < br.x; x += step) {
        g.strokeStyle = Math.round(x / S) % 5 === 0 ? 'rgba(80,70,60,0.18)' : 'rgba(80,70,60,0.07)';
        g.beginPath(); g.moveTo(x, tl.y); g.lineTo(x, br.y); g.stroke();
      }
      for (let y = Math.floor(tl.y / step) * step; y < br.y; y += step) {
        g.strokeStyle = Math.round(y / S) % 5 === 0 ? 'rgba(80,70,60,0.18)' : 'rgba(80,70,60,0.07)';
        g.beginPath(); g.moveTo(tl.x, y); g.lineTo(br.x, y); g.stroke();
      }
    }

    const sel = this.app.sel;
    // rooms
    for (const r of s.rooms) {
      if (r.pts.length < 2) continue;
      const isSel = sel && sel.type === 'room' && sel.id === r.id;
      g.beginPath();
      r.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
      g.fillStyle = hexA(r.floor.c1, s.image ? (isSel ? 0.55 : 0.4) : isSel ? 0.85 : 0.7);
      g.fill();
      g.lineJoin = 'round';
      r.pts.forEach((p, i) => {
        const q = r.pts[(i + 1) % r.pts.length];
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y);
        g.strokeStyle = (r.accents && r.accents[i]) || '#2f2b28';
        g.lineWidth = (r.accents && r.accents[i] ? 5 : 3) / z;
        g.stroke();
      });
      if (isSel) {
        g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
        g.strokeStyle = ACCENT; g.lineWidth = 2 / z; g.setLineDash([6 / z, 4 / z]); g.stroke(); g.setLineDash([]);
      }
    }
    const he = this.app.hoverEdge;
    if (he) {
      const r = s.rooms.find(x => x.id === he.roomId);
      if (r) { const a = r.pts[he.i], b = r.pts[(he.i + 1) % r.pts.length]; g.strokeStyle = ACCENT; g.lineWidth = 8 / z; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    }

    // furniture (rugs first so they sit under everything)
    const order = s.furniture.slice().sort((a, b) => (b.kind === 'rug') - (a.kind === 'rug'));
    for (const f of order) {
      const spec = this.fspec(f), w = spec.w * S, d = spec.d * S;
      const isSel = sel && sel.type === 'furniture' && sel.id === f.id;
      g.save(); g.translate(f.x, f.y); g.rotate(((f.rot || 0) * Math.PI) / 180);
      const pieces = footprint(f);
      for (const pc of pieces) {
        const px = pc.x * S, pz = pc.z * S, pw = pc.w * S, pd = pc.d * S;
        g.beginPath();
        if (pc.round) g.ellipse(px, pz, pw / 2, pd / 2, 0, 0, Math.PI * 2); else g.rect(px - pw / 2, pz - pd / 2, pw, pd);
        if (f.kind === 'rug') {
          g.fillStyle = hexA(spec.c1, 0.6); g.fill();
          g.strokeStyle = hexA(spec.c2, 0.8); g.lineWidth = 0.25 * S; g.stroke();
          continue;
        }
        const lamp = CATALOG[f.kind] && CATALOG[f.kind].lamp;
        g.fillStyle = pc.chair ? hexA(spec.o.chairColor || spec.c1, 0.85) : hexA(lamp ? '#ffe2a8' : spec.c1, 0.92);
        g.fill(); g.strokeStyle = '#2f2b28'; g.lineWidth = 1.2 / z; g.stroke();
        if (lamp && spec.o.on !== false) { g.beginPath(); g.arc(px, pz, Math.min(pw, pd) * 0.18, 0, Math.PI * 2); g.fillStyle = '#f2b544'; g.fill(); }
      }
      if (!['rug', 'plant', 'lamp', 'tablelamp', 'pendant', 'sidetable', 'roundtable'].includes(f.kind)) {
        g.lineWidth = 3 / z; g.strokeStyle = hexA(spec.c2, 1);
        g.beginPath(); g.moveTo(-w / 2, d / 2); g.lineTo(w / 2, d / 2); g.stroke();
      }
      if (f.kind.includes('bed')) { g.fillStyle = 'rgba(255,255,255,0.85)'; const pw = w > 4 * S ? w / 2 - 0.3 * S : w - 0.5 * S; const n = w > 4 * S ? 2 : 1; for (let i = 0; i < n; i++) g.fillRect(n === 1 ? -pw / 2 : i ? 0.1 * S : -pw - 0.1 * S, -d / 2 + 0.35 * S, pw, 1.1 * S); }
      if (isSel) { g.strokeStyle = ACCENT; g.lineWidth = 2.5 / z; g.strokeRect(-w / 2 - 2 / z, -d / 2 - 2 / z, w + 4 / z, d + 4 / z); }
      g.restore();
    }

    if (this.snapGuides) {
      g.strokeStyle = '#2a8f5b'; g.lineWidth = 5 / z; g.lineCap = 'round';
      for (const sg of this.snapGuides) { g.beginPath(); g.moveTo(sg.a.x, sg.a.y); g.lineTo(sg.b.x, sg.b.y); g.stroke(); }
      g.lineCap = 'butt';
    }

    // openings
    for (const o of s.openings) this.drawOpening(o, sel && sel.id === o.id);
    if (this.preview) this.drawOpening(newOpening(this.preview.type, this.preview.x, this.preview.y), false, true);

    // drafts
    if (this.mode === 'room' && this.draft.length) {
      const prev = this.draft[this.draft.length - 1];
      const m = this.mouse ? this.snap(this.mouse, prev) : null;
      g.strokeStyle = ACCENT; g.lineWidth = 2.5 / z; g.fillStyle = hexA(ACCENT, 0.12);
      g.beginPath(); this.draft.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      if (m) g.lineTo(m.x, m.y);
      g.fill(); g.stroke();
      if (m) this.lenLabel(prev, m);
    }
    const d = this.drag;
    if (d && d.type === 'rect') {
      g.strokeStyle = ACCENT; g.lineWidth = 2.5 / z; g.fillStyle = hexA(ACCENT, 0.12);
      g.fillRect(d.a.x, d.a.y, d.b.x - d.a.x, d.b.y - d.a.y); g.strokeRect(d.a.x, d.a.y, d.b.x - d.a.x, d.b.y - d.a.y);
    }
    if (d && d.type === 'cal') {
      g.strokeStyle = '#2a6fdb'; g.lineWidth = 3 / z; g.setLineDash([8 / z, 5 / z]);
      g.beginPath(); g.moveTo(d.a.x, d.a.y); g.lineTo(d.b.x, d.b.y); g.stroke(); g.setLineDash([]);
    }

    // ---- screen space overlay
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const f of s.furniture) {
      const spec = this.fspec(f);
      if (spec.w * S * z < 70 || spec.d * S * z < 22 || f.kind === 'rug') continue;
      const c = this.toScr(f);
      g.font = '10px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(30,26,22,0.75)';
      g.fillText((CATALOG[f.kind] || {}).label || f.kind, c.x, c.y);
    }
    for (const r of s.rooms) {
      if (r.pts.length < 3) continue;
      const c = this.toScr(centroid(r.pts));
      const sqft = area(r.pts) / (S * S);
      g.font = '600 13px Inter, system-ui, sans-serif';
      const label = r.name;
      const tw = Math.max(g.measureText(label).width, 50) + 14;
      g.fillStyle = 'rgba(255,255,255,0.85)';
      roundRect(g, c.x - tw / 2, c.y - 17, tw, 34, 8); g.fill();
      g.fillStyle = '#2b2622'; g.fillText(label, c.x, c.y - 6);
      g.font = '11px Inter, system-ui, sans-serif'; g.fillStyle = '#6b625a';
      g.fillText(fmtArea(sqft), c.x, c.y + 8);
    }
    const sr = this.selRoom();
    if (sr) {
      g.font = '600 11px Inter, system-ui, sans-serif';
      sr.pts.forEach((a, i) => {
        const b = sr.pts[(i + 1) % sr.pts.length], e = edgeInfo(sr.pts, i);
        const m = this.toScr({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        const lp = { x: m.x + e.nx * 30, y: m.y + e.ny * 30 };
        const txt = fmtFt(e.L / S);
        const tw = g.measureText(txt).width + 10;
        g.fillStyle = '#2b2622'; roundRect(g, lp.x - tw / 2, lp.y - 9, tw, 18, 9); g.fill();
        g.fillStyle = '#fff'; g.fillText(txt, lp.x, lp.y);
        g.beginPath(); g.arc(m.x, m.y, 5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.stroke();
        g.strokeStyle = ACCENT; g.beginPath(); g.moveTo(m.x - 3, m.y); g.lineTo(m.x + 3, m.y); g.moveTo(m.x, m.y - 3); g.lineTo(m.x, m.y + 3); g.stroke();
      });
      sr.pts.forEach((p, i) => {
        const v = this.toScr(p);
        g.fillStyle = sel.vertex === i ? ACCENT : '#fff'; g.strokeStyle = ACCENT; g.lineWidth = 2;
        g.fillRect(v.x - 5, v.y - 5, 10, 10); g.strokeRect(v.x - 5, v.y - 5, 10, 10);
      });
    }
    const sf = this.selFurn();
    if (sf) {
      const h = this.toScr(this.rotHandle(sf)), c = this.toScr(sf);
      g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(h.x, h.y); g.stroke();
      g.beginPath(); g.arc(h.x, h.y, 7, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke();
      g.beginPath(); g.arc(h.x, h.y, 3.5, -2.2, 1.6); g.stroke();
      for (const hd of this.sizeHandles(sf)) {
        const q = this.toScr(hd);
        g.fillStyle = '#fff'; g.strokeStyle = ACCENT; g.lineWidth = 1.5;
        if (hd.sx && hd.sy) { g.fillRect(q.x - 4.5, q.y - 4.5, 9, 9); g.strokeRect(q.x - 4.5, q.y - 4.5, 9, 9); }
        else { g.beginPath(); g.arc(q.x, q.y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
      }
      const spec = this.fspec(sf);
      const txt = `${fmtFt(spec.w)} × ${fmtFt(spec.d)}`;
      g.font = '600 11px Inter, system-ui, sans-serif';
      const tw = g.measureText(txt).width + 12;
      const ty = Math.min(...this.sizeHandles(sf).map(q => this.toScr(q).y), c.y) - 18;
      g.fillStyle = d && d.type === 'resize' ? ACCENT : '#2b2622';
      roundRect(g, c.x - tw / 2, ty - 9, tw, 18, 9); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, c.x, ty);
    }
    const ms = d && d.type === 'measure' ? d : this.measure;
    if (ms) {
      const a = this.toScr(ms.a), b = this.toScr(ms.b);
      g.strokeStyle = '#7a3fd1'; g.lineWidth = 2; g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]);
      const nx = -(b.y - a.y), ny = b.x - a.x, nl = Math.hypot(nx, ny) || 1;
      for (const q of [a, b]) { g.beginPath(); g.moveTo(q.x - (nx / nl) * 7, q.y - (ny / nl) * 7); g.lineTo(q.x + (nx / nl) * 7, q.y + (ny / nl) * 7); g.stroke(); }
      const txt = fmtFt(Math.hypot(ms.b.x - ms.a.x, ms.b.y - ms.a.y) / S);
      g.font = '700 12px Inter, system-ui, sans-serif';
      const tw = g.measureText(txt).width + 14, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      g.fillStyle = '#7a3fd1'; roundRect(g, mx - tw / 2, my - 22, tw, 20, 10); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, mx, my - 12);
    }
    if (d && d.type === 'cal') this.lenLabel(d.a, d.b, true);
    if (d && d.type === 'rect') {
      this.lenLabel(d.a, { x: d.b.x, y: d.a.y }); this.lenLabel({ x: d.b.x, y: d.a.y }, d.b);
    }
    if (this.mode === 'room' && this.draft.length >= 3) {
      const f0 = this.toScr(this.draft[0]);
      g.beginPath(); g.arc(f0.x, f0.y, 8, 0, Math.PI * 2); g.strokeStyle = ACCENT; g.lineWidth = 2; g.stroke();
    }
    if (this.mode === 'room' && this.mouse) {
      const m = this.snap(this.mouse, this.draft[this.draft.length - 1]);
      const ms = this.toScr(m);
      g.strokeStyle = 'rgba(217,102,43,0.5)'; g.lineWidth = 1; g.setLineDash([4, 4]);
      if (m.guideX) { const gs = this.toScr(m.guideX); g.beginPath(); g.moveTo(gs.x, gs.y); g.lineTo(ms.x, ms.y); g.stroke(); }
      if (m.guideY) { const gs = this.toScr(m.guideY); g.beginPath(); g.moveTo(gs.x, gs.y); g.lineTo(ms.x, ms.y); g.stroke(); }
      g.setLineDash([]);
      g.beginPath(); g.arc(ms.x, ms.y, m.snap === 'vertex' ? 7 : 4, 0, Math.PI * 2); g.fillStyle = m.snap ? ACCENT : '#fff'; g.fill(); g.strokeStyle = ACCENT; g.stroke();
    }
  }

  lenLabel(a, b, cal) {
    const g = this.g, S = this.st.scale;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L * this.z < 20) return;
    const m = this.toScr({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const txt = cal ? (this.st.calibrated ? `${fmtFt(L / S)} (release to set)` : 'Release, then type the real length') : fmtFt(L / S);
    g.font = '600 11px Inter, system-ui, sans-serif';
    const tw = g.measureText(txt).width + 12;
    g.fillStyle = cal ? '#2a6fdb' : ACCENT; roundRect(g, m.x - tw / 2, m.y - 22, tw, 18, 9); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, m.x, m.y - 13);
  }

  drawOpening(o, isSel, ghost) {
    const g = this.g, z = this.z;
    const gm = this.openingGeom(o);
    if (!gm) {
      g.beginPath(); g.arc(o.x, o.y, 6 / z, 0, Math.PI * 2); g.fillStyle = '#c0392b'; g.fill();
      return;
    }
    const { e, p0, p1, hw } = gm;
    g.save();
    if (ghost) g.globalAlpha = 0.6;
    g.lineCap = 'butt';
    g.strokeStyle = '#ffffff'; g.lineWidth = 7 / z;
    g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke();
    const col = isSel ? ACCENT : o.type === 'window' ? '#2a7fc9' : '#2f2b28';
    if (o.type === 'window') {
      const off = 3.5 / z;
      g.strokeStyle = col; g.lineWidth = 1.5 / z;
      for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(p0.x + e.nx * off * k, p0.y + e.ny * off * k); g.lineTo(p1.x + e.nx * off * k, p1.y + e.ny * off * k); g.stroke(); }
    } else if (o.type === 'door') {
      const sgn = o.swingOut ? -1 : 1;
      const hinge = o.hingeRight ? p1 : p0;
      const u = o.hingeRight ? { x: -e.dx, y: -e.dy } : { x: e.dx, y: e.dy };
      const nv = { x: e.nx * sgn, y: e.ny * sgn }, w = hw * 2;
      g.strokeStyle = col; g.lineWidth = 2 / z;
      g.beginPath(); g.moveTo(hinge.x, hinge.y); g.lineTo(hinge.x + nv.x * w, hinge.y + nv.y * w); g.stroke();
      const a1 = Math.atan2(u.y, u.x), a2 = Math.atan2(nv.y, nv.x);
      let diff = a2 - a1; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
      g.lineWidth = 1 / z; g.setLineDash([4 / z, 3 / z]);
      g.beginPath(); g.arc(hinge.x, hinge.y, w, a1, a2, diff < 0); g.stroke(); g.setLineDash([]);
    } else {
      g.strokeStyle = col; g.lineWidth = 2 / z; g.setLineDash([3 / z, 3 / z]);
      g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke(); g.setLineDash([]);
    }
    g.lineWidth = 2 / z; g.strokeStyle = col;
    for (const p of [p0, p1]) { g.beginPath(); g.moveTo(p.x - e.nx * 5 / z, p.y - e.ny * 5 / z); g.lineTo(p.x + e.nx * 5 / z, p.y + e.ny * 5 / z); g.stroke(); }
    g.restore();
  }
}

function hexA(hex, a) {
  const n = parseInt((hex || '#888888').slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export { uid };
