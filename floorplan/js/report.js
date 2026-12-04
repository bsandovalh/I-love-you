// Shopping list / project report: paint, flooring, trim, doors, windows and furniture per room.
import { area, matchOpening, pointInPoly, fmtFt, fmtArea, isMetric } from './geom.js';
import { PAINTS, TRIMS, FLOOR_TYPES } from './state.js';
import { CATALOG, resolve } from './furniture.js';

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'style') Object.assign(el.style, v); else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}

const NAMES = new Map([...PAINTS, ...TRIMS].map(([n, c]) => [c.toLowerCase(), n]));
for (const ft of Object.values(FLOOR_TYPES)) for (const [n, c1] of ft.presets) if (!NAMES.has(c1.toLowerCase())) NAMES.set(c1.toLowerCase(), n);
// A plain-language name for any color, so a shopping list reads like a paint chip.
export function describeColor(hex) {
  const n = parseInt((hex || '#888888').slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let hue = 0;
  if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const warm = hue >= 15 && hue <= 70;
  if (sat < 0.08 || (l > 0.85 && sat < 0.36) || (l > 0.93 && sat < 0.6)) {
    if (l > 0.95) return warm ? 'Warm White' : 'Bright White';
    if (l > 0.88) return warm ? 'Soft Cream' : 'Off White';
    if (l > 0.74) return warm ? 'Light Greige' : 'Light Gray';
    if (l > 0.55) return warm ? 'Greige' : 'Mid Gray';
    if (l > 0.35) return warm ? 'Taupe' : 'Slate Gray';
    if (l > 0.16) return 'Charcoal';
    return 'Soft Black';
  }
  const tone = l > 0.78 ? 'Pale ' : l > 0.6 ? 'Light ' : l < 0.25 ? 'Deep ' : l < 0.4 ? 'Dark ' : '';
  let fam;
  if (hue < 12 || hue >= 345) fam = l > 0.7 ? 'Rose' : 'Brick Red';
  else if (hue < 32) fam = l > 0.72 ? 'Blush' : sat > 0.45 ? 'Terracotta' : 'Clay';
  else if (hue >= 40 && hue < 65 && sat > 0.55) fam = l > 0.7 ? 'Butter' : 'Mustard';
  else if (hue < 48) fam = l > 0.7 ? 'Sand' : l < 0.4 ? 'Walnut' : sat > 0.5 ? 'Caramel' : 'Oak';
  else if (hue < 65) fam = sat > 0.5 ? (l > 0.7 ? 'Butter' : 'Mustard') : l > 0.7 ? 'Linen' : 'Khaki';
  else if (hue < 95) fam = 'Olive';
  else if (hue < 165) fam = sat < 0.3 ? 'Sage' : 'Green';
  else if (hue < 200) fam = 'Teal';
  else if (hue < 245) fam = l < 0.35 ? 'Navy' : sat < 0.35 ? 'Dusty Blue' : 'Blue';
  else if (hue < 290) fam = 'Lavender';
  else fam = l > 0.6 ? 'Pink' : 'Plum';
  return (tone + fam).trim();
}
const colorName = c => NAMES.get((c || '').toLowerCase()) || describeColor(c);
const swatch = c => h('span', { class: 'rsw', style: { background: c } });

const WASTE = { wood: 0.1, herringbone: 0.15, carpet: 0.1, tile: 0.12, checker: 0.12, marble: 0.12, concrete: 0 };
const sqftOut = v => fmtArea(v);
const lenOut = ft => (isMetric() ? `${(ft * 0.3048).toFixed(1)} m` : `${Math.ceil(ft)} ft`);
function paintQty(sqft, coats = 2) {
  if (isMetric()) { const L = (sqft * 0.092903 * coats) / 10; return `${Math.max(0.5, Math.ceil(L * 2) / 2)} L`; }
  const gal = (sqft * coats) / 350;
  if (gal <= 0.25) return '1 quart';
  return `${Math.ceil(gal * 4) / 4} gal`;
}

export function buildReport(state, designName) {
  const S = state.scale, st = state.settings, H = st.wallHeight, tol = Math.max(1.6, st.wallThickness * 3) * S;
  const paint = new Map(), floors = new Map(), ceilings = new Map(), rooms = [];
  let baseboard = 0, totalArea = 0;
  const add = (map, key, val, room, extra) => { const e = map.get(key) || { sqft: 0, rooms: new Set(), ...extra }; e.sqft += val; e.rooms.add(room); map.set(key, e); };
  const opH = o => (o.type === 'door' ? st.doorHeight : o.type === 'window' ? o.height : o.height || 7);

  for (const r of state.rooms) {
    if (r.pts.length < 3) continue;
    const a = area(r.pts) / (S * S); totalArea += a;
    let perim = 0, gapW = 0;
    const edgeOpen = new Map();
    for (const o of state.openings) {
      const m = matchOpening(state.rooms, o, tol).find(x => x.room.id === r.id);
      if (!m) continue;
      edgeOpen.set(m.i, (edgeOpen.get(m.i) || 0) + (o.width || 3) * opH(o));
      if (o.type !== 'window') gapW += o.width || 3;
    }
    r.pts.forEach((p, i) => {
      const q = r.pts[(i + 1) % r.pts.length], L = Math.hypot(q.x - p.x, q.y - p.y) / S;
      perim += L;
      const c = (r.accents && r.accents[i]) || r.wall;
      add(paint, c, Math.max(0, L * H - (edgeOpen.get(i) || 0)), r.name);
    });
    add(ceilings, r.ceiling || st.ceilingColor, a, r.name);
    const fkey = `${r.floor.type}|${r.floor.c1}|${r.floor.c2}`;
    add(floors, fkey, a, r.name, { floor: r.floor });
    baseboard += Math.max(0, perim - gapW);
    rooms.push({ r, a, perim });
  }

  const doors = state.openings.filter(o => o.type === 'door');
  const windows = state.openings.filter(o => o.type === 'window');
  const curtains = windows.filter(o => o.treatment === 'curtains').length, shades = windows.filter(o => o.treatment === 'blinds').length;

  // furniture by room
  const byRoom = new Map();
  for (const f of state.furniture) {
    const room = state.rooms.find(r => r.pts.length > 2 && pointInPoly(f, r.pts));
    const key = room ? room.name : 'Not in a room';
    if (!byRoom.has(key)) byRoom.set(key, []);
    byRoom.get(key).push(f);
  }
  const describe = f => {
    const s = resolve(f), c = CATALOG[f.kind] || {}, o = s.o;
    const bits = [];
    if ((f.kind === 'sofa' || f.kind === 'loveseat') && o.style !== 'standard') bits.push(o.style === 'chaise' ? 'with chaise' : 'L sectional');
    if (o.fabric) bits.push(o.fabric === 'boucle' ? 'bouclé' : o.fabric);
    if (o.tvSize) bits.push(`${o.tvSize}" TV`);
    if (o.style && c.lamp) bits.push(o.style);
    if (o.chairs) bits.push(`${o.chairs} chairs`);
    if (o.pattern) bits.push(o.pattern);
    return { name: c.label || f.kind, detail: bits.join(', '), size: f.kind === 'tv' ? `${o.tvSize}"` : `${fmtFt(s.w)} × ${fmtFt(s.d)}${f.kind === 'rug' ? '' : ' × ' + fmtFt(s.h)}`, c1: s.c1, c2: s.c2 };
  };

  // ---- CSV
  const csv = [['Category', 'Item', 'Color', 'Where', 'Amount', 'To buy']];
  for (const [c, e] of paint) csv.push(['Wall paint', colorName(c), c.toUpperCase(), [...e.rooms].join('; '), sqftOut(e.sqft), paintQty(e.sqft)]);
  for (const [c, e] of ceilings) csv.push(['Ceiling paint', colorName(c), c, [...e.rooms].join('; '), sqftOut(e.sqft), paintQty(e.sqft)]);
  for (const e of floors.values()) { const w = WASTE[e.floor.type] ?? 0.1; csv.push(['Flooring', (FLOOR_TYPES[e.floor.type] || {}).label || e.floor.type, e.floor.c1, [...e.rooms].join('; '), sqftOut(e.sqft), sqftOut(e.sqft * (1 + w))]); }
  csv.push(['Trim', 'Baseboard', st.trimColor, 'All rooms', lenOut(baseboard), lenOut(baseboard * 1.1)]);
  for (const [room, list] of byRoom) for (const f of list) { const d = describe(f); csv.push(['Furniture', `${d.name}${d.detail ? ' (' + d.detail + ')' : ''}`, d.c1, room, d.size, '1']); }
  const csvText = csv.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');

  // ---- HTML
  const table = (head, rows) => h('table', { class: 'rtable' }, h('thead', {}, h('tr', {}, head.map(x => h('th', {}, x)))), h('tbody', {}, rows));
  const el = h('div', { class: 'report' },
    h('div', { class: 'rhead' }, h('h1', {}, designName), h('p', {}, `${rooms.length} rooms · ${sqftOut(totalArea)} · ${state.furniture.length} furniture pieces · ${new Date().toLocaleDateString()}`)),
    h('h2', {}, 'Paint'),
    h('p', { class: 'rnote' }, `Two coats, ${isMetric() ? 'about 10 m² per liter' : 'about 350 sq ft per gallon'}. Door and window openings are subtracted. Ceilings ${fmtFt(H)} high.`),
    table(['Color', 'Where', 'Wall area', 'Buy about'], [
      ...[...paint].sort((a, b) => b[1].sqft - a[1].sqft).map(([c, e]) => h('tr', {}, h('td', {}, swatch(c), h('b', {}, colorName(c)), h('small', {}, ` ${c.toUpperCase()}`)), h('td', {}, [...e.rooms].join(', ')), h('td', {}, sqftOut(e.sqft)), h('td', {}, h('b', {}, paintQty(e.sqft))))),
      ...[...ceilings].map(([c, e]) => h('tr', {}, h('td', {}, swatch(c), h('b', {}, `${colorName(c)} (ceiling)`), h('small', {}, ` ${c.toUpperCase()}`)), h('td', {}, [...e.rooms].join(', ')), h('td', {}, sqftOut(e.sqft)), h('td', {}, h('b', {}, paintQty(e.sqft))))),
    ]),
    h('h2', {}, 'Flooring'),
    h('p', { class: 'rnote' }, 'Includes extra for cuts and waste: 10% for planks and carpet, 12% for tile, 15% for herringbone.'),
    table(['Floor', 'Where', 'Floor area', 'Buy about'], [...floors.values()].map(e => {
      const w = WASTE[e.floor.type] ?? 0.1;
      return h('tr', {}, h('td', {}, swatch(e.floor.c1), h('b', {}, `${(FLOOR_TYPES[e.floor.type] || {}).label || e.floor.type}, ${colorName(e.floor.c1)}`), h('small', {}, ` ${e.floor.c1.toUpperCase()}`)), h('td', {}, [...e.rooms].join(', ')), h('td', {}, sqftOut(e.sqft)), h('td', {}, h('b', {}, sqftOut(e.sqft * (1 + w)))));
    })),
    h('h2', {}, 'Trim, doors and windows'),
    table(['Item', 'Color', 'Amount'], [
      h('tr', {}, h('td', {}, 'Baseboard'), h('td', {}, swatch(st.trimColor), colorName(st.trimColor), h('small', {}, ` ${st.trimColor.toUpperCase()}`)), h('td', {}, `${lenOut(baseboard)} (buy ${lenOut(baseboard * 1.1)})`)),
      h('tr', {}, h('td', {}, 'Doors'), h('td', {}, swatch(st.doorColor), colorName(st.doorColor), h('small', {}, ` ${st.doorColor.toUpperCase()}`)), h('td', {}, `${doors.length}`)),
      h('tr', {}, h('td', {}, 'Door frames'), h('td', {}, swatch(st.doorFrameColor), colorName(st.doorFrameColor), h('small', {}, ` ${st.doorFrameColor.toUpperCase()}`)), h('td', {}, `${doors.length + state.openings.filter(o => o.type === 'opening').length}`)),
      h('tr', {}, h('td', {}, 'Windows'), h('td', {}, swatch(st.windowFrameColor), colorName(st.windowFrameColor), h('small', {}, ` ${st.windowFrameColor.toUpperCase()}`)), h('td', {}, `${windows.length} (${curtains} with curtains, ${shades} with shades)`)),
    ]),
    h('h2', {}, 'Rooms'),
    table(['Room', 'Area', 'Walls', 'Floor', 'Ceiling light'], rooms.map(({ r, a }) => h('tr', {},
      h('td', {}, h('b', {}, r.name)), h('td', {}, sqftOut(a)), h('td', {}, swatch(r.wall), colorName(r.wall), Object.keys(r.accents || {}).length ? h('small', {}, ' + accent') : null),
      h('td', {}, swatch(r.floor.c1), (FLOOR_TYPES[r.floor.type] || {}).label || r.floor.type),
      h('td', {}, ({ flush: 'Flush mount', pendant: 'Pendant', chandelier: 'Chandelier', recessed: 'Recessed cans', fan: 'Ceiling fan', none: 'None' })[(r.light || {}).type || 'flush'])))),
    h('h2', {}, 'Furniture'),
    ...[...byRoom].map(([room, list]) => h('div', { class: 'rroom' }, h('h3', {}, room),
      table(['Item', 'Size (W × D × H)', 'Colors'], list.map(f => { const d = describe(f); return h('tr', {}, h('td', {}, h('b', {}, d.name), d.detail ? h('small', {}, ` ${d.detail}`) : null), h('td', {}, d.size), h('td', {}, swatch(d.c1), swatch(d.c2))); })))),
    h('p', { class: 'rnote' }, 'All amounts are estimates. Measure your space and check with your store before buying.'),
  );
  return { el, csv: csvText };
}
