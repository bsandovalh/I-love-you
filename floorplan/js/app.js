import { Scene3D } from './scene3d.js';
import { PlanEditor } from './editor2d.js';
import { newState, sampleState, newRoom, FLOOR_TYPES, PAINTS, TRIMS, uid, defaultSettings } from './state.js';
import { CATALOG, furnitureDefaults, resolve } from './furniture.js';
import { autoTrace } from './autotrace.js';
import { fmtFt, fmtArea, isMetric, setUnits, units, parseLength, centroid, edgeInfo, area, matchOpening, bbox } from './geom.js';
import { store } from './store.js';
import { TEMPLATES } from './templates.js';
import { THEMES, applyTheme } from './themes.js';
import { buildReport } from './report.js';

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
  ['measure', 'Measure', 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4'],
];
const MODE_KEYS = { select: 'V', calibrate: 'S', wand: 'A', room: 'P', rect: 'B', door: 'D', window: 'W', opening: 'O', measure: 'M' };

const HINTS = {
  select: 'Click a room, door, window or furniture to edit it. Drag to move things. Double click a room to see it in 3D. Scroll or pinch to zoom; drag empty space to pan.',
  calibrate: 'Drag along a wall whose real length you know (a room labeled 12\' x 14\' works great), then type that length.',
  wand: 'Click inside a room on your screenshot and it will be traced automatically. Keep clicking rooms, press Esc when done.',
  room: 'Click each corner of the room. Click the first point or press Enter to finish. Backspace removes the last point. Hold Shift to turn off straight line snapping.',
  rect: 'Drag from one corner of the room to the opposite corner.',
  door: 'Click on a wall to add a door. Then drag it along the wall to position it.',
  window: 'Click on an outside wall to add a window.',
  opening: 'Click on a wall to add a doorless opening (archway or pass through).',
  measure: 'Drag to measure any distance. Lines snap straight; hold Shift for any angle. Esc clears the tape.',
};

function legacySaved() {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* ignore */ }
  return null;
}
function normalize(st) {
  st.settings = { ...defaultSettings(), ...(st.settings || {}) };
  st.rooms = st.rooms || []; st.openings = st.openings || []; st.furniture = st.furniture || [];
  delete st.designName;
  return st;
}
function readTabs() { try { return JSON.parse(localStorage.getItem(KEY + ':tabs')); } catch (e) { return null; } }
function fmtTime(v) {
  const hh = Math.floor(v), mm = Math.round((v - hh) * 60);
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 || hh === 24 ? 'AM' : 'PM'}`;
}
function newMeta(name) { const t = Date.now(); return { id: uid(), name, created: t, updated: t, thumb: null, rooms: 0, sqft: 0, items: 0 }; }
function statsOf(st) {
  const sqft = st.rooms.reduce((a, r) => a + (r.pts.length > 2 ? area(r.pts) : 0), 0) / (st.scale * st.scale);
  return { rooms: st.rooms.length, sqft: Math.round(sqft), items: st.furniture.length };
}
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 50) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} days ago`;
  return new Date(t).toLocaleDateString();
}
// Small preview image of a design's plan for the library.
function makeThumb(st, img) {
  const W = 320, H = 210, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f3efe8'; g.fillRect(0, 0, W, H);
  const pts = st.rooms.flatMap(r => r.pts);
  let b = pts.length ? bbox(pts) : { x0: 0, y0: 0, x1: st.imgW, y1: st.imgH };
  const pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.08;
  b = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
  const k = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0));
  g.setTransform(k, 0, 0, k, (W - (b.x1 - b.x0) * k) / 2 - b.x0 * k, (H - (b.y1 - b.y0) * k) / 2 - b.y0 * k);
  if (img && st.image) { g.globalAlpha = st.rooms.length ? 0.35 : 1; try { g.drawImage(img, 0, 0, st.imgW, st.imgH); } catch (e) { /* ignore */ } g.globalAlpha = 1; }
  for (const r of st.rooms) {
    if (r.pts.length < 3) continue;
    g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
    g.fillStyle = r.floor.c1; g.fill();
    g.strokeStyle = r.wall; g.lineWidth = 6 / k; g.stroke();
    g.strokeStyle = '#2f2b28'; g.lineWidth = 1.6 / k; g.stroke();
  }
  for (const f of st.furniture) {
    const c2 = CATALOG[f.kind]; if (!c2) continue;
    g.save(); g.translate(f.x, f.y); g.rotate(((f.rot || 0) * Math.PI) / 180);
    const w = (f.w ?? c2.w) * st.scale, d = (f.d ?? c2.d) * st.scale;
    g.fillStyle = f.c1 ?? c2.c1; g.globalAlpha = f.kind === 'rug' ? 0.6 : 0.95; g.fillRect(-w / 2, -d / 2, w, d);
    g.restore();
  }
  return c.toDataURL('image/jpeg', 0.8);
}

class App {
  constructor(state, meta, metas, tabs) {
    this.state = state; this.meta = meta;
    this.metas = new Map(metas.map(m => [m.id, m]));
    this.tabs = tabs; this.histMap = new Map();
    this.lib = { q: '', sort: 'updated', selected: new Set() };
    this.sel = null; this.hist = []; this.fut = [];
    this.hoverEdge = null;
    this.wand = { threshold: 150, gapFt: 1.6, ignoreThin: true };
    this.activeRoomView = null;
    this.layout = (() => { try { return localStorage.getItem(KEY + ':layout'); } catch (e) { return null; } })() || 'split';

    this.buildTools();
    this.editor = new PlanEditor($('#plan'), this);
    this.editor.setImage(this.state.image);
    try { this.scene = new Scene3D($('#view3d')); }
    catch (e) { this.scene = noScene(); $('#view3d').append(h('div', { class: 'no3d' }, h('b', {}, '3D is not available on this device'), h('p', {}, 'Your browser or graphics driver blocked WebGL. You can still draw and style your plan; open it on another device to see it in 3D.'))); }
    this.scene.build(this.state);
    this.renderViews();
    this.setLayout(this.layout);
    this.setMode('select');
    this.renderPanel();
    this.bindGlobal();
    this.bindLibrary();
    this.bindViewTools();
    this.syncViewTools();
    let q = null; try { q = localStorage.getItem(KEY + ':quality'); } catch (e) { /* ignore */ }
    if (q) this.scene.setQuality(q);
    this.renderTabs();
    this.persistTabs();
    this.bindChrome();
    this.bindWorkspace();
  }

  // ---------- state & history
  snapshot() { const { image, ...rest } = this.state; void image; return JSON.stringify(rest); }
  checkpoint() { this.hist.push(this.snapshot()); if (this.hist.length > 100) this.hist.shift(); this.fut = []; }
  restore(str) { const img = this.state.image; this.state = { ...JSON.parse(str), image: img }; }
  undo() { if (!this.hist.length) return this.toast('Nothing to undo'); this.fut.push(this.snapshot()); this.restore(this.hist.pop()); this.afterRestore(); }
  redo() { if (!this.fut.length) return this.toast('Nothing to redo'); this.hist.push(this.snapshot()); this.restore(this.fut.pop()); this.afterRestore(); }
  afterRestore() {
    if (this.sel && !this.findSel()) this.sel = null;
    this.scene.setSelection?.(this.sel);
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
    this._saveT = setTimeout(() => this.flush(), 500);
  }
  async flush() {
    clearTimeout(this._saveT); this._saveT = null;
    const m = this.meta, st = this.state;
    m.updated = Date.now();
    Object.assign(m, statsOf(st));
    m.thumb = makeThumb(st, this.editor.img);
    this.metas.set(m.id, m);
    try { await store.save(m, st); }
    catch (e) { if (!this._warned) { this._warned = true; this.toast('This browser would not save the design. Use Export to keep a copy.'); } }
    this.renderTabs();
    if (!$('#library').hidden) this.renderLibrary();
  }

  // ---------- designs (saved layouts) and tabs
  persistTabs() { try { localStorage.setItem(KEY + ':tabs', JSON.stringify({ open: this.tabs, active: this.meta.id })); } catch (e) { /* ignore */ } }

  mountDesign(st, meta) {
    this.histMap.set(this.meta.id, { hist: this.hist, fut: this.fut });
    this.state = normalize(st); this.meta = meta;
    const hs = this.histMap.get(meta.id) || { hist: [], fut: [] };
    this.hist = hs.hist; this.fut = hs.fut;
    if (!this.tabs.includes(meta.id)) this.tabs.push(meta.id);
    this.sel = null;
    this.editor.setImage(this.state.image || null);
    this.editor.fit();
    this.scene.currentView = null; this.activeRoomView = null;
    this.setMode('select');
    this.persistTabs(); this.renderTabs();
    this.syncViewTools();
    this.changed({ panel: true });
    if (!$('#library').hidden) this.renderLibrary();
  }

  async switchTo(id) {
    if (id === this.meta.id) return;
    if (this._saveT) await this.flush();
    const st = await store.load(id);
    if (!st) { this.toast('That design could not be found.'); this.tabs = this.tabs.filter(t => t !== id); this.renderTabs(); return; }
    this.mountDesign(st, this.metas.get(id));
  }

  async createDesign(st, name, { open = true } = {}) {
    if (this._saveT) await this.flush();
    st = normalize(st);
    const m = newMeta(this.uniqueName(name));
    Object.assign(m, statsOf(st));
    m.thumb = makeThumb(st);
    this.metas.set(m.id, m);
    await store.save(m, st);
    if (open) this.mountDesign(st, m);
    else if (!$('#library').hidden) this.renderLibrary();
    return m;
  }

  uniqueName(name) {
    const names = new Set([...this.metas.values()].map(m => m.name));
    if (!names.has(name)) return name;
    let i = 2; while (names.has(`${name} ${i}`)) i++;
    return `${name} ${i}`;
  }

  async designState(id) {
    if (id === this.meta.id) { if (this._saveT) await this.flush(); return JSON.parse(JSON.stringify(this.state)); }
    return store.load(id);
  }

  async duplicateDesign(id, { open = true } = {}) {
    const st = await this.designState(id);
    if (!st) return;
    const base = (this.metas.get(id)?.name || 'Design').replace(/ \(copy( \d+)?\)$/, '');
    const m = await this.createDesign(st, `${base} (copy)`, { open });
    if (open) this.toast(`Made a copy called "${m.name}". Try a different look here; the original is untouched.`);
    return m;
  }

  async renameDesign(id, name) {
    const m = this.metas.get(id); if (!m || !name.trim()) return;
    m.name = name.trim();
    await store.saveMeta(m);
    this.renderTabs();
    if (!$('#library').hidden) this.renderLibrary();
  }

  async deleteDesigns(ids) {
    const names = ids.map(id => this.metas.get(id)?.name).filter(Boolean);
    if (!names.length) return;
    const msg = names.length === 1 ? `Delete "${names[0]}"? This cannot be undone.` : `Delete these ${names.length} designs? This cannot be undone.\n\n${names.join('\n')}`;
    if (!confirm(msg)) return;
    const wasActive = ids.includes(this.meta.id);
    if (wasActive) { clearTimeout(this._saveT); this._saveT = null; }
    for (const id of ids) { await store.remove(id); this.metas.delete(id); this.histMap.delete(id); this.lib.selected.delete(id); }
    this.tabs = this.tabs.filter(t => !ids.includes(t));
    if (wasActive) {
      const next = this.tabs[0] || [...this.metas.values()].sort((a, b) => b.updated - a.updated)[0]?.id;
      if (next) { const st = await store.load(next); this.mountDesign(st || sampleState(), this.metas.get(next)); }
      else { const s = newState(); s.calibrated = true; await this.createDesign(s, 'Untitled design'); }
    }
    this.persistTabs(); this.renderTabs();
    if (!$('#library').hidden) this.renderLibrary();
    this.toast(names.length === 1 ? 'Design deleted.' : `${names.length} designs deleted.`);
  }

  async openMany(ids) {
    for (const id of ids) if (!this.tabs.includes(id)) this.tabs.push(id);
    this.persistTabs(); this.renderTabs();
    if (ids.length) await this.switchTo(ids[0]);
    this.closeLibrary();
  }

  closeTab(id) {
    if (this.tabs.length === 1) { this.openLibrary(); this.toast('This is your only open design. Open another one here first.'); return; }
    const i = this.tabs.indexOf(id);
    this.tabs = this.tabs.filter(t => t !== id);
    this.persistTabs(); this.renderTabs();
    if (id === this.meta.id) this.switchTo(this.tabs[Math.max(0, i - 1)]);
  }

  renderTabs() {
    const bar = $('#tabs'); if (!bar) return;
    const tog = $('#panelToggle');
    bar.innerHTML = '';
    if (tog) bar.append(tog);
    const list = h('div', { class: 'tablist' });
    for (const id of this.tabs) {
      const m = this.metas.get(id); if (!m) continue;
      const on = id === this.meta.id;
      const tab = h('div', { class: 'tab' + (on ? ' on' : ''), title: on ? 'Double click to rename' : m.name },
        h('button', { class: 'tabname', onclick: () => this.switchTo(id), ondblclick: () => { const n = prompt('Rename design', m.name); if (n) this.renameDesign(id, n); } }, m.name),
        h('button', { class: 'tabx', title: 'Close tab (the design stays saved)', onclick: e => { e.stopPropagation(); this.closeTab(id); } }, '×'));
      list.append(tab);
    }
    list.append(h('button', { class: 'tabadd', title: 'Start a new design', onclick: () => this.openWelcome() }, '+'));
    bar.append(list, h('button', { class: 'hbtn libbtn', onclick: () => this.openLibrary() }, `My designs (${this.metas.size})`));
    requestAnimationFrame(() => { const on = bar.querySelector('.tab.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  }

  openLibrary() { this.lib.selected.clear(); $('#library').hidden = false; this.renderLibrary(); setTimeout(() => $('#libSearch').focus(), 30); }
  closeLibrary() { $('#library').hidden = true; }

  bindLibrary() {
    $('#libClose').onclick = () => this.closeLibrary();
    $('#library').addEventListener('click', e => { if (e.target.id === 'library') this.closeLibrary(); });
    $('#libSearch').addEventListener('input', e => { this.lib.q = e.target.value; this.renderLibrary(); });
    $('#libSort').addEventListener('change', e => { this.lib.sort = e.target.value; this.renderLibrary(); });
    $('#libNewBlank').onclick = () => { this.closeLibrary(); this.newBlank(); };
    $('#libNewImage').onclick = () => { this.closeLibrary(); this._forceNew = true; $('#fileImg').click(); };
    $('#libSample').onclick = () => { this.closeLibrary(); this.loadSample(); };
    $('#libOpenFile').onclick = () => { this.closeLibrary(); $('#fileJson').click(); };
  }

  renderLibrary() {
    const L = this.lib;
    let list = [...this.metas.values()];
    const q = L.q.trim().toLowerCase();
    if (q) list = list.filter(m => m.name.toLowerCase().includes(q));
    const sorters = {
      updated: (a, b) => b.updated - a.updated, created: (a, b) => b.created - a.created,
      oldest: (a, b) => a.created - b.created, name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      size: (a, b) => (b.sqft || 0) - (a.sqft || 0), rooms: (a, b) => (b.rooms || 0) - (a.rooms || 0),
    };
    list.sort(sorters[L.sort] || sorters.updated);
    for (const id of [...L.selected]) if (!this.metas.has(id)) L.selected.delete(id);
    $('#libCount').textContent = q ? `${list.length} of ${this.metas.size} designs` : `${this.metas.size} design${this.metas.size === 1 ? '' : 's'}`;

    const bulk = $('#libBulk'); bulk.innerHTML = '';
    const ids = [...L.selected];
    const allOn = list.length > 0 && list.every(m => L.selected.has(m.id));
    const all = h('input', { type: 'checkbox', checked: allOn, onchange: () => { list.forEach(m => (allOn ? L.selected.delete(m.id) : L.selected.add(m.id))); this.renderLibrary(); } });
    bulk.append(h('label', { class: 'toggle' }, all, h('span', {}, ids.length ? `${ids.length} selected` : 'Select all')));
    if (ids.length) {
      bulk.append(
        h('button', { class: 'btn primary', onclick: () => this.openMany(ids) }, ids.length > 1 ? `Open ${ids.length} in tabs` : 'Open'),
        h('button', { class: 'btn', onclick: async () => { for (const id of ids) await this.duplicateDesign(id, { open: false }); L.selected.clear(); this.renderLibrary(); this.toast(`Copied ${ids.length} design${ids.length > 1 ? 's' : ''}.`); } }, 'Duplicate'),
        h('button', { class: 'btn', onclick: async () => { for (const id of ids) await this.exportJSON(id); } }, 'Export'),
        h('button', { class: 'btn danger', onclick: () => this.deleteDesigns(ids) }, 'Delete'),
        h('button', { class: 'btn ghost', onclick: () => { L.selected.clear(); this.renderLibrary(); } }, 'Clear'));
    }

    const grid = $('#libGrid'); grid.innerHTML = '';
    if (!list.length) grid.append(h('p', { class: 'muted' }, q ? 'No designs match that search.' : 'No designs yet.'));
    for (const m of list) {
      const cur = m.id === this.meta.id, open = this.tabs.includes(m.id), sel = L.selected.has(m.id);
      const cb = h('input', { type: 'checkbox', checked: sel, title: 'Select', onchange: () => { sel ? L.selected.delete(m.id) : L.selected.add(m.id); this.renderLibrary(); } });
      grid.append(h('div', { class: 'dcard' + (sel ? ' sel' : '') + (cur ? ' cur' : '') },
        h('label', { class: 'pick' }, cb),
        h('button', { class: 'thumb', title: 'Open', onclick: () => this.openMany([m.id]) }, m.thumb ? h('img', { src: m.thumb, alt: '' }) : h('span', { class: 'muted' }, 'No preview')),
        h('div', { class: 'dinfo' },
          h('div', { class: 'dname' }, h('b', {}, m.name), cur ? h('span', { class: 'badge cur' }, 'Editing') : open ? h('span', { class: 'badge' }, 'Open') : null),
          h('small', {}, `${m.rooms || 0} rooms · ${fmtArea(m.sqft || 0)} · ${m.items || 0} items`),
          h('small', {}, `Edited ${ago(m.updated)} · Created ${new Date(m.created).toLocaleDateString()}`)),
        h('div', { class: 'dact' },
          h('button', { class: 'btn tiny primary', onclick: () => this.openMany([m.id]) }, 'Open'),
          h('button', { class: 'btn tiny', onclick: () => this.duplicateDesign(m.id, { open: false }).then(() => this.toast('Copy saved to My designs.')) }, 'Duplicate'),
          h('button', { class: 'btn tiny', onclick: () => { const n = prompt('Rename design', m.name); if (n) this.renameDesign(m.id, n); } }, 'Rename'),
          h('button', { class: 'btn tiny danger', onclick: () => this.deleteDesigns([m.id]) }, 'Delete'))));
    }
  }

  select(sel) {
    this.sel = sel;
    this.hoverEdge = null;
    this.renderPanel();
    this.editor.draw();
    this.scene.setSelection?.(sel);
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
    const v = prompt(isMetric() ? 'How long is that line in real life?\nExamples: 3.5 m  or  350 cm' : 'How long is that line in real life?\nExamples: 12\'  or  12\' 6"  or  12.5 (feet). Metric works too: 3.5 m', '');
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
    this.toast(`Traced "${r.name}" (${fmtArea(area(r.pts) / this.state.scale ** 2)}). Click another room, or Esc to finish.`);
  }

  viewRoom(id, idx = 0) {
    const go = () => {
      const list = this.scene.views.rooms[id];
      if (!list || !list.length) return;
      this.activeRoomView = { roomId: id, label: list[Math.min(idx, list.length - 1)].label };
      this.scene.setView(list[Math.min(idx, list.length - 1)]);
      this.renderViews();
      if (this.layout === 'plan') this.setLayout('split');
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
    const s = newState();
    s.settings = { ...this.state.settings };
    s.image = data; s.imgW = w; s.imgH = hh; s.scale = w / 50; s.calibrated = false;
    let name = (file.name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (!name || /^image$/i.test(name)) name = 'New floor plan';
    const empty = !this.state.rooms.length && !this.state.image && !this.state.furniture.length;
    if (empty && !this._forceNew) {
      this.state = s; this.hist = []; this.fut = []; this.sel = null;
      if (/^Untitled design/.test(this.meta.name)) this.meta.name = this.uniqueName(name);
      this.editor.setImage(data); this.editor.fit();
      this.scene.currentView = null; this.activeRoomView = null;
      this.changed({ commit: true, panel: true });
    } else {
      await this.createDesign(s, name);
    }
    this._forceNew = false;
    this._afterImport = null;
    if (!$('#welcome').hidden) { this.closeWelcome(); this.dropUntouchedSample(); }
    this.setMode('calibrate');
    this.toast(`"${this.meta.name}" created. Step 2: drag along a wall you know the length of to set the scale.`);
  }

  async loadSample() {
    await this.createDesign(sampleState(), 'Sample apartment');
    this.toast('Sample apartment opened in a new tab.');
  }
  async newBlank() {
    const s = newState(); s.settings = { ...this.state.settings }; s.calibrated = true;
    await this.createDesign(s, 'Untitled design');
    this.setMode('rect');
  }

  async exportJSON(id = this.meta.id) {
    const st = await this.designState(id);
    if (!st) return;
    const name = this.metas.get(id)?.name || 'design';
    const blob = new Blob([JSON.stringify({ ...st, designName: name })], { type: 'application/json' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design';
    download(URL.createObjectURL(blob), `${slug}.floorplan.json`);
  }
  async importJSON(file) {
    let st;
    try { st = JSON.parse(await file.text()); if (!st.rooms) throw new Error('bad'); }
    catch (e) { this.toast('That file does not look like a floor plan export.'); return; }
    const name = st.designName || file.name.replace(/\.floorplan\.json$|\.json$/i, '') || 'Imported design';
    await this.createDesign(st, name);
    this.toast(`Opened "${this.meta.name}" and saved it to My designs.`);
  }
  snapshotImage() {
    if (!this.scene.renderImage) { this.toast('3D is not available on this computer.'); return; }
    const view = this.activeRoomView ? `${this.state.rooms.find(r => r.id === this.activeRoomView.roomId)?.name || 'Room'}, ${this.activeRoomView.label}` : 'Whole home';
    const save = (w, hh) => {
      const t = this.toast('Rendering picture...');
      void t;
      setTimeout(() => {
        const url = this.scene.renderImage(w, hh);
        download(url, `${slug(this.meta.name)}-${slug(view)}-${w}x${hh}.jpg`);
        this.closeModal(); this.toast(`Saved a ${w} × ${hh} picture of ${view}.`);
      }, 30);
    };
    const c = $('#view3d'), cw = Math.round(c.clientWidth * (window.devicePixelRatio || 1)), ch = Math.round(c.clientHeight * (window.devicePixelRatio || 1));
    const opt = (label, sub, w, hh) => h('button', { class: 'thcard', onclick: () => save(w, hh) }, h('b', {}, label), h('small', {}, sub));
    this.openModal('Save a picture', h('div', {},
      h('p', { class: 'muted' }, `Renders the current 3D view (${view}) without any buttons on it. Pick the view first with the room buttons above the 3D window.`),
      h('div', { class: 'thgrid' },
        opt('Like my screen', `${cw || 1600} × ${ch || 1000}`, cw || 1600, ch || 1000),
        opt('Full HD', '1920 × 1080, for sharing', 1920, 1080),
        opt('4K', '3840 × 2160, for printing or a big screen', 3840, 2160),
        opt('Square', '2048 × 2048, for social posts', 2048, 2048))));
  }

  // ---------- right click menus, copy and paste
  showMenu(x, y, items) {
    const m = $('#ctxMenu'); m.innerHTML = '';
    for (const it of items) {
      if (it === '-') { m.append(h('div', { class: 'msep' })); continue; }
      m.append(h('button', { class: 'mitem row' + (it.danger ? ' danger' : ''), onclick: () => { m.hidden = true; it.fn(); } }, h('span', {}, it.label), it.key ? h('kbd', {}, it.key) : null));
    }
    m.hidden = false;
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
    m.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
  }

  menuItems(hit, at) {
    const st = this.state, items = [];
    const roomOf = f => st.rooms.find(r => r.pts.length > 2 && pointInPolyLocal(f, r.pts));
    if (hit && hit.type === 'furniture') {
      const f = st.furniture.find(x => x.id === hit.id); if (!f) return items;
      this.select(hit);
      const rm = roomOf(f);
      items.push({ label: `Edit ${(CATALOG[f.kind] || {}).label || 'item'}`, fn: () => this.select(hit) },
        { label: 'Rotate 90°', key: 'R', fn: () => { this.checkpoint(); f.rot = ((f.rot || 0) + 90) % 360; this.changed({ commit: true, panel: true }); } },
        { label: 'Duplicate', key: 'Ctrl D', fn: () => this.duplicate() },
        { label: 'Copy', key: 'Ctrl C', fn: () => this.copySel() },
        rm ? { label: `See ${rm.name} in 3D`, fn: () => this.viewRoom(rm.id) } : null,
        '-', { label: 'Delete', key: 'Del', danger: true, fn: () => this.deleteSelected() });
    } else if (hit && hit.type === 'opening') {
      const o = st.openings.find(x => x.id === hit.id); if (!o) return items;
      this.select(hit);
      items.push({ label: `Edit ${o.type}`, fn: () => this.select(hit) });
      if (o.type === 'door') items.push(
        { label: 'Swing the other way', fn: () => { this.checkpoint(); o.swingOut = !o.swingOut; this.changed({ commit: true, panel: true }); } },
        { label: 'Switch hinge side', fn: () => { this.checkpoint(); o.hingeRight = !o.hingeRight; this.changed({ commit: true, panel: true }); } });
      items.push('-', { label: 'Delete', key: 'Del', danger: true, fn: () => this.deleteSelected() });
    } else if (hit && hit.type === 'room') {
      const r = st.rooms.find(x => x.id === hit.id); if (!r) return items;
      this.select({ type: 'room', id: r.id });
      items.push({ label: `Edit ${r.name}`, fn: () => this.select({ type: 'room', id: r.id }) },
        { label: 'See it in 3D', fn: () => this.viewRoom(r.id) },
        { label: 'Rename...', fn: () => { const n = prompt('Room name', r.name); if (n) { this.checkpoint(); r.name = n; this.changed({ commit: true, panel: true }); } } });
      if (this.clip && at) items.push({ label: `Paste ${this.clip.label} here`, key: 'Ctrl V', fn: () => this.paste(at) });
      items.push('-', { label: 'Delete room', danger: true, fn: () => { if (confirm(`Delete ${r.name}?`)) { this.sel = { type: 'room', id: r.id }; this.deleteSelected(); } } });
    } else {
      if (this.clip && at) items.push({ label: `Paste ${this.clip.label} here`, key: 'Ctrl V', fn: () => this.paste(at) });
      items.push({ label: 'Fit plan to window', fn: () => this.editor.fit() }, { label: 'Draw a room', key: 'P', fn: () => this.setMode('room') }, { label: 'Measure', key: 'M', fn: () => this.setMode('measure') });
    }
    return items.filter(Boolean);
  }
  planContextMenu(x, y, hit, at) { const items = this.menuItems(hit, at); if (items.length) this.showMenu(x, y, items); }

  copySel(cut = false) {
    const f = this.sel && this.sel.type === 'furniture' ? this.findSel() : null;
    if (!f) { this.toast('Select a piece of furniture to copy.'); return; }
    this.clip = { item: JSON.parse(JSON.stringify(f)), label: (CATALOG[f.kind] || {}).label || 'item', scale: this.state.scale };
    if (cut) this.deleteSelected();
    this.toast(cut ? `Cut ${this.clip.label}.` : `Copied ${this.clip.label}. Press Ctrl+V to paste, even in another design.`);
  }
  paste(at) {
    if (!this.clip) return;
    this.checkpoint();
    const n = { ...JSON.parse(JSON.stringify(this.clip.item)), id: uid() };
    const k = this.state.scale / (this.clip.scale || this.state.scale);
    if (at) { n.x = at.x; n.y = at.y; } else { n.x = n.x * k + this.state.scale; n.y = n.y * k + this.state.scale; }
    this.state.furniture.push(n);
    this.select({ type: 'furniture', id: n.id });
    this.changed({ commit: true });
  }

  // ---------- workspace: split divider, side panel, full screen 3D
  bindWorkspace() {
    const stage = $('#stage'), sp = $('#splitter');
    let frac = parseFloat((() => { try { return localStorage.getItem(KEY + ':split'); } catch (e) { return null; } })()) || 0.5;
    const apply = () => { stage.style.setProperty('--planw', `${(frac * 100).toFixed(2)}%`); };
    apply();
    sp.addEventListener('pointerdown', e => {
      sp.setPointerCapture(e.pointerId); sp.classList.add('drag');
      const move = ev => { const r = stage.getBoundingClientRect(); frac = Math.max(0.2, Math.min(0.8, (ev.clientX - r.left) / r.width)); apply(); this.editor.resize(); this.scene.resize(); };
      const up = () => { sp.classList.remove('drag'); sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); try { localStorage.setItem(KEY + ':split', frac); } catch (err) { /* ignore */ } };
      sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up);
    });
    sp.addEventListener('dblclick', () => { frac = 0.5; apply(); this.editor.resize(); this.scene.resize(); try { localStorage.setItem(KEY + ':split', frac); } catch (err) { /* ignore */ } });
    $('#panelToggle').onclick = () => this.togglePanel();
    if ((() => { try { return localStorage.getItem(KEY + ':panel') === 'hidden'; } catch (e) { return false; } })()) this.togglePanel(true);
    $('#fullBtn').onclick = () => this.toggleFull();
    document.addEventListener('fullscreenchange', () => { $('#fullBtn').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; setTimeout(() => this.scene.resize(), 50); });
    $('#zoomIn').onclick = () => this.editor.zoomBy(1.25);
    $('#zoomOut').onclick = () => this.editor.zoomBy(0.8);
    $('#zoomFit').onclick = () => this.editor.fit();
    this.editor.onZoom = z => { const el = $('#zoomVal'); if (el) el.textContent = `${Math.round((z / (this.editor.fitZ || z)) * 100)}%`; };
    // 3D clicks
    const sc = this.scene;
    sc.onPick = pick => { if (pick) this.select(pick.type === 'room' ? { type: 'room', id: pick.id } : pick); else this.select(null); };
    sc.onDblPick = pick => { if (pick.type === 'room') this.viewRoom(pick.id); };
    sc.onContext = (pick, e) => { const items = this.menuItems(pick, null); if (items.length) this.showMenu(e.clientX, e.clientY, items); };
    sc.onHover = (pick, e) => {
      const tip = $('#hoverTip');
      if (!pick || !e) { tip.hidden = true; return; }
      let label = '';
      if (pick.type === 'furniture') { const f = this.state.furniture.find(x => x.id === pick.id); if (f) { const r = resolve(f); label = `${(CATALOG[f.kind] || {}).label || ''} · ${fmtFt(r.w)} × ${fmtFt(r.d)}`; } }
      else if (pick.type === 'opening') { const o = this.state.openings.find(x => x.id === pick.id); if (o) label = `${o.type[0].toUpperCase() + o.type.slice(1)} · ${fmtFt(o.width)} wide`; }
      else { const r = this.state.rooms.find(x => x.id === pick.id); if (r) label = `${r.name}${pick.wall != null ? ' · wall' : ''}`; }
      if (!label) { tip.hidden = true; return; }
      const box = $('#viewPane').getBoundingClientRect();
      tip.textContent = label; tip.hidden = false;
      tip.style.left = `${e.clientX - box.left + 14}px`; tip.style.top = `${e.clientY - box.top + 14}px`;
    };
    document.addEventListener('pointerdown', e => { const m = $('#ctxMenu'); if (!m.hidden && !m.contains(e.target)) m.hidden = true; });
    window.addEventListener('blur', () => { $('#ctxMenu').hidden = true; });
  }
  togglePanel(force) {
    const app = document.querySelector('.app');
    const hide = force ?? !app.classList.contains('nopanel');
    app.classList.toggle('nopanel', hide);
    $('#panelToggle').title = hide ? 'Show side panel (\\)' : 'Hide side panel (\\)';
    $('#panelToggle').classList.toggle('on', !hide);
    try { localStorage.setItem(KEY + ':panel', hide ? 'hidden' : 'shown'); } catch (e) { /* ignore */ }
    requestAnimationFrame(() => { this.editor.resize(); this.scene.resize(); });
  }
  toggleFull() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (this.layout === 'plan') this.setLayout('split');
    $('#viewPane').requestFullscreen?.().catch(() => this.toast('Full screen is blocked in this window.'));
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
    const n = { ...JSON.parse(JSON.stringify(f)), id: uid(), x: f.x + this.state.scale, y: f.y + this.state.scale };
    this.state.furniture.push(n);
    this.select({ type: 'furniture', id: n.id });
    this.changed({ commit: true });
  }

  // ---------- UI building
  buildTools() {
    const bar = $('#tools');
    for (const [m, label, d] of MODES) {
      bar.append(h('button', { class: 'tool', 'data-mode': m, title: `${label} (${MODE_KEYS[m]})`, onclick: () => this.setMode(m) },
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
    let k = 1; // inches shown as centimeters in metric mode; values passed to `set` stay in inches
    if (unit === 'in' && isMetric()) { k = 2.54; unit = 'cm'; step = 1; }
    const inp = h('input', { type: 'number', value: +(+value * k).toFixed(1), min: +(min * k).toFixed(1), max: +(max * k).toFixed(1), step });
    let pending = false;
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value) / k;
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
    const wide = options.length > 3 || options.some(([, l]) => String(l).length > 9);
    return h('div', { class: 'field' + (wide ? ' stack' : ' inline') }, h('label', {}, label), h('div', { class: 'seg small' }, options.map(([v, l]) =>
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
    const nm = h('input', { type: 'text', value: this.meta.name, class: 'title-input', 'aria-label': 'Design name' });
    nm.addEventListener('change', () => this.renameDesign(this.meta.id, nm.value || this.meta.name));
    out.push(this.section('This design', nm,
      h('p', { class: 'muted' }, `Saved automatically · created ${new Date(this.meta.created).toLocaleDateString()}${store.persistent ? '' : ' · this browser is not keeping saves, use Export'}`),
      h('div', { class: 'btnrow' },
        h('button', { class: 'btn', onclick: () => this.duplicateDesign(this.meta.id) }, 'Save a copy to try another look'),
        h('button', { class: 'btn', onclick: () => this.openLibrary() }, 'My designs'))));
    out.push(this.section('Style the whole home',
      h('p', { class: 'muted' }, 'Apply a complete look in one click: floors, paint, trim, fabrics, wood tones and lighting. You can fine tune any room afterwards.'),
      h('div', { class: 'themechips' }, THEMES.map(t => h('button', { class: 'themechip', title: t.blurb, onclick: () => this.useTheme(t) }, themeStrip(t), t.name))),
      h('div', { class: 'btnrow' }, h('button', { class: 'btn', onclick: () => this.openReport() }, 'Shopping list'), h('button', { class: 'btn', onclick: () => this.openShare() }, 'Share'))));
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
      h('div', { class: 'btnrow' }, h('button', { class: 'btn ghost', onclick: () => this.loadSample() }, 'Open sample apartment'), h('button', { class: 'btn ghost', onclick: () => this.newBlank() }, 'New blank design')),
    ));

    if (st.rooms.length) {
      out.push(this.section('Rooms', h('div', { class: 'list' }, st.rooms.map(r => h('div', { class: 'listrow' },
        h('span', { class: 'dot', style: { background: r.floor.c1, borderColor: r.wall } }),
        h('button', { class: 'linkish', onclick: () => this.select({ type: 'room', id: r.id }) }, r.name, h('small', {}, ` ${fmtArea(area(r.pts) / st.scale ** 2)}`)),
        h('button', { class: 'btn tiny', onclick: () => this.viewRoom(r.id) }, '3D view'))))));
    }

    out.push(this.section('Lighting & realism',
      this.rangeField('Time of day', set.time ?? 14, v => { set.time = v; this.syncViewTools(); }, { min: 5, max: 23.5, step: 0.25, fmt: fmtTime }),
      this.toggleField('Sunlight through windows', set.sunlight !== false, v => (set.sunlight = v)),
      set.sunlight !== false ? this.rangeField('Sun comes from', set.sunAngle ?? 0, v => (set.sunAngle = v), { min: 0, max: 315, step: 45, fmt: v => ['top', 'top right', 'right', 'bottom right', 'bottom', 'bottom left', 'left', 'top left'][Math.round(v / 45) % 8] + ' of plan' }) : null,
      this.toggleField('All lights and lamps on', set.lightsOn !== false, v => { set.lightsOn = v; this.syncViewTools(); }),
      this.segField('Default bulbs', set.lighting, [['warm', 'Warm'], ['soft', 'Soft white'], ['neutral', 'Neutral'], ['cool', 'Cool']], v => (set.lighting = v)),
      this.rangeField('Exposure', set.brightness, v => (set.brightness = v), { min: 0.4, max: 2.2, step: 0.05, fmt: v => `${Math.round(v * 100)}%` }),
      h('div', { class: 'field inline' }, h('label', {}, 'Render quality'), h('div', { class: 'seg small' }, [['high', 'Realistic'], ['fast', 'Fast']].map(([v, l]) =>
        h('button', { class: this.scene.quality === v ? 'on' : '', onclick: () => { this.setQuality(v); this.renderPanel(); } }, l)))),
      h('p', { class: 'muted' }, 'Each room\'s ceiling light can be changed by clicking the room. Add lamps from the Lighting section below.'),
    ));
    out.push(this.section('Whole home',
      this.colorField('Paint every wall', st.rooms[0]?.wall || '#efe7d8', c => st.rooms.forEach(r => { r.wall = c; r.accents = {}; })),
      this.colorField('Baseboards & trim', set.trimColor, c => { set.trimColor = c; st.rooms.forEach(r => (r.baseboard = null)); }, TRIMS),
      this.colorField('Doors', set.doorColor, c => { set.doorColor = c; st.openings.forEach(o => (o.doorColor = null)); }, TRIMS),
      this.colorField('Door frames', set.doorFrameColor, c => { set.doorFrameColor = c; st.openings.forEach(o => { if (o.type !== 'window') o.frameColor = null; }); }, TRIMS),
      this.colorField('Window frames', set.windowFrameColor, c => { set.windowFrameColor = c; st.openings.forEach(o => { if (o.type === 'window') o.frameColor = null; }); }, TRIMS),
      this.colorField('Ceilings', set.ceilingColor, c => { set.ceilingColor = c; st.rooms.forEach(r => (r.ceiling = null)); }, PAINTS.slice(0, 6)),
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
    for (const [k, c] of Object.entries(CATALOG)) if (!c.hidden) (groups[c.group] ||= []).push([k, c]);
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
      h('p', { class: 'muted' }, `${fmtArea(area(r.pts) / S ** 2)} · ${b} walls`),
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
    const lt = (r.light = { type: 'flush', on: true, brightness: 1, bulb: null, finish: 'white', ...(r.light || {}) });
    const lightCard = this.section('Lighting',
      this.selectField('Ceiling fixture', lt.type, [['flush', 'Flush mount'], ['pendant', 'Pendant'], ['chandelier', 'Chandelier'], ['recessed', 'Recessed cans'], ['fan', 'Ceiling fan with light'], ['none', 'No ceiling light']], v => (lt.type = v)),
      lt.type !== 'none' ? this.toggleField('Light on', lt.on !== false, v => (lt.on = v)) : null,
      lt.type !== 'none' ? this.rangeField('Brightness', lt.brightness ?? 1, v => (lt.brightness = v), { min: 0.1, max: 2.5, step: 0.05, fmt: v => `${Math.round(v * 100)}%` }) : null,
      lt.type !== 'none' ? this.segField('Bulb color', lt.bulb || '', [['', 'House'], ['warm', 'Warm'], ['soft', 'Soft'], ['neutral', 'Neutral'], ['cool', 'Cool']], v => (lt.bulb = v || null)) : null,
      lt.type !== 'none' ? this.segField('Finish', lt.finish || 'white', [['white', 'White'], ['black', 'Black'], ['brass', 'Brass'], ['nickel', 'Nickel']], v => (lt.finish = v)) : null,
      h('div', { class: 'btnrow' },
        h('button', { class: 'btn small', onclick: () => this.addFurniture('lamp', r.id) }, '+ Floor lamp'),
        h('button', { class: 'btn small', onclick: () => this.addFurniture('tablelamp', r.id) }, '+ Table lamp'),
        h('button', { class: 'btn small', onclick: () => this.addFurniture('pendant', r.id) }, '+ Pendant'),
        h('button', { class: 'btn small', onclick: () => this.addFurniture('sconce', r.id) }, '+ Sconce')),
    );
    return [header, lightCard, floorCard, wallCard, trimCard, this.catalog(r.id)];
  }

  setQuality(q) {
    this.scene.setQuality(q);
    try { localStorage.setItem(KEY + ':quality', q); } catch (e) { /* ignore */ }
    this.changed({});
  }

  syncViewTools() {
    const set = this.state.settings;
    $('#timeRange').value = set.time ?? 14;
    $('#timeVal').textContent = fmtTime(set.time ?? 14);
    $('#lightsBtn').textContent = set.lightsOn !== false ? 'Lights: on' : 'Lights: off';
    $('#lightsBtn').classList.toggle('on', set.lightsOn !== false);
  }

  bindViewTools() {
    const r = $('#timeRange');
    let pend = false;
    r.addEventListener('input', () => { if (!pend) { this.checkpoint(); pend = true; } this.state.settings.time = parseFloat(r.value); this.syncViewTools(); this.changed({}); });
    r.addEventListener('change', () => { pend = false; this.changed({ commit: true, panel: !this.sel }); });
    $('#lightsBtn').onclick = () => { this.checkpoint(); const s2 = this.state.settings; s2.lightsOn = s2.lightsOn === false; this.syncViewTools(); this.changed({ commit: true, panel: !this.sel }); };
  }

  // ---------- chrome: header menu, modals, welcome, themes, report, share, help
  bindChrome() {
    $('#brandBtn').onclick = () => this.openWelcome();
    $('#btnStyles').onclick = () => this.openThemes();
    $('#btnReport').onclick = () => this.openReport();
    $('#btnShare').onclick = () => this.openShare();
    $('#btnHelp').onclick = () => this.openHelp();
    const menu = $('#moreMenu'), more = $('#btnMore');
    more.onclick = e => {
      e.stopPropagation(); this.renderMoreMenu(); menu.hidden = !menu.hidden;
      const r = more.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(window.innerWidth - 276, r.left)) + 'px'; menu.style.top = r.bottom + 6 + 'px';
    };
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') this.closeModal(); });
    $('#welcome').addEventListener('click', e => { if (e.target.id === 'welcome' && !this.firstRun) this.closeWelcome(); });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  renderMoreMenu() {
    const m = $('#moreMenu'); m.innerHTML = '';
    const item = (label, fn, sub) => h('button', { class: 'mitem', onclick: () => { m.hidden = true; fn(); } }, label, sub ? h('small', {}, sub) : null);
    m.append(
      item('New design', () => this.openWelcome(), 'Screenshot, template or blank'),
      item('My designs', () => this.openLibrary()),
      item('Whole-home styles', () => this.openThemes()),
      item('Shopping list', () => this.openReport(), 'Paint, flooring, furniture'),
      item('Share link', () => this.openShare()),
      h('div', { class: 'msep' }),
      item('Export design file', () => this.exportJSON(), 'Backup or move to another device'),
      item('Open design file', () => $('#fileJson').click()),
      item('Open sample apartment', () => this.loadSample()),
      h('div', { class: 'msep' }),
      h('div', { class: 'mrow' }, h('span', {}, 'Units'), h('div', { class: 'seg small' },
        [['imperial', 'ft / in'], ['metric', 'm / cm']].map(([u, l]) => h('button', { class: units() === u ? 'on' : '', onclick: e => { e.stopPropagation(); setUnits(u); this.renderMoreMenu(); this.renderPanel(); this.editor.draw(); this.renderTabs(); this.toast(u === 'metric' ? 'Showing meters and centimeters.' : 'Showing feet and inches.'); } }, l)))),
      item('Help & shortcuts', () => this.openHelp()),
    );
  }

  openModal(title, body, actions = [], wide = false) {
    const box = $('#modalBox'); box.innerHTML = '';
    box.classList.toggle('wide', wide);
    box.append(h('div', { class: 'mhead' }, h('h2', {}, title), h('button', { class: 'libclose', title: 'Close (Esc)', onclick: () => this.closeModal() }, '×')),
      h('div', { class: 'mbody' }, body), actions.length ? h('div', { class: 'mfoot' }, actions) : null);
    $('#modal').hidden = false;
  }
  closeModal() { $('#modal').hidden = true; }

  // Welcome / new design
  openWelcome(firstRun = false) {
    this.firstRun = firstRun;
    const w = $('#welcomeBody'); w.innerHTML = '';
    const pick = async fn => { await fn(); this.closeWelcome(); await this.dropUntouchedSample(); };
    const tplCards = TEMPLATES.map(t => {
      const st = t.make();
      return h('button', { class: 'tcard', onclick: () => pick(() => this.createDesign(st, t.name)) },
        h('img', { src: makeThumb(st), alt: '' }), h('b', {}, t.name), h('small', {}, `${t.blurb} · ${fmtArea(t.sqft)}`));
    });
    w.append(
      h('div', { class: 'whero' },
        h('div', { class: 'wtext' },
          h('h1', {}, 'Design your new home before you move in'),
          h('p', {}, 'Turn a floor plan screenshot into a 3D home. Try paint colors, floors and furniture, see every room in realistic light, and get a shopping list when you love it.'),
          h('div', { class: 'btnrow' },
            h('button', { class: 'btn primary big', onclick: () => { this._forceNew = true; $('#fileImg').click(); } }, 'Upload my floor plan'),
            this.firstRun ? h('button', { class: 'btn big', onclick: () => { this.closeWelcome(); this.firstRun = false; } }, 'Explore the sample home') : h('button', { class: 'btn big', onclick: () => this.closeWelcome() }, 'Back to my design')),
          h('p', { class: 'muted' }, 'A screenshot from a listing or leasing site, a photo of a paper plan, or a picture saved from a PDF all work.')),
        h('img', { class: 'wimg', src: './assets/hero.jpg', alt: 'A living room designed in Floor Plan Studio', onerror: e => e.target.remove() })),
      h('div', { class: 'wsteps' },
        [['1', 'Bring in your plan', 'Upload a screenshot, set the scale with one wall, and auto-trace the rooms.'],
          ['2', 'Make it yours', 'Floors, paint, trim, doors, lighting and furniture in true sizes.'],
          ['3', 'See it and shop it', 'Walk room by room in 3D, save pictures, share a link and print a shopping list.']]
          .map(([n, t, d]) => h('div', { class: 'wstep' }, h('span', {}, n), h('b', {}, t), h('p', {}, d)))),
      h('h2', {}, 'Or start from a layout'),
      h('div', { class: 'tgrid' },
        ...tplCards,
        h('button', { class: 'tcard blank', onclick: () => pick(() => this.newBlank()) }, h('div', { class: 'tblank' }, '+'), h('b', {}, 'Blank plan'), h('small', {}, 'Draw your own rooms')),
        h('button', { class: 'tcard', onclick: () => pick(() => this.loadSample()) }, h('img', { src: makeThumb(sampleState()), alt: '' }), h('b', {}, 'Sample apartment'), h('small', {}, 'Fully furnished example'))),
      this.metas.size > (this.firstRun ? 1 : 0) ? h('p', { class: 'wfoot' }, h('button', { class: 'linkish', onclick: () => { this.closeWelcome(); this.openLibrary(); } }, `Open one of my designs (${this.metas.size})`)) : null,
      h('p', { class: 'wfoot muted' }, 'Free, no account. Your designs stay in this browser and nothing is uploaded.'),
    );
    $('#welcome').hidden = false;
  }
  closeWelcome() { $('#welcome').hidden = true; this.firstRun = false; }
  async dropUntouchedSample() {
    const id = this._firstSampleId; this._firstSampleId = null;
    if (!id || id === this.meta.id || !this.metas.has(id)) return;
    const hs = this.histMap.get(id);
    if (hs && hs.hist.length) return; // the person edited it, keep it
    await store.remove(id); this.metas.delete(id); this.tabs = this.tabs.filter(t => t !== id);
    this.persistTabs(); this.renderTabs();
  }

  // Themes
  openThemes() {
    const grid = h('div', { class: 'thgrid' }, THEMES.map(t => h('button', { class: 'thcard', onclick: () => { this.useTheme(t); this.closeModal(); } },
      themeStrip(t, true), h('b', {}, t.name), h('small', {}, t.blurb))));
    this.openModal('Whole-home styles', h('div', {}, h('p', { class: 'muted' }, 'Pick a look and every room gets matching floors, paint, trim, doors, fabrics, wood tones and lighting. Undo brings your previous look back.'), grid), [], true);
  }
  useTheme(t) {
    this.checkpoint();
    applyTheme(this.state, t);
    this.changed({ commit: true, panel: true });
    this.toast(`${t.name} style applied. Press Undo to go back.`);
  }

  // Shopping list / report
  async openReport() {
    if (this._saveT) await this.flush();
    const { el, csv } = buildReport(this.state, this.meta.name);
    this.openModal('Shopping list', el, [
      h('button', { class: 'btn', onclick: () => download(URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), `${slug(this.meta.name)}-shopping-list.csv`) }, 'Download spreadsheet (CSV)'),
      h('button', { class: 'btn primary', onclick: () => { const pa = $('#printArea'); pa.innerHTML = ''; pa.append(el.cloneNode(true)); window.print(); } }, 'Print or save as PDF'),
    ], true);
  }

  // Share link
  async openShare() {
    let url;
    try { url = `${location.origin}${location.pathname}#design=${await encodeDesign(this.state)}&name=${encodeURIComponent(this.meta.name)}`; }
    catch (e) { this.toast('This browser could not make a share link. Use Export instead.'); return; }
    const inp = h('input', { type: 'text', readonly: true, value: url, class: 'shareinp' });
    const copy = h('button', { class: 'btn primary', onclick: async () => { try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied'; } catch (e) { inp.select(); document.execCommand('copy'); copy.textContent = 'Copied'; } } }, 'Copy link');
    const big = url.length > 60000;
    this.openModal('Share this design', h('div', {},
      h('p', {}, 'Anyone who opens this link gets their own copy of the design to look at and change. Your copy stays as it is.'),
      inp,
      this.state.image ? h('p', { class: 'muted' }, 'The floor plan screenshot is not included in the link, so links stay short. Everything you traced and styled is.') : null,
      big ? h('p', { class: 'muted' }, 'This design is large, so the link is long. If it does not open, use Export design file instead.') : null,
      navigator.share ? h('button', { class: 'btn', onclick: () => navigator.share({ title: this.meta.name, text: 'Take a look at my home design', url }).catch(() => {}) }, 'Share with an app') : null,
    ), [copy]);
    setTimeout(() => inp.select(), 30);
  }

  // Help
  openHelp() {
    const sec = (t, ...kids) => h('section', { class: 'hsec' }, h('h3', {}, t), ...kids);
    const keys = [['V', 'Select'], ['S', 'Set scale'], ['A', 'Auto-trace'], ['P', 'Draw room'], ['B', 'Rectangle room'], ['D', 'Door'], ['W', 'Window'], ['O', 'Opening'],
      ['Esc', 'Cancel or deselect'], ['Enter', 'Finish a room'], ['Delete', 'Remove selected'], ['R', 'Rotate furniture 90°'], ['Arrows', 'Nudge furniture (Shift: 6")'],
      ['Ctrl/Cmd + D', 'Duplicate'], ['Ctrl/Cmd + Z', 'Undo'], ['Shift + Ctrl/Cmd + Z', 'Redo'], ['Space + drag', 'Pan the plan'], ['M', 'Measuring tape'], ['Ctrl/Cmd + C / X / V', 'Copy, cut, paste furniture'], ['Right click', 'Quick menu (plan and 3D)'], ['Alt + drag', 'Move furniture without wall snapping'], ['F', 'Full screen 3D'], ['\\', 'Hide or show the side panel'], ['?', 'This help']];
    this.openModal('Help & shortcuts', h('div', { class: 'help' },
      sec('Getting started',
        h('ol', {}, h('li', {}, 'Upload a screenshot of your floor plan (or paste it with Ctrl/Cmd + V, or drop it on the plan).'),
          h('li', {}, 'Set the scale: drag along one wall you know and type its length, like 12\' 6" or 3.8 m.'),
          h('li', {}, 'Auto-trace: click inside each room. If a trace spills into the next room, raise Gap closing.'),
          h('li', {}, 'Add doors, windows and openings by clicking on walls, then drag them along the wall.'),
          h('li', {}, 'Click any room, door, window or furniture to change it. Use Whole-home styles for a quick start.'))),
      sec('Seeing it in 3D', h('p', {}, 'Pick a room above the 3D view to stand in its doorway or a corner, or see it from above. Drag to look around, scroll or pinch to zoom. Use the Time slider to watch daylight move through your windows, and Lights to switch lamps on and off.')),
      sec('Keyboard shortcuts', h('div', { class: 'keys' }, keys.map(([k, d]) => h('div', {}, h('kbd', {}, k), h('span', {}, d))))),
      sec('Saving and privacy', h('p', {}, 'Every design saves automatically in this browser. Nothing is uploaded and there is no account. Use Export design file to keep a backup or move a design to another device, and Share link to send a copy to someone.')),
      sec('Good to know', h('p', {}, 'Amounts in the shopping list are estimates. Always measure your space and check with your store before buying. A PDF floor plan cannot be imported directly; take a screenshot of it instead.')),
    ), [], true);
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
        const defs = { door: { width: 3, style: 'panel', swingOut: false, hingeRight: false, openAngle: 88 }, window: { width: 4, sill: 2.75, height: 4.5, grid: false, treatment: 'curtains', treatColor: '#e9e2d4' }, opening: { width: 4, height: 7, cased: true } }[v];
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
    const spec = resolve(f);
    const L = (f.kind === 'sofa' || f.kind === 'loveseat') && spec.o.style !== 'standard';
    const ftIn = v => h('span', { class: 'ftin' }, fmtFt(v));
    const dim = (label, key, min, max) => {
      const fld = this.numField(label, spec[key] * 12, v => (f[key] = Math.max(min, v) / 12), { min, max, step: 0.5, unit: 'in' });
      fld.querySelector('label').append(ftIn(spec[key]));
      return fld;
    };
    const dims = [];
    if (f.kind === 'tv') dims.push(h('p', { class: 'muted' }, `${spec.o.tvSize}" TV · ${fmtFt(spec.w)} wide × ${fmtFt(spec.h)} tall. Change the size in Options.`));
    else {
      dims.push(dim(c.wLabel || 'Width', 'w', 4, 400));
      dims.push(dim(L ? 'Chaise / return length' : c.dLabel || 'Depth', 'd', 4, 400));
      if (f.kind !== 'rug' && !c.fixedH) dims.push(dim('Height', 'h', 1, 120));
    }
    const sizes = c.sizes ? h('div', { class: 'field' }, h('label', {}, 'Common sizes'), h('div', { class: 'chips wrap' }, c.sizes.map(([lab, d]) => {
      const { o: po, ...dd } = d;
      const on = Object.entries(dd).every(([k, v]) => Math.abs((spec[k] ?? 0) - v) < 0.05) && Object.entries(po || {}).every(([k, v]) => spec.o[k] === v);
      return h('button', { class: 'chip small' + (on ? ' on' : ''), title: `${fmtFt(dd.w)}${dd.d ? ' × ' + fmtFt(dd.d) : ''}${dd.h ? ' × ' + fmtFt(dd.h) + ' tall' : ''}`,
        onclick: () => { this.checkpoint(); Object.assign(f, dd); if (po) f.o = { ...(f.o || {}), ...po }; this.changed({ commit: true, panel: true }); } }, lab);
    }))) : null;
    const sizeCard = this.section('Size',
      sizes, ...dims,
      h('p', { class: 'muted' }, f.kind === 'tv' ? '' : `${fmtFt(spec.w)} wide × ${fmtFt(spec.d)} deep${f.kind !== 'rug' ? ' × ' + fmtFt(spec.h) + ' tall' : ''}. You can also drag the square handles on the plan (hold Alt on a corner to keep proportions).`),
      f.kind !== 'tv' ? h('button', { class: 'btn ghost small', onclick: () => { this.checkpoint(); f.w = c.w; f.d = c.d; f.h = c.h; this.changed({ commit: true, panel: true }); } }, 'Reset to default size') : null,
    );
    const header = this.section(null,
      h('div', { class: 'crumb' }, h('button', { class: 'linkish', onclick: () => this.select(null) }, '← All rooms'), h('span', {}, c.group)),
      h('h2', {}, c.label, h('small', {}, ` · ${fmtFt(spec.w)} × ${fmtFt(spec.d)}`)),
      this.rangeField('Rotation', f.rot || 0, v => (f.rot = v), { min: 0, max: 345, step: 15, fmt: v => `${v}°` }),
      h('div', { class: 'btnrow' },
        h('button', { class: 'btn', onclick: () => { this.checkpoint(); f.rot = ((f.rot || 0) + 90) % 360; this.changed({ commit: true, panel: true }); } }, 'Rotate 90°'),
        h('button', { class: 'btn', onclick: () => this.duplicate() }, 'Duplicate'),
        h('button', { class: 'btn danger', onclick: () => this.deleteSelected() }, 'Delete')),
    );
    const out = [header, sizeCard];
    if (c.opts && c.opts.length) out.push(this.section(c.lamp ? 'Light' : 'Options', ...this.optionFields(f, c, spec)));
    out.push(this.section('Colors',
      this.colorField(c.l1 || 'Main', spec.c1, v => (f.c1 = v), PAINTS),
      this.colorField(c.l2 || 'Accent', spec.c2, v => (f.c2 = v), TRIMS),
    ));
    out.push(h('p', { class: 'muted pad' }, 'Tip: drag the round handle in the plan to rotate, R rotates 90°, arrow keys nudge, Ctrl/Cmd + D duplicates.'));
    return out;
  }

  optionFields(f, c, spec) {
    f.o = f.o || {};
    return c.opts.filter(op => !op.when || op.when(spec.o)).map(op => {
      const cur = spec.o[op.key];
      const set = v => { f.o[op.key] = v; if (op.apply) op.apply(f, v); };
      switch (op.type) {
        case 'seg': return this.segField(op.label, cur, op.choices, set);
        case 'select': return this.selectField(op.label, String(cur), op.choices.map(([v, l]) => [String(v), l]), v => set(op.num ? Number(v) : v));
        case 'toggle': return this.toggleField(op.label, cur, set, true);
        case 'range': return this.rangeField(op.label, cur, set, { min: op.min, max: op.max, step: op.step, fmt: op.pct ? v => `${Math.round(v * 100)}%` : v => v });
        case 'num': return this.numField(op.label, cur, set, { min: op.min, max: op.max, step: 1, unit: op.unit });
        case 'color': return this.colorField(op.label, cur, set, PAINTS);
        default: return null;
      }
    });
  }

  // ---------- global events
  bindGlobal() {
    $('#fileImg').addEventListener('change', e => { const f = e.target.files[0]; if (f) this.importImage(f); e.target.value = ''; });
    $('#fileJson').addEventListener('change', e => { const f = e.target.files[0]; if (f) this.importJSON(f); e.target.value = ''; });
    $('#btnImport').onclick = () => $('#fileImg').click();
    $('#btnUndo').onclick = () => this.undo();
    $('#btnRedo').onclick = () => this.redo();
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
      if (!$('#library').hidden) { if (e.key === 'Escape') this.closeLibrary(); return; }
      if (!$('#modal').hidden) { if (e.key === 'Escape') this.closeModal(); return; }
      if (!$('#welcome').hidden) { if (e.key === 'Escape' && !this.firstRun) this.closeWelcome(); return; }
      if (e.key === '?' && !['input', 'textarea', 'select'].includes((e.target.tagName || '').toLowerCase())) { this.openHelp(); return; }
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = ['input', 'textarea', 'select'].includes(tag) && e.target.type !== 'range' && e.target.type !== 'checkbox';
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); this.redo(); return; }
      if (typing) return;
      if (e.key === ' ') { this.editor.space = true; if (e.target === document.body) e.preventDefault(); return; }
      if (this.editor.key(e)) { e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicate(); return; }
      if (mod && e.key.toLowerCase() === 'c') { if (this.sel && this.sel.type === 'furniture') { e.preventDefault(); this.copySel(); } return; }
      if (mod && e.key.toLowerCase() === 'x') { if (this.sel && this.sel.type === 'furniture') { e.preventDefault(); this.copySel(true); } return; }
      if (mod && e.key.toLowerCase() === 'v') { if (this.clip) { e.preventDefault(); const m = this.editor.mouse; this.paste(m && this.layout !== '3d' ? m : null); } return; }
      if (!mod && e.key === '\\') { e.preventDefault(); this.togglePanel(); return; }
      if (!mod && e.key.toLowerCase() === 'f') { e.preventDefault(); this.toggleFull(); return; }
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
      const shortcuts = { v: 'select', s: 'calibrate', a: 'wand', p: 'room', b: 'rect', d: 'door', w: 'window', o: 'opening', m: 'measure' };
      if (!mod && shortcuts[e.key.toLowerCase()]) this.setMode(shortcuts[e.key.toLowerCase()]);
    });
    window.addEventListener('keyup', e => { if (e.key === ' ') this.editor.space = false; });
    const flushNow = () => { if (this._saveT) this.flush(); };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });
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
function pointInPolyLocal(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function slug(n) { return (n || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design'; }
function themeStrip(t, big) {
  const cols = [t.floor.c1, Array.isArray(t.wall) ? t.wall[0] : t.wall, t.accent || t.wall[1], t.sofa, t.rug[1], t.trim];
  return h('span', { class: 'tstrip' + (big ? ' big' : '') }, cols.map(c => h('i', { style: { background: c } })));
}
function noScene() {
  return { views: { overview: null, rooms: {} }, mode: 'orbit', quality: 'fast', currentView: null, build() {}, setView() {}, resize() {}, setQuality() {}, snapshot() { return ''; } };
}
async function encodeDesign(st) {
  const { image, ...rest } = st; void image;
  let bytes = new TextEncoder().encode(JSON.stringify(rest)), tag = 'r';
  if (window.CompressionStream) {
    const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(cs).arrayBuffer()); tag = 'z';
  }
  let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return tag + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function decodeDesign(code) {
  const tag = code[0]; let b64 = code.slice(1).replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  let bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  if (tag === 'z') { const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(ds).arrayBuffer()); }
  const st = JSON.parse(new TextDecoder().decode(bytes));
  if (!st || !Array.isArray(st.rooms)) throw new Error('bad design');
  st.image = null;
  return st;
}
function download(url, name) { const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); }

async function boot() {
  let metas = [];
  try { metas = await store.list(); } catch (e) { metas = []; }
  const firstRun = !metas.length && !legacySaved();
  let firstSampleId = null;
  if (!metas.length) {
    const legacy = legacySaved();
    const st = normalize(legacy || sampleState());
    const m = newMeta(legacy ? 'My apartment' : 'Sample apartment');
    Object.assign(m, statsOf(st)); m.thumb = makeThumb(st);
    try { await store.save(m, st); } catch (e) { /* ignore */ }
    metas = [m];
    if (!legacy) firstSampleId = m.id;
  }
  const saved = readTabs() || {};
  let tabs = (saved.open || []).filter(id => metas.some(m => m.id === id));
  if (!tabs.length) tabs = [metas.slice().sort((a, b) => b.updated - a.updated)[0].id];
  let active = tabs.includes(saved.active) ? saved.active : tabs[0];
  let st = await store.load(active).catch(() => null);
  if (!st) { st = sampleState(); }
  const app = (window.app = new App(normalize(st), metas.find(m => m.id === active), metas, tabs));
  app._firstSampleId = firstSampleId;
  // Opened from a share link: add the shared design as a new copy.
  const hm = location.hash.match(/#design=([^&]+)(?:&name=([^&]*))?/);
  if (hm) {
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const shared = await decodeDesign(hm[1]);
      await app.createDesign(shared, decodeURIComponent(hm[2] || 'Shared design').slice(0, 80));
      await app.dropUntouchedSample();
      app.toast(`Opened "${app.meta.name}". It is your own copy, so change anything you like.`);
      return;
    } catch (e) { app.toast('That share link could not be opened. It may be cut off.'); }
  }
  if (firstRun) app.openWelcome(true);
}
boot();
