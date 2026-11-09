import { Scene3D } from './scene3d.js';
import { PlanEditor } from './editor2d.js';
import { newState, sampleState, newRoom, FLOOR_TYPES, PAINTS, TRIMS, uid, defaultSettings } from './state.js';
import { CATALOG, furnitureDefaults } from './furniture.js';
import { autoTrace } from './autotrace.js';
import { fmtFt, parseLength, centroid, edgeInfo, area, matchOpening } from './geom.js';

const KEY = 'floorplan-studio-v1';
const $ = s => document.querySelector(s);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}

const MODES = [
  ['select', 'Select', 'M4 3l7 17 2-7 7-2z'],
  ['calibrate', 'Set scale', 'M3 17h18M6 17v-3M10 17v-5M14 17v-3M18 17v-5'],
  ['wand', 'Auto-trace', 'M4 20L14 10M15 4v3M15 13v3M11 8h-3M22 8h-3M18 5l-1.5 1.5M18 11l-1.5-1.5'],
  ['room', 'Draw room', 'M4 6l6-2 10 4-2 10-12 2z'],
  ['rect', 'Rectangle', 'M4 5h16v14H4z'],
  ['door', 'Door', 'M5 20V4h9v16M5 20h14M11 12h1'],
  ['window', 'Window', 'M4 4h16v16H4zM12 4v16M4 12h16'],
  ['opening', 'Opening', 'M4 20V6a8 8 0 0116 0v14'],
];

const HINTS = {
  select: 'Click a room, door, window or furniture to edit it. Drag to move things. Double click a room to see it in 3D. Scroll or pinch to zoom; drag empty space to pan.',
  calibrate: 'Drag along a wall whose real length you know (a room labeled 12\' x 14\' works great), then type that length.',
  wand: 'Click inside a room on your screenshot and it will be traced automatically. Keep clicking rooms, press Esc when done.',
  room: 'Click each corner of the room. Click the first point or press Enter to finish. Backspace removes the last point. Hold Shift to turn off straight line snapping.',
  rect: 'Drag from one corner of the room to the opposite corner.',
  door: 'Click on a wall to add a door. Then drag it along the wall to position it.',
  window: 'Click on an outside wall to add a window.',
  opening: 'Click on a wall to add a doorless opening (archway or pass through).',
};

function loadSaved() {
  try { const s = localStorage.getItem(KEY); if (s) { const st = JSON.parse(s); st.settings = { ...defaultSettings(), ...st.settings }; return st; } } catch (e) { /* ignore */ }
  return null;
}

class App {
  constructor() {
    this.state = loadSaved() || sampleState();
    this.sel = null; this.hist = []; this.fut = [];
    this.hoverEdge = null;
    this.wand = { threshold: 150, gapFt: 1.6, ignoreThin: true };
    this.activeRoomView = null;
    this.layout = (() => { try { return localStorage.getItem(KEY + ':layout'); } catch (e) { return null; } })() || 'split';
    if (window.innerWidth < 860 && this.layout === 'split') this.layout = 'plan';

    this.buildTools();
    this.editor = new PlanEditor($('#plan'), this);
    this.editor.setImage(this.state.image);
    this.scene = new Scene3D($('#view3d'));
    this.scene.build(this.state);
    this.renderViews();
    this.setLayout(this.layout);
    this.setMode('select');
    this.renderPanel();
    this.bindGlobal();
  }

  // ---------- state & history
  snapshot() { const { image, ...rest } = this.state; void image; return JSON.stringify(rest); }
  checkpoint() { this.hist.push(this.snapshot()); if (this.hist.length > 100) this.hist.shift(); this.fut = []; }
  restore(str) { const img = this.state.image; this.state = { ...JSON.parse(str), image: img }; }
  undo() { if (!this.hist.length) return this.toast('Nothing to undo'); this.fut.push(this.snapshot()); this.restore(this.hist.pop()); this.afterRestore(); }
  redo() { if (!this.fut.length) return this.toast('Nothing to redo'); this.hist.push(this.snapshot()); this.restore(this.fut.pop()); this.afterRestore(); }
  afterRestore() {
    if (this.sel && !this.findSel()) this.sel = null;
    this.changed({ commit: true, panel: true });
  }
  findSel() {
    const s = this.sel; if (!s) return null;
    const list = s.type === 'room' ? this.state.rooms : s.type === 'opening' ? this.state.openings : this.state.furniture;
    return list.find(x => x.id === s.id) || null;
  }

  changed({ commit = false, panel = false, rebuild = true } = {}) {
    this.editor.draw();
    if (rebuild && !this._rb) {
      this._rb = setTimeout(() => { this._rb = null; this.scene.build(this.state); this.renderViews(); }, 40);
    }
    if (commit) this.save();
    if (panel) this.renderPanel();
  }

  save() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(this.state)); }
      catch (e) {
        try { const { image, ...rest } = this.state; void image; localStorage.setItem(KEY, JSON.stringify(rest)); } catch (e2) { /* ignore */ }
        if (!this._warned) { this._warned = true; this.toast('Autosave is full, so the screenshot is not saved in the browser. Use Export to keep a full copy.'); }
      }
    }, 400);
  }

  select(sel) {
    this.sel = sel;
    this.hoverEdge = null;
    this.renderPanel();
    this.editor.draw();
  }

  setMode(m) {
    if (m === 'wand' && !this.state.image) { this.toast('Import a floor plan screenshot first, then auto-trace its rooms.'); m = 'select'; }
    this.editor.setMode(m);
    document.querySelectorAll('#tools [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    $('#hint').textContent = HINTS[m] || '';
    if (m === 'wand') this.renderPanel();
    else if (this._lastMode === 'wand') this.renderPanel();
    this._lastMode = m;
  }

  setLayout(l) {
    this.layout = l;
    $('#stage').dataset.layout = l;
    document.querySelectorAll('#layoutSeg button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
    try { localStorage.setItem(KEY + ':layout', l); } catch (e) { /* ignore */ }
    requestAnimationFrame(() => { this.editor.resize(); this.scene.resize(); });
  }

  toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('show'), 3800);
  }

  // ---------- actions
  calibrate(lenPx) {
    const v = prompt('How long is that line in real life?\nExamples: 12\'  or  12\' 6"  or  12.5', '');
    if (v == null) return;
    const ft = parseLength(v);
    if (!(ft > 0)) { this.toast('Could not read that length. Try something like 12\' 6"'); return; }
    this.checkpoint();
    this.state.scale = lenPx / ft;
    this.state.calibrated = true;
    this.setMode('select');
    this.changed({ commit: true, panel: true });
    this.toast(`Scale set: ${fmtFt(ft)} = ${Math.round(lenPx)} px. Next, trace your rooms.`);
  }

  autoTrace(p) {
    const img = this.editor.img;
    if (!img) return this.toast('Import a floor plan screenshot first.');
    const res = autoTrace(img, this.state.imgW, this.state.imgH, p.x, p.y, { ...this.wand, scale: this.state.scale, wallFt: this.state.settings.wallThickness });
    if (res.error) return this.toast(res.error);
    this.checkpoint();
    const r = newRoom(`Room ${this.state.rooms.length + 1}`, res.pts, 'wood');
    this.state.rooms.push(r);
    this.sel = { type: 'room', id: r.id };
    this.changed({ commit: true, panel: true });
    this.toast(`Traced "${r.name}" (${Math.round(area(r.pts) / this.state.scale ** 2)} sq ft). Click another room, or Esc to finish.`);
  }

  viewRoom(id, idx = 0) {
    const go = () => {
      const list = this.scene.views.rooms[id];
      if (!list || !list.length) return;
      this.activeRoomView = { roomId: id, label: list[Math.min(idx, list.length - 1)].label };
      this.scene.setView(list[Math.min(idx, list.length - 1)]);
      this.renderViews();
      if (this.layout === 'plan') this.setLayout(window.innerWidth < 860 ? '3d' : 'split');
    };
    if (this._rb) { clearTimeout(this._rb); this._rb = null; this.scene.build(this.state); }
    go();
  }
  viewOverview() {
    this.activeRoomView = null;
    this.scene.setView(this.scene.views.overview);
    this.renderViews();
  }

  async importImage(file) {
    if (!file || !file.type.startsWith('image/')) { this.toast('Please choose an image file (PNG or JPG screenshot).'); return; }
    const url = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(file); });
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    const max = 2400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), hh = Math.round(img.naturalHeight * k);
    const cv = h('canvas'); cv.width = w; cv.height = hh;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); g.drawImage(img, 0, 0, w, hh);
    const data = cv.toDataURL('image/jpeg', 0.9);
    let fresh = true;
    if (this.state.rooms.length) fresh = confirm('Start a new plan from this screenshot?\n\nOK = new plan (clears current rooms)\nCancel = keep rooms and just swap the background image');
    if (fresh) {
      const s = newState();
      s.settings = this.state.settings;
      s.image = data; s.imgW = w; s.imgH = hh; s.scale = w / 50; s.calibrated = false;
      this.state = s; this.hist = []; this.fut = [];
      this.sel = null;
    } else {
      this.checkpoint();
      this.state.image = data; this.state.imgW = w; this.state.imgH = hh;
    }
    this.editor.setImage(data);
    this.editor.fit();
    this.scene.currentView = null;
    this.activeRoomView = null;
    this.changed({ commit: true, panel: true });
    if (fresh) { this.setMode('calibrate'); this.toast('Step 2: drag along a wall you know the length of to set the scale.'); }
  }

  loadSample() {
    if (this.state.rooms.length && !confirm('Load the sample apartment? Your current plan will be replaced (Export it first if you want to keep it).')) return;
    this.state = sampleState(); this.hist = []; this.fut = []; this.sel = null;
    this.editor.setImage(null); this.editor.fit();
    this.scene.currentView = null; this.activeRoomView = null;
    this.changed({ commit: true, panel: true });
  }
  newBlank() {
    if (this.state.rooms.length && !confirm('Start a blank plan? Your current plan will be replaced (Export it first if you want to keep it).')) return;
    const s = newState(); s.settings = this.state.settings; s.calibrated = true;
    this.state = s; this.hist = []; this.fut = []; this.sel = null;
    this.editor.setImage(null); this.editor.fit();
    this.scene.currentView = null; this.activeRoomView = null;
    this.changed({ commit: true, panel: true });
    this.setMode('rect');
  }

  exportJSON() {
    const blob = new Blob([JSON.stringify(this.state)], { type: 'application/json' });
    download(URL.createObjectURL(blob), 'my-apartment.floorplan.json');
  }
  async importJSON(file) {
    try {
      const st = JSON.parse(await file.text());
      if (!st.rooms) throw new Error('bad');
      st.settings = { ...defaultSettings(), ...st.settings };
      this.state = st; this.hist = []; this.fut = []; this.sel = null;
      this.editor.setImage(st.image || null); this.editor.fit();
      this.scene.currentView = null; this.activeRoomView = null;
      this.changed({ commit: true, panel: true });
      this.toast('Plan loaded.');
    } catch (e) { this.toast('That file does not look like a floor plan export.'); }
  }
  snapshotImage() {
    if (this.layout === 'plan') { this.toast('Switch to the 3D view first.'); return; }
    download(this.scene.snapshot(), `room-view-${Date.now()}.png`);
  }

  deleteSelected() {
    const s = this.sel; if (!s) return;
    this.checkpoint();
    if (s.type === 'room') {
      const r = this.state.rooms.find(x => x.id === s.id);
      if (r && s.vertex != null && r.pts.length > 3) { r.pts.splice(s.vertex, 1); this.sel = { type: 'room', id: r.id }; }
      else this.state.rooms = this.state.rooms.filter(x => x.id !== s.id), this.sel = null;
    } else if (s.type === 'opening') { this.state.openings = this.state.openings.filter(x => x.id !== s.id); this.sel = null; }
    else { this.state.furniture = this.state.furniture.filter(x => x.id !== s.id); this.sel = null; }
    this.changed({ commit: true, panel: true });
  }

  addFurniture(kind, roomId) {
    this.checkpoint();
    let c;
    const room = roomId && this.state.rooms.find(r => r.id === roomId);
    if (room) c = centroid(room.pts);
    else { const ed = this.editor; c = ed.toPlan(ed.W / 2, ed.H / 2); }
    const f = { id: uid(), kind, x: c.x, y: c.y, rot: 0, ...furnitureDefaults(kind) };
    this.state.furniture.push(f);
    this.setMode('select');
    this.select({ type: 'furniture', id: f.id });
    this.changed({ commit: true });
    this.toast(`${CATALOG[kind].label} added. Drag it into place; use the round handle to rotate.`);
  }
  duplicate() {
    const f = this.findSel(); if (!f || this.sel.type !== 'furniture') return;
    this.checkpoint();
    const n = { ...f, id: uid(), x: f.x + this.state.scale, y: f.y + this.state.scale };
    this.state.furniture.push(n);
    this.select({ type: 'furniture', id: n.id });
    this.changed({ commit: true });
  }

  // ---------- UI building
  buildTools() {
    const bar = $('#tools');
    for (const [m, label, d] of MODES) {
      bar.append(h('button', { class: 'tool', 'data-mode': m, title: label, onclick: () => this.setMode(m) },
        svg(d), h('span', {}, label)));
    }
    bar.append(h('div', { class: 'sep' }));
    bar.append(h('button', { class: 'tool', title: 'Fit plan to screen', onclick: () => this.editor.fit() }, svg('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), h('span', {}, 'Fit')));
    const ortho = h('button', { class: 'tool on', title: 'Snap lines straight (horizontal / vertical)', onclick: () => { this.editor.ortho = !this.editor.ortho; ortho.classList.toggle('on', this.editor.ortho); } }, svg('M4 20V4M4 20h16'), h('span', {}, 'Straight'));
    bar.append(ortho);
  }

  renderViews() {
    const bar = $('#viewbar'); bar.innerHTML = '';
    const v = this.scene.views;
    const ar = this.activeRoomView;
    if (ar && !v.rooms[ar.roomId]) { this.activeRoomView = null; this.scene.setView(v.overview); return this.renderViews(); }
    if (ar) {
      const nv = v.rooms[ar.roomId].find(x => x.label === ar.label);
      if (nv) this.scene.currentView = nv;
    }
    const row1 = h('div', { class: 'chips' });
    row1.append(h('button', { class: 'chip' + (!ar ? ' on' : ''), onclick: () => this.viewOverview() }, 'Whole home'));
    for (const r of this.state.rooms) {
      if (!v.rooms[r.id]) continue;
      row1.append(h('button', { class: 'chip' + (ar && ar.roomId === r.id ? ' on' : ''), onclick: () => this.viewRoom(r.id) }, r.name));
    }
    bar.append(row1);
    if (ar) {
      const row2 = h('div', { class: 'chips sub' });
      v.rooms[ar.roomId].forEach((vw, i) => row2.append(h('button', { class: 'chip small' + (vw.label === ar.label ? ' on' : ''), onclick: () => this.viewRoom(ar.roomId, i) }, vw.label)));
      bar.append(row2);
    }
    const eye = this.scene.mode === 'eye';
    $('#viewhelp').textContent = eye ? 'Drag to look around · scroll or pinch to zoom' : 'Drag to orbit · right drag to pan · scroll to zoom';
  }

  renderPanel() {
    const p = $('#panel');
    const scroll = p.scrollTop;
    p.innerHTML = '';
    const s = this.sel, item = this.findSel();
    if (this.editor && this.editor.mode === 'wand') p.append(this.wandPanel());
    if (!s || !item) p.append(...this.homePanel());
    else if (s.type === 'room') p.append(...this.roomPanel(item));
    else if (s.type === 'opening') p.append(...this.openingPanel(item));
    else p.append(...this.furniturePanel(item));
    p.scrollTop = scroll;
  }

  // ----- panel pieces
  section(title, ...kids) { return h('section', { class: 'card' }, title ? h('h3', {}, title) : null, ...kids); }

  colorField(label, value, set, swatches = PAINTS, opts = {}) {
    let pending = false;
    const inp = h('input', { type: 'color', value: value || '#ffffff' });
    inp.addEventListener('input', () => { if (!pending) { this.checkpoint(); pending = true; } set(inp.value); this.changed({}); });
    inp.addEventListener('change', () => { pending = false; this.changed({ commit: true, panel: !!opts.panel }); });
    const sw = h('div', { class: 'swatches' }, swatches.map(([n, c]) => h('button', {
      class: 'sw', title: n, style: { background: c }, onclick: () => { this.checkpoint(); set(c); inp.value = c; this.changed({ commit: true, panel: !!opts.panel }); },
    })));
    return h('div', { class: 'field' }, h('label', {}, label, opts.extra || null), h('div', { class: 'colorrow' }, inp, sw));
  }
  numField(label, value, set, { min = 0, max = 1000, step = 1, unit = '' } = {}) {
    const inp = h('input', { type: 'number', value: +(+value).toFixed(2), min, max, step });
    let pending = false;
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value);
      if (!isFinite(v)) return;
      if (!pending) { this.checkpoint(); pending = true; }
      set(Math.max(min, Math.min(max, v))); this.changed({});
    });
    inp.addEventListener('change', () => { pending = false; this.changed({ commit: true }); });
    return h('div', { class: 'field inline' }, h('label', {}, label), h('div', { class: 'numwrap' }, inp, unit ? h('span', { class: 'unit' }, unit) : null));
  }
  rangeField(label, value, set, { min = 0, max = 100, step = 1, fmt = v => v } = {}) {
    const out = h('span', { class: 'val' }, fmt(value));
    const inp = h('input', { type: 'range', value, min, max, step });
    let pending = false;
    inp.addEventListener('input', () => { if (!pending) { this.checkpoint(); pending = true; } const v = parseFloat(inp.value); set(v); out.textContent = fmt(v); this.changed({}); });
    inp.addEventListener('change', () => { pending = false; this.changed({ commit: true }); });
    return h('div', { class: 'field' }, h('label', {}, label, out), inp);
  }
  selectField(label, value, options, set, panel = true) {
    const sel = h('select', {}, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    sel.addEventListener('change', () => { this.checkpoint(); set(sel.value); this.changed({ commit: true, panel }); });
    return h('div', { class: 'field inline' }, h('label', {}, label), sel);
  }
  toggleField(label, value, set, panel = false) {
    const inp = h('input', { type: 'checkbox', checked: !!value });
    inp.addEventListener('change', () => { this.checkpoint(); set(inp.checked); this.changed({ commit: true, panel }); });
    return h('label', { class: 'toggle' }, inp, h('span', {}, label));
  }
  segField(label, value, options, set) {
    return h('div', { class: 'field inline' }, h('label', {}, label), h('div', { class: 'seg small' }, options.map(([v, l]) =>
      h('button', { class: v === value ? 'on' : '', onclick: () => { this.checkpoint(); set(v); this.changed({ commit: true, panel: true }); } }, l))));
  }

  wandPanel() {
    return this.section('Auto-trace settings',
      h('p', { class: 'muted' }, 'Click inside each room on the screenshot. If a trace spills into the next room, raise Gap closing. If it misses thin walls, raise Wall darkness.'),
      this.rangeField('Wall darkness', this.wand.threshold, v => { this.wand.threshold = v; }, { min: 60, max: 230, step: 5 }),
      this.rangeField('Gap closing', this.wand.gapFt, v => { this.wand.gapFt = v; }, { min: 0.3, max: 3.5, step: 0.1, fmt: v => `${v.toFixed(1)} ft` }),
      this.toggleField('Ignore thin lines (door swings, text). Turn off if your walls are drawn with thin lines.', this.wand.ignoreThin, v => { this.wand.ignoreThin = v; }),
    );
  }

  homePanel() {
    const st = this.state, set = st.settings;
    const step = (n, done, title, desc, btn) => h('li', { class: done ? 'done' : '' }, h('div', { class: 'num' }, done ? '✓' : n), h('div', {}, h('b', {}, title), h('p', {}, desc), btn || null));
    const out = [];
    out.push(this.section('Bring your floor plan to life',
      h('ol', { class: 'steps' },
        step(1, !!st.image, 'Import your floor plan', 'A screenshot or photo works. You can also paste it (Ctrl/Cmd + V) or drop it on the plan.',
          h('button', { class: 'btn primary', onclick: () => $('#fileImg').click() }, 'Choose screenshot')),
        step(2, st.calibrated && !!st.image, 'Set the scale', 'Drag along one wall you know the length of and type it in.',
          h('button', { class: 'btn', onclick: () => this.setMode('calibrate') }, 'Set scale')),
        step(3, st.rooms.length > 0, 'Trace the rooms', 'Use Auto-trace (click inside a room), or draw corners by hand.',
          h('div', { class: 'btnrow' }, h('button', { class: 'btn', onclick: () => this.setMode('wand') }, 'Auto-trace'), h('button', { class: 'btn', onclick: () => this.setMode('room') }, 'Draw'))),
        step(4, st.openings.length > 0, 'Add doors and windows', 'Click a wall to place one. Drag it along the wall.',
          h('div', { class: 'btnrow' }, h('button', { class: 'btn', onclick: () => this.setMode('door') }, 'Door'), h('button', { class: 'btn', onclick: () => this.setMode('window') }, 'Window'))),
        step(5, false, 'Style everything', 'Click any room, door, window or furniture to change floors, paint, trim and more. Pick a room above the 3D view to stand in its doorway.'),
      ),
      h('div', { class: 'btnrow' }, h('button', { class: 'btn ghost', onclick: () => this.loadSample() }, 'Load sample apartment'), h('button', { class: 'btn ghost', onclick: () => this.newBlank() }, 'Blank plan')),
    ));

    if (st.rooms.length) {
      out.push(this.section('Rooms', h('div', { class: 'list' }, st.rooms.map(r => h('div', { class: 'listrow' },
        h('span', { class: 'dot', style: { background: r.floor.c1, borderColor: r.wall } }),
        h('button', { class: 'linkish', onclick: () => this.select({ type: 'room', id: r.id }) }, r.name, h('small', {}, ` ${Math.round(area(r.pts) / st.scale ** 2)} sq ft`)),
        h('button', { class: 'btn tiny', onclick: () => this.viewRoom(r.id) }, '3D view'))))));
    }

    out.push(this.section('Whole home',
      this.colorField('Paint every wall', st.rooms[0]?.wall || '#efe7d8', c => st.rooms.forEach(r => { r.wall = c; r.accents = {}; })),
      this.colorField('Baseboards & trim', set.trimColor, c => { set.trimColor = c; st.rooms.forEach(r => (r.baseboard = null)); }, TRIMS),
      this.colorField('Doors', set.doorColor, c => { set.doorColor = c; st.openings.forEach(o => (o.doorColor = null)); }, TRIMS),
      this.colorField('Door frames', set.doorFrameColor, c => { set.doorFrameColor = c; st.openings.forEach(o => { if (o.type !== 'window') o.frameColor = null; }); }, TRIMS),
      this.colorField('Window frames', set.windowFrameColor, c => { set.windowFrameColor = c; st.openings.forEach(o => { if (o.type === 'window') o.frameColor = null; }); }, TRIMS),
      this.colorField('Ceilings', set.ceilingColor, c => { set.ceilingColor = c; st.rooms.forEach(r => (r.ceiling = null)); }, PAINTS.slice(0, 6)),
      this.segField('Light bulbs', set.lighting, [['warm', 'Warm'], ['neutral', 'Neutral'], ['cool', 'Cool']], v => (set.lighting = v)),
      this.rangeField('Brightness', set.brightness, v => (set.brightness = v), { min: 0.4, max: 2, step: 0.05, fmt: v => `${Math.round(v * 100)}%` }),
      this.numField('Ceiling height', set.wallHeight * 12, v => (set.wallHeight = Math.max(72, v) / 12), { min: 72, max: 240, step: 1, unit: 'in' }),
      this.numField('Door height', set.doorHeight * 12, v => (set.doorHeight = v / 12), { min: 60, max: 120, step: 1, unit: 'in' }),
      this.numField('Wall thickness', set.wallThickness * 12, v => (set.wallThickness = Math.max(2, v) / 12), { min: 2, max: 14, step: 0.5, unit: 'in' }),
      this.toggleField('Crown molding', set.crown, v => (set.crown = v)),
      this.toggleField('Cut walls down in the whole home view', set.cutaway, v => (set.cutaway = v)),
      st.image ? this.toggleField('Show screenshot under the 3D model', set.planIn3D, v => (set.planIn3D = v)) : null,
      st.image ? this.rangeField('Screenshot opacity (plan)', set.planOpacity, v => (set.planOpacity = v), { min: 0.1, max: 1, step: 0.05, fmt: v => `${Math.round(v * 100)}%` }) : null,
    ));
    out.push(this.catalog(null));
    return out;
  }

  catalog(roomId) {
    const groups = {};
    for (const [k, c] of Object.entries(CATALOG)) (groups[c.group] ||= []).push([k, c]);
    return this.section(roomId ? 'Add furniture to this room' : 'Add furniture',
      ...Object.entries(groups).map(([g, items]) => h('div', { class: 'catgroup' }, h('div', { class: 'catlabel' }, g),
        h('div', { class: 'cat' }, items.map(([k, c]) => h('button', { class: 'catbtn', onclick: () => this.addFurniture(k, roomId) }, h('span', { class: 'catsw', style: { background: c.c1, borderColor: c.c2 } }), c.label))))));
  }

  roomPanel(r) {
    const st = this.state, S = st.scale, ft = FLOOR_TYPES[r.floor.type] || FLOOR_TYPES.wood;
    const name = h('input', { type: 'text', value: r.name, class: 'title-input' });
    let pend = false;
    name.addEventListener('input', () => { if (!pend) { this.checkpoint(); pend = true; } r.name = name.value; this.changed({ rebuild: false }); this.renderViewsSoon(); });
    name.addEventListener('change', () => { pend = false; this.changed({ commit: true, rebuild: false }); });
    const b = r.pts.length;
    const header = this.section(null,
      h('div', { class: 'crumb' }, h('button', { class: 'linkish', onclick: () => this.select(null) }, '← All rooms'), h('span', {}, 'Room')),
      name,
      h('p', { class: 'muted' }, `${Math.round(area(r.pts) / S ** 2)} sq ft · ${b} walls`),
      h('div', { class: 'btnrow' },
        h('button', { class: 'btn primary', onclick: () => this.viewRoom(r.id) }, 'See it in 3D'),
        this.sel.vertex != null && r.pts.length > 3 ? h('button', { class: 'btn', onclick: () => this.deleteSelected() }, 'Delete corner') : null,
        h('button', { class: 'btn danger', onclick: () => { if (confirm(`Delete ${r.name}?`)) { this.sel = { type: 'room', id: r.id }; this.deleteSelected(); } } }, 'Delete room')),
    );

    const typeSel = this.selectField('Type', r.floor.type, Object.entries(FLOOR_TYPES).map(([k, v]) => [k, v.label]), v => {
      const nt = FLOOR_TYPES[v]; r.floor = { type: v, c1: nt.presets[0][1], c2: nt.presets[0][2], size: nt.size || 1, dir: r.floor.dir || 0 };
    });
    const presets = h('div', { class: 'presets' }, ft.presets.map(([n, c1, c2]) => h('button', {
      class: 'preset' + (r.floor.c1 === c1 && r.floor.c2 === c2 ? ' on' : ''), title: n,
      onclick: () => { this.checkpoint(); r.floor.c1 = c1; r.floor.c2 = c2; this.changed({ commit: true, panel: true }); },
    }, h('span', { class: 'pv', style: { background: `linear-gradient(135deg, ${c1} 60%, ${c2} 60%)` } }), n)));
    const floorCard = this.section('Floor', typeSel, presets,
      this.colorField('Main color', r.floor.c1, c => (r.floor.c1 = c), PAINTS.slice(0, 0)),
      this.colorField(ft.c2Label || 'Accent color', r.floor.c2, c => (r.floor.c2 = c), PAINTS.slice(0, 0)),
      ft.sizeLabel ? this.numField(ft.sizeLabel, (r.floor.size || ft.size || 1) * 12, v => (r.floor.size = Math.max(1, v) / 12), { min: 1, max: 48, step: 0.5, unit: 'in' }) : null,
      ['wood', 'tile', 'checker', 'herringbone', 'marble'].includes(r.floor.type) ? this.segField('Direction', r.floor.dir || 0, [[0, '↔'], [90, '↕']], v => (r.floor.dir = v)) : null,
      h('button', { class: 'btn ghost small', onclick: () => { this.checkpoint(); st.rooms.forEach(x => (x.floor = { ...r.floor })); this.changed({ commit: true }); this.toast('Floor copied to every room.'); } }, 'Use this floor in every room'),
    );

    const accentRows = r.pts.map((_, i) => {
      const e = edgeInfo(r.pts, i);
      const has = r.accents && r.accents[i];
      const inp = h('input', { type: 'color', value: has || r.wall });
      let pd = false;
      inp.addEventListener('input', () => { if (!pd) { this.checkpoint(); pd = true; } r.accents = r.accents || {}; r.accents[i] = inp.value; this.changed({}); });
      inp.addEventListener('change', () => { pd = false; this.changed({ commit: true, panel: true }); });
      const row = h('div', { class: 'listrow' + (has ? ' accent' : '') },
        h('span', {}, `Wall ${i + 1}`, h('small', {}, ` ${fmtFt(e.L / S)}`)), inp,
        has ? h('button', { class: 'btn tiny', onclick: () => { this.checkpoint(); delete r.accents[i]; this.changed({ commit: true, panel: true }); } }, 'Reset') : h('span', { class: 'muted tiny' }, 'same'));
      row.addEventListener('mouseenter', () => { this.hoverEdge = { roomId: r.id, i }; this.editor.draw(); });
      row.addEventListener('mouseleave', () => { this.hoverEdge = null; this.editor.draw(); });
      return row;
    });
    const wallCard = this.section('Walls',
      this.colorField('Paint color', r.wall, c => (r.wall = c)),
      h('details', { class: 'accents', open: Object.keys(r.accents || {}).length > 0 }, h('summary', {}, 'Accent walls (paint one wall a different color)'), h('div', { class: 'list' }, accentRows)),
      h('button', { class: 'btn ghost small', onclick: () => { this.checkpoint(); st.rooms.forEach(x => (x.wall = r.wall)); this.changed({ commit: true }); this.toast('Wall color copied to every room.'); } }, 'Use this paint in every room'),
    );
    const trimCard = this.section('Trim & ceiling',
      this.colorField('Baseboards', r.baseboard || st.settings.trimColor, c => (r.baseboard = c), TRIMS),
      this.colorField('Ceiling', r.ceiling || st.settings.ceilingColor, c => (r.ceiling = c), PAINTS.slice(0, 8)),
    );
    return [header, floorCard, wallCard, trimCard, this.catalog(r.id)];
  }

  renderViewsSoon() { clearTimeout(this._rvT); this._rvT = setTimeout(() => this.renderViews(), 300); }

  openingPanel(o) {
    const st = this.state, set = st.settings;
    const ms = matchOpening(st.rooms, o, Math.max(1.6, set.wallThickness * 3) * st.scale);
    const names = ms.map(m => m.room.name);
    const title = { door: 'Door', window: 'Window', opening: 'Opening' }[o.type];
    const header = this.section(null,
      h('div', { class: 'crumb' }, h('button', { class: 'linkish', onclick: () => this.select(null) }, '← All rooms'), h('span', {}, title)),
      h('h2', {}, title, h('small', {}, names.length ? ` · ${names.join(' / ')}` : ' · not on a wall')),
      this.selectField('Type', o.type, [['door', 'Door'], ['window', 'Window'], ['opening', 'Opening (no door)']], v => {
        const keep = { id: o.id, x: o.x, y: o.y };
        const defs = { door: { width: 3, style: 'panel', swingOut: false, hingeRight: false, openAngle: 70 }, window: { width: 4, sill: 2.75, height: 4.5, grid: false, treatment: 'curtains', treatColor: '#e9e2d4' }, opening: { width: 4, height: 7, cased: true } }[v];
        for (const k of Object.keys(o)) delete o[k];
        Object.assign(o, keep, defs, { type: v, frameColor: null, doorColor: null });
      }),
      this.numField('Width', o.width * 12, v => (o.width = Math.max(12, v) / 12), { min: 12, max: 240, step: 1, unit: 'in' }),
    );
    const out = [header];
    if (o.type === 'door') {
      const into = o.swingOut ? names[1] || 'Outside' : names[0] || 'Room';
      out.push(this.section('Door',
        this.segField('Style', o.style, [['panel', 'Panel'], ['flat', 'Flat'], ['glass', 'Glass'], ['none', 'No door']], v => (o.style = v)),
        this.segField('Opens into', o.swingOut ? 1 : 0, [[0, names[0] || 'This room'], [1, names[1] || 'Outside']], v => (o.swingOut = v === 1)),
        this.segField('Hinge side', o.hingeRight ? 1 : 0, [[0, 'Left'], [1, 'Right']], v => (o.hingeRight = v === 1)),
        this.rangeField('How open', o.openAngle ?? 70, v => (o.openAngle = v), { min: 0, max: 110, step: 5, fmt: v => `${v}°` }),
        this.colorField('Door color', o.doorColor || set.doorColor, c => (o.doorColor = c), TRIMS.concat(PAINTS.slice(4, 12))),
        this.colorField('Frame color', o.frameColor || set.doorFrameColor, c => (o.frameColor = c), TRIMS),
        h('p', { class: 'muted' }, `Swings into: ${into}`),
      ));
    } else if (o.type === 'window') {
      out.push(this.section('Window',
        this.numField('Sill height', o.sill * 12, v => (o.sill = v / 12), { min: 0, max: 96, step: 1, unit: 'in' }),
        this.numField('Window height', o.height * 12, v => (o.height = Math.max(6, v) / 12), { min: 6, max: 120, step: 1, unit: 'in' }),
        this.toggleField('Grid panes', o.grid, v => (o.grid = v)),
        this.colorField('Frame color', o.frameColor || set.windowFrameColor, c => (o.frameColor = c), TRIMS),
        this.segField('Treatment', o.treatment || 'none', [['none', 'None'], ['curtains', 'Curtains'], ['blinds', 'Shade']], v => (o.treatment = v)),
        o.treatment && o.treatment !== 'none' ? this.colorField('Curtain / shade color', o.treatColor || '#e9e2d4', c => (o.treatColor = c), PAINTS) : null,
      ));
    } else {
      out.push(this.section('Opening',
        this.numField('Height', (o.height || 7) * 12, v => (o.height = Math.max(48, v) / 12), { min: 48, max: 120, step: 1, unit: 'in' }),
        this.toggleField('Trimmed (cased) opening', o.cased !== false, v => (o.cased = v)),
        o.cased !== false ? this.colorField('Trim color', o.frameColor || set.doorFrameColor, c => (o.frameColor = c), TRIMS) : null,
      ));
    }
    out.push(h('div', { class: 'btnrow pad' }, h('button', { class: 'btn danger', onclick: () => this.deleteSelected() }, `Delete ${title.toLowerCase()}`)));
    return out;
  }

  furniturePanel(f) {
    const c = CATALOG[f.kind] || CATALOG.chair;
    const header = this.section(null,
      h('div', { class: 'crumb' }, h('button', { class: 'linkish', onclick: () => this.select(null) }, '← All rooms'), h('span', {}, 'Furniture')),
      h('h2', {}, c.label),
      this.numField('Width', (f.w ?? c.w) * 12, v => (f.w = Math.max(2, v) / 12), { min: 2, max: 400, step: 1, unit: 'in' }),
      this.numField('Depth', (f.d ?? c.d) * 12, v => (f.d = Math.max(2, v) / 12), { min: 2, max: 400, step: 1, unit: 'in' }),
      f.kind !== 'rug' ? this.numField('Height', (f.h ?? c.h) * 12, v => (f.h = Math.max(1, v) / 12), { min: 1, max: 120, step: 1, unit: 'in' }) : null,
      this.rangeField('Rotation', f.rot || 0, v => (f.rot = v), { min: 0, max: 345, step: 15, fmt: v => `${v}°` }),
      h('div', { class: 'btnrow' },
        h('button', { class: 'btn', onclick: () => { this.checkpoint(); f.rot = ((f.rot || 0) + 90) % 360; this.changed({ commit: true, panel: true }); } }, 'Rotate 90°'),
        h('button', { class: 'btn', onclick: () => this.duplicate() }, 'Duplicate'),
        h('button', { class: 'btn danger', onclick: () => this.deleteSelected() }, 'Delete')),
    );
    const colors = this.section('Colors',
      this.colorField(c.l1 || 'Main', f.c1 ?? c.c1, v => (f.c1 = v), PAINTS),
      this.colorField(c.l2 || 'Accent', f.c2 ?? c.c2, v => (f.c2 = v), TRIMS),
    );
    return [header, colors, h('p', { class: 'muted pad' }, 'Tip: drag the round handle in the plan to rotate, R rotates 90°, arrow keys nudge, Ctrl/Cmd + D duplicates.')];
  }

  // ---------- global events
  bindGlobal() {
    $('#fileImg').addEventListener('change', e => { const f = e.target.files[0]; if (f) this.importImage(f); e.target.value = ''; });
    $('#fileJson').addEventListener('change', e => { const f = e.target.files[0]; if (f) this.importJSON(f); e.target.value = ''; });
    $('#btnImport').onclick = () => $('#fileImg').click();
    $('#btnSample').onclick = () => this.loadSample();
    $('#btnUndo').onclick = () => this.undo();
    $('#btnRedo').onclick = () => this.redo();
    $('#btnExport').onclick = () => this.exportJSON();
    $('#btnOpen').onclick = () => $('#fileJson').click();
    $('#btnShot').onclick = () => this.snapshotImage();
    document.querySelectorAll('#layoutSeg button').forEach(b => (b.onclick = () => this.setLayout(b.dataset.l)));

    const pane = $('#planPane');
    pane.addEventListener('dragover', e => { e.preventDefault(); pane.classList.add('drop'); });
    pane.addEventListener('dragleave', () => pane.classList.remove('drop'));
    pane.addEventListener('drop', e => { e.preventDefault(); pane.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) this.importImage(f); });
    window.addEventListener('paste', e => {
      const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
      if (it) { e.preventDefault(); this.importImage(it.getAsFile()); }
    });

    window.addEventListener('keydown', e => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = ['input', 'textarea', 'select'].includes(tag) && e.target.type !== 'range' && e.target.type !== 'checkbox';
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); this.redo(); return; }
      if (typing) return;
      if (e.key === ' ') { this.editor.space = true; if (e.target === document.body) e.preventDefault(); return; }
      if (this.editor.key(e)) { e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicate(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { e.preventDefault(); this.deleteSelected(); return; }
      const f = this.sel && this.sel.type === 'furniture' ? this.findSel() : null;
      if (f && e.key.toLowerCase() === 'r') { this.checkpoint(); f.rot = ((f.rot || 0) + 90) % 360; this.changed({ commit: true, panel: true }); return; }
      if (f && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const stp = (e.shiftKey ? 6 : 1) / 12 * this.state.scale;
        this.checkpoint();
        if (e.key === 'ArrowLeft') f.x -= stp; if (e.key === 'ArrowRight') f.x += stp;
        if (e.key === 'ArrowUp') f.y -= stp; if (e.key === 'ArrowDown') f.y += stp;
        this.changed({ commit: true });
        return;
      }
      const shortcuts = { v: 'select', s: 'calibrate', a: 'wand', p: 'room', b: 'rect', d: 'door', w: 'window', o: 'opening' };
      if (!mod && shortcuts[e.key.toLowerCase()]) this.setMode(shortcuts[e.key.toLowerCase()]);
    });
    window.addEventListener('keyup', e => { if (e.key === ' ') this.editor.space = false; });
  }
}

function svg(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p); return s;
}
function download(url, name) { const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); }

window.app = new App();
