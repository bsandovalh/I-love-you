// Furniture catalog with per item options.
// Local space: x = width, z = depth (front faces +z), y = up, units in feet.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as MT from './materials.js';

export const BULBS = { warm: '#ffc98c', soft: '#ffdcae', neutral: '#fff0dc', cool: '#e8efff', daylight: '#f4f8ff' };
const BULB_CHOICES = [['warm', 'Warm'], ['soft', 'Soft white'], ['neutral', 'Neutral'], ['cool', 'Cool']];
const LAMP_OPTS = [
  { key: 'on', label: 'Light on', type: 'toggle', def: true },
  { key: 'brightness', label: 'Brightness', type: 'range', def: 1, min: 0.2, max: 2.5, step: 0.05, pct: true },
  { key: 'bulb', label: 'Bulb color', type: 'seg', def: 'warm', choices: BULB_CHOICES },
];
const TV_SIZES = [[0, 'No TV'], [32, '32"'], [43, '43"'], [50, '50"'], [55, '55"'], [65, '65"'], [75, '75"'], [85, '85"']];
const tvW = s => (s * 0.8716) / 12, tvH = s => (s * 0.4903) / 12;
// Size preset in inches -> feet: [label, {w, d, h}]
const IN = (label, w, d, h, extra) => [label, { w: w / 12, ...(d != null ? { d: d / 12 } : {}), ...(h != null ? { h: h / 12 } : {}), ...(extra || {}) }];
const HANDLE_OPT = { key: 'handles', label: 'Hardware', type: 'seg', def: 'knob', choices: [['knob', 'Knobs'], ['bar', 'Bar pulls'], ['none', 'Handleless']] };
const CASE_LEGS = { key: 'legs', label: 'Base', type: 'seg', def: 'short', choices: [['tall', 'Tall legs'], ['short', 'Short legs'], ['plinth', 'Solid base']] };
const SEAT_FABRICS = [['linen', 'Linen'], ['velvet', 'Velvet'], ['boucle', 'Bouclé'], ['leather', 'Leather']];

const SOFA_OPTS = [
  { key: 'style', label: 'Type', type: 'select', def: 'standard', choices: [['standard', 'Standard sofa'], ['sectional', 'L sectional'], ['chaise', 'Sofa with chaise']],
    apply(f, v) { if (v !== 'standard' && (f.d ?? 3.2) < 4.6) f.d = v === 'chaise' ? 5.4 : 7; if (v === 'standard' && (f.d ?? 3.2) > 4.6) f.d = 3.2; } },
  { key: 'corner', label: 'Corner side', type: 'seg', def: 'right', choices: [['left', 'Left'], ['right', 'Right']], when: o => o.style !== 'standard' },
  { key: 'seatDepth', label: 'Seat depth', type: 'num', unit: 'in', def: 38, min: 30, max: 50, when: o => o.style !== 'standard' },
  { key: 'arms', label: 'Arms', type: 'seg', def: 'track', choices: [['track', 'Track'], ['rolled', 'Rolled'], ['slope', 'Slope'], ['none', 'None']] },
  { key: 'back', label: 'Back', type: 'seg', def: 'pillow', choices: [['pillow', 'Pillow'], ['tight', 'Tight'], ['tufted', 'Tufted']] },
  { key: 'seats', label: 'Seat cushions', type: 'seg', def: 0, choices: [[0, 'Auto'], [1, '1'], [2, '2'], [3, '3'], [4, '4']] },
  { key: 'fabric', label: 'Upholstery', type: 'seg', def: 'linen', choices: SEAT_FABRICS },
  { key: 'legs', label: 'Legs', type: 'seg', def: 'wood', choices: [['wood', 'Wood'], ['metal', 'Metal'], ['hidden', 'Skirted']] },
  { key: 'pillows', label: 'Throw pillows', type: 'seg', def: 2, choices: [[0, 'None'], [2, '2'], [3, '3'], [4, '4']] },
  { key: 'pillowColor', label: 'Pillow color', type: 'color', def: '#d9b98f', when: o => o.pillows > 0 },
];
const SOFA_SIZES = [['Loveseat 5\'', { w: 5.2 }], ['Apartment 6\' 6"', { w: 6.5 }], ['Standard 7\' 6"', { w: 7.5 }], ['Large 8\' 6"', { w: 8.5 }], ['Extra long 10\'', { w: 10 }]];
const BED_SIZES = [['Twin', { w: 3.4, d: 6.75 }], ['Full', { w: 4.75, d: 6.75 }], ['Queen', { w: 5.25, d: 7 }], ['King', { w: 6.65, d: 7 }], ['Cal king', { w: 6.3, d: 7.3 }]];
const BED_OPTS = [
  { key: 'headboard', label: 'Headboard', type: 'seg', def: 'upholstered', choices: [['upholstered', 'Upholstered'], ['tufted', 'Tufted'], ['panel', 'Wood panel'], ['slats', 'Slats'], ['none', 'None']] },
  { key: 'pillowsN', label: 'Pillows', type: 'seg', def: 2, choices: [[1, '1'], [2, '2'], [4, '4']] },
  { key: 'throw', label: 'Throw blanket', type: 'toggle', def: true },
  { key: 'throwColor', label: 'Throw color', type: 'color', def: '#8a9a80', when: o => o.throw },
];

export const CATALOG = {
  sofa: { label: 'Sofa', group: 'Living', w: 7.5, d: 3.2, h: 2.8, c1: '#8d97a3', c2: '#5a4030', l1: 'Upholstery', l2: 'Legs', wLabel: 'Length', dLabel: 'Depth', opts: SOFA_OPTS, sizes: SOFA_SIZES },
  loveseat: { label: 'Loveseat', group: 'Living', w: 5.2, d: 3.1, h: 2.8, c1: '#b48a6c', c2: '#3b2f28', l1: 'Upholstery', l2: 'Legs', wLabel: 'Length', opts: SOFA_OPTS, sizes: SOFA_SIZES },
  armchair: { label: 'Armchair', group: 'Living', w: 3, d: 3.1, h: 2.8, c1: '#c9b79c', c2: '#3b2f28', l1: 'Upholstery', l2: 'Legs', sizes: [IN('Accent', 28, 30, 32), IN('Club', 34, 36, 32), IN('Oversized', 42, 40, 34)], opts: SOFA_OPTS.filter(o => !['style', 'corner', 'seatDepth', 'seats'].includes(o.key)).map(o => (o.key === 'pillows' ? { ...o, def: 0, choices: [[0, 'None'], [1, '1']] } : o)) },
  coffee: { label: 'Coffee table', group: 'Living', w: 4, d: 2, h: 1.5, c1: '#9b7653', c2: '#2d2a27', l1: 'Top', l2: 'Legs',
    sizes: [IN('Small 36"', 36, 20, 16), IN('Standard 48"', 48, 24, 18), IN('Large 54"', 54, 30, 17), IN('Round 36"', 36, 36, 16, { o: { shape: 'round' } }), IN('Oval 48"', 48, 28, 16, { o: { shape: 'oval' } })],
    opts: [{ key: 'shape', label: 'Shape', type: 'seg', def: 'rect', choices: [['rect', 'Rectangle'], ['round', 'Round'], ['oval', 'Oval']] }, { key: 'top', label: 'Top', type: 'seg', def: 'wood', choices: [['wood', 'Wood'], ['marble', 'Marble'], ['glass', 'Glass']] }] },
  sidetable: { label: 'Side table', group: 'Living', w: 1.6, d: 1.6, h: 2, c1: '#c7b299', c2: '#2d2a27', l1: 'Top', l2: 'Base', sizes: [IN('Small 16"', 16, 16, 22), IN('Standard 20"', 20, 20, 24), IN('Large 24"', 24, 24, 26)] },
  tvstand: { label: 'TV + stand', group: 'Living', w: 5.5, d: 1.4, h: 1.8, c1: '#5e4636', c2: '#141416', l1: 'Stand', l2: 'TV frame', sizes: [IN('48" stand', 48, 16, 22), IN('60" stand', 60, 16, 22), IN('72" stand', 72, 17, 22), IN('84" stand', 84, 18, 20)],
    opts: [{ key: 'tvSize', label: 'TV size', type: 'select', def: 55, choices: TV_SIZES, num: true }, { key: 'screen', label: 'Screen on', type: 'toggle', def: false }, { key: 'doors', label: 'Stand', type: 'seg', def: 'doors', choices: [['doors', 'Doors'], ['open', 'Open shelves']] }] },
  tv: { label: 'Wall TV', group: 'Living', w: tvW(65) + 0.05, d: 0.3, h: tvH(65), c1: '#141416', c2: '#141416', l1: 'Frame', l2: 'Frame',
    opts: [{ key: 'tvSize', label: 'TV size', type: 'select', def: 65, choices: TV_SIZES.slice(1), num: true, apply(f, v) { f.w = tvW(v) + 0.05; f.h = tvH(v); } },
      { key: 'mount', label: 'Center height', type: 'num', unit: 'in', def: 56, min: 30, max: 90 }, { key: 'screen', label: 'Screen on', type: 'toggle', def: false }], fixedH: true },
  bookshelf: { label: 'Bookshelf', group: 'Living', w: 3, d: 1, h: 6.4, c1: '#efeae1', c2: '#7a6655', l1: 'Shelf', l2: 'Books',
    sizes: [IN('Narrow', 24, 12, 72), IN('Standard', 36, 12, 72), IN('Wide', 48, 14, 72), IN('Low', 36, 12, 36), IN('Tall', 36, 12, 84)],
    opts: [{ key: 'shelves', label: 'Shelves', type: 'seg', def: 0, choices: [[0, 'Auto'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']] }, { key: 'books', label: 'Fill', type: 'seg', def: 'full', choices: [['full', 'Lots of books'], ['some', 'A few'], ['empty', 'Empty']] }] },
  rug: { label: 'Rug', group: 'Living', w: 8, d: 5, h: 0.04, c1: '#c9b9a0', c2: '#6f5e4c', l1: 'Field', l2: 'Pattern',
    opts: [{ key: 'pattern', label: 'Pattern', type: 'select', def: 'border', choices: [['solid', 'Solid'], ['border', 'Border'], ['stripes', 'Stripes'], ['trellis', 'Trellis'], ['vintage', 'Vintage'], ['shag', 'Shag']] }, { key: 'round', label: 'Round', type: 'toggle', def: false }],
    sizes: [['5x8', { w: 8, d: 5 }], ['6x9', { w: 9, d: 6 }], ['8x10', { w: 10, d: 8 }], ['9x12', { w: 12, d: 9 }], ['Runner', { w: 8, d: 2.5 }]] },
  plant: { label: 'Plant', group: 'Living', w: 1.6, d: 1.6, h: 4.5, c1: '#4f7a4a', c2: '#e2d8cb', l1: 'Leaves', l2: 'Pot', sizes: [IN('Small', 12, 12, 24), IN('Medium', 19, 19, 54), IN('Tall', 24, 24, 78)] },
  lamp: { label: 'Floor lamp', group: 'Lighting', w: 1.4, d: 1.4, h: 5.5, c1: '#f2e6cf', c2: '#2d2a27', l1: 'Shade', l2: 'Base', lamp: true, sizes: [IN('Short 58"', 16, 16, 58), IN('Standard 66"', 17, 17, 66), IN('Tall 72"', 18, 18, 72)],
    opts: [{ key: 'style', label: 'Style', type: 'seg', def: 'drum', choices: [['drum', 'Drum'], ['arc', 'Arc'], ['tripod', 'Tripod'], ['torchiere', 'Uplight']] }, ...LAMP_OPTS] },
  tablelamp: { label: 'Table lamp', group: 'Lighting', w: 1.2, d: 1.2, h: 2, c1: '#f4ead8', c2: '#c9a27a', l1: 'Shade', l2: 'Base', lamp: true, sizes: [IN('Small', 11, 11, 18), IN('Standard', 14, 14, 24), IN('Large', 17, 17, 30)],
    opts: [{ key: 'style', label: 'Style', type: 'seg', def: 'ceramic', choices: [['ceramic', 'Ceramic'], ['column', 'Column'], ['mushroom', 'Mushroom']] },
      { key: 'elev', label: 'Sits at height', type: 'num', unit: 'in', def: 24, min: 0, max: 48 }, ...LAMP_OPTS] },
  pendant: { label: 'Pendant light', group: 'Lighting', w: 1.4, d: 1.4, h: 1.2, c1: '#1f1f21', c2: '#c9a86a', l1: 'Shade', l2: 'Fittings', lamp: true, ceiling: true,
    opts: [{ key: 'style', label: 'Style', type: 'seg', def: 'dome', choices: [['dome', 'Dome'], ['globe', 'Globe'], ['drum', 'Drum'], ['cluster', 'Cluster']] },
      { key: 'drop', label: 'Hangs down', type: 'num', unit: 'in', def: 30, min: 6, max: 72 }, ...LAMP_OPTS] },
  sconce: { label: 'Wall sconce', group: 'Lighting', w: 0.8, d: 0.6, h: 1, c1: '#f2e6cf', c2: '#c9a86a', l1: 'Shade', l2: 'Fittings', lamp: true,
    opts: [{ key: 'mount', label: 'Height', type: 'num', unit: 'in', def: 66, min: 30, max: 96 }, ...LAMP_OPTS] },
  bed: { label: 'Bed', group: 'Bedroom', w: 5.25, d: 7, h: 4, c1: '#e9e4da', c2: '#7a5a43', l1: 'Bedding', l2: 'Frame', opts: BED_OPTS, sizes: BED_SIZES },
  kingbed: { label: 'King bed', group: 'Bedroom', w: 6.65, d: 7, h: 4, c1: '#dfe3e6', c2: '#3a3a3c', l1: 'Bedding', l2: 'Frame', opts: BED_OPTS, sizes: BED_SIZES, hidden: true },
  twinbed: { label: 'Twin bed', group: 'Bedroom', w: 3.4, d: 6.75, h: 3.2, c1: '#e7dccb', c2: '#c9b79c', l1: 'Bedding', l2: 'Frame', opts: BED_OPTS, sizes: BED_SIZES, hidden: true },
  nightstand: { label: 'Nightstand', group: 'Bedroom', w: 1.8, d: 1.4, h: 2, c1: '#8a6a50', c2: '#c9a86a', l1: 'Wood', l2: 'Hardware',
    sizes: [IN('Narrow 16"', 16, 15, 24), IN('Standard 22"', 22, 16, 26), IN('Wide 28"', 28, 18, 26), IN('Tall 20"', 20, 16, 30)],
    opts: [{ key: 'layout', label: 'Front', type: 'seg', def: 'drawers2', choices: [['drawer1', '1 drawer + shelf'], ['drawers2', '2 drawers'], ['drawers3', '3 drawers'], ['open', 'Open shelves']] }, CASE_LEGS, HANDLE_OPT] },
  dresser: { label: 'Dresser', group: 'Bedroom', w: 5, d: 1.6, h: 2.8, c1: '#8a6a50', c2: '#c9a86a', l1: 'Wood', l2: 'Hardware',
    sizes: [IN('Tall chest', 34, 18, 50), IN('Standard 60"', 60, 19, 34), IN('Long 72"', 72, 20, 32), IN('Low 66"', 66, 18, 28)],
    opts: [{ key: 'rows', label: 'Drawer rows', type: 'seg', def: 0, choices: [[0, 'Auto'], [2, '2'], [3, '3'], [4, '4'], [5, '5']] }, CASE_LEGS, HANDLE_OPT] },
  wardrobe: { label: 'Wardrobe', group: 'Bedroom', w: 4, d: 2, h: 6.6, c1: '#ece7de', c2: '#b9a07c', l1: 'Body', l2: 'Handles', sizes: [IN('Small 36"', 36, 22, 72), IN('Medium 48"', 48, 24, 78), IN('Large 72"', 72, 24, 84)] },
  dining: { label: 'Dining table', group: 'Dining', w: 6, d: 3.3, h: 2.5, c1: '#9b7653', c2: '#2d2a27', l1: 'Top', l2: 'Legs',
    opts: [{ key: 'chairs', label: 'Chairs', type: 'seg', def: 6, choices: [[0, '0'], [2, '2'], [4, '4'], [6, '6'], [8, '8']] }, { key: 'chairStyle', label: 'Chair style', type: 'seg', def: 'wood', choices: [['wood', 'Wood'], ['upholstered', 'Upholstered']] }, { key: 'chairColor', label: 'Chair color', type: 'color', def: '#c49a6c' }],
    sizes: [['4 seat', { w: 4.5, d: 3 }], ['6 seat', { w: 6, d: 3.3 }], ['8 seat', { w: 8, d: 3.5 }]] },
  roundtable: { label: 'Round table', group: 'Dining', w: 3.6, d: 3.6, h: 2.5, c1: '#e7e1d7', c2: '#2d2a27', l1: 'Top', l2: 'Base', sizes: [IN('36"', 36, 36, 30), IN('42"', 42, 42, 30), IN('48"', 48, 48, 30), IN('60"', 60, 60, 30)],
    opts: [{ key: 'chairs', label: 'Chairs', type: 'seg', def: 4, choices: [[0, '0'], [2, '2'], [3, '3'], [4, '4'], [5, '5']] }, { key: 'chairStyle', label: 'Chair style', type: 'seg', def: 'upholstered', choices: [['wood', 'Wood'], ['upholstered', 'Upholstered']] }, { key: 'chairColor', label: 'Chair color', type: 'color', def: '#cdbfa8' }] },
  chair: { label: 'Chair', group: 'Dining', w: 1.6, d: 1.8, h: 2.9, c1: '#c49a6c', c2: '#c49a6c', l1: 'Seat', l2: 'Frame', sizes: [IN('Standard', 18, 21, 35), IN('Wide', 22, 23, 36)], opts: [{ key: 'chairStyle', label: 'Style', type: 'seg', def: 'wood', choices: [['wood', 'Wood'], ['upholstered', 'Upholstered']] }] },
  desk: { label: 'Desk', group: 'Office', w: 4.5, d: 2, h: 2.5, c1: '#d8c2a0', c2: '#2d2a27', l1: 'Top', l2: 'Legs',
    sizes: [IN('Compact 40"', 40, 20, 30), IN('Standard 48"', 48, 24, 30), IN('Large 60"', 60, 30, 30), IN('Standing', 48, 24, 42)],
    opts: [{ key: 'drawers', label: 'Drawers', type: 'seg', def: 'right', choices: [['none', 'None'], ['left', 'Left'], ['right', 'Right']] }, { key: 'legs', label: 'Legs', type: 'seg', def: 'metal', choices: [['metal', 'Metal'], ['wood', 'Wood'], ['panel', 'Panel']] }] },
  counter: { label: 'Kitchen counter', group: 'Kitchen', w: 8, d: 2.1, h: 3, c1: '#f0ede6', c2: '#cfcac2', l1: 'Cabinets', l2: 'Countertop', sizes: [IN("4'", 48), IN("6'", 72), IN("8'", 96), IN("10'", 120), IN("12'", 144)], opts: [{ key: 'sink', label: 'Sink', type: 'toggle', def: false }] },
  upper: { label: 'Upper cabinets', group: 'Kitchen', w: 6, d: 1.1, h: 2.6, c1: '#f0ede6', c2: '#b9a07c', l1: 'Cabinets', l2: 'Handles', sizes: [IN("3'", 36), IN("6'", 72), IN("8'", 96), IN("10'", 120)] },
  island: { label: 'Kitchen island', group: 'Kitchen', w: 6, d: 3, h: 3, c1: '#4f5f6f', c2: '#efeeea', l1: 'Cabinets', l2: 'Countertop', sizes: [IN("4'", 48, 30), IN("6'", 72, 36), IN("8'", 96, 42)], opts: [{ key: 'stools', label: 'Bar stools', type: 'seg', def: 3, choices: [[0, '0'], [2, '2'], [3, '3'], [4, '4']] }] },
  fridge: { label: 'Fridge', group: 'Kitchen', w: 3, d: 2.6, h: 6, c1: '#c9cbce', c2: '#8d9094', l1: 'Body', l2: 'Handles', sizes: [IN('30"', 30, 30, 66), IN('33"', 33, 31, 69), IN('36"', 36, 31, 70)] },
  stove: { label: 'Stove', group: 'Kitchen', w: 2.5, d: 2.2, h: 3, c1: '#c9cbce', c2: '#1b1b1d', l1: 'Body', l2: 'Cooktop', sizes: [IN('24"', 24, 26, 36), IN('30"', 30, 27, 36), IN('36"', 36, 28, 36)] },
  bathtub: { label: 'Bathtub', group: 'Bath', w: 5, d: 2.5, h: 1.8, c1: '#f7f7f5', c2: '#c9cbce', l1: 'Tub', l2: 'Faucet', sizes: [IN('60"', 60, 30, 20), IN('66"', 66, 32, 22), IN('72"', 72, 36, 22)] },
  toilet: { label: 'Toilet', group: 'Bath', w: 1.6, d: 2.4, h: 2.6, c1: '#f7f7f5', c2: '#c9cbce', l1: 'Porcelain', l2: 'Handle' },
  vanity: { label: 'Vanity', group: 'Bath', w: 3, d: 1.8, h: 2.8, c1: '#3f5245', c2: '#efeeea', l1: 'Cabinet', l2: 'Top', sizes: [IN('24"', 24, 20, 34), IN('30"', 30, 21, 34), IN('36"', 36, 22, 34), IN('48"', 48, 22, 34), IN('60"', 60, 22, 34)] },
  washer: { label: 'Washer/Dryer', group: 'Bath', w: 4.6, d: 2.3, h: 3.2, c1: '#f2f2f0', c2: '#3a3a3c', l1: 'Body', l2: 'Doors' },
};

// ---------- helpers
function add(g, geo, m, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  g.add(mesh); return mesh;
}
const box = (g, w, h, d, x, y, z, m) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const rbox = (g, w, h, d, r, x, y, z, m) => add(g, new RoundedBoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d), 3, Math.max(0.001, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), m, x, y, z);
const cyl = (g, rt, rb, h, x, y, z, m, seg = 24) => add(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const sph = (g, r, x, y, z, m) => add(g, new THREE.SphereGeometry(r, 20, 14), m, x, y, z);

function shade(hex, f) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + f)));
  return '#' + c.getHexString();
}

function legs4(g, w, d, h, inset, r, m) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, r, r * 0.7, h, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), m, 12);
}

function lampLight(g, f, x, y, z, base = 1) {
  const o = f.o, env = f.env || {};
  const on = o.on !== false && env.lightsOn !== false;
  if (!on) return null;
  const col = BULBS[o.bulb] || BULBS.warm;
  const L = new THREE.PointLight(col, 16 * base * (o.brightness ?? 1), 0, 2);
  L.position.set(x, y, z);
  L.userData.lamp = true;
  g.add(L);
  return L;
}
function shadeMat(f, opts = {}) {
  const on = f.o.on !== false && (f.env || {}).lightsOn !== false;
  const col = BULBS[f.o.bulb] || BULBS.warm;
  return new THREE.MeshStandardMaterial({ color: f.c1, roughness: 0.9, side: THREE.DoubleSide, emissive: on ? col : '#000000', emissiveIntensity: on ? 0.55 * (f.o.brightness ?? 1) : 0, ...opts });
}
function bulbMat(f) {
  const on = f.o.on !== false && (f.env || {}).lightsOn !== false;
  return new THREE.MeshStandardMaterial({ color: '#fff8ea', emissive: on ? BULBS[f.o.bulb] || BULBS.warm : '#000', emissiveIntensity: on ? 3 * (f.o.brightness ?? 1) : 0 });
}

// ---------- sofas
function sofaRun(g, ctx, R) {
  const sub = new THREE.Group();
  sub.position.set(R.cx, 0, R.cz); sub.rotation.y = R.rot || 0; g.add(sub);
  const { fab, fab2, legM, legH, baseH, armW, armTop, backT, H, o } = ctx;
  const len = R.len, dep = R.dep;
  const aL = R.armL ? armW : 0, aR = R.armR ? armW : 0;
  rbox(sub, len, baseH, dep, 0.1, 0, legH + baseH / 2, 0, fab);
  if (o.legs !== 'hidden') for (const x of [-len / 2 + 0.22, len / 2 - 0.22]) for (const z of [-dep / 2 + 0.22, dep / 2 - 0.22]) {
    if (o.legs === 'metal') cyl(sub, 0.035, 0.035, legH, x, legH / 2, z, legM, 10);
    else cyl(sub, 0.07, 0.045, legH, x, legH / 2, z, legM, 12);
  }
  const arm = (x, zLen, zc) => {
    const ah = armTop - legH;
    if (o.arms === 'rolled') {
      rbox(sub, armW * 0.85, ah - 0.22, zLen, 0.08, x, legH + (ah - 0.22) / 2, zc, fab);
      const c = cyl(sub, armW * 0.55, armW * 0.55, zLen, x, armTop - armW * 0.45, zc, fab, 24); c.rotation.x = Math.PI / 2;
    } else if (o.arms === 'slope') rbox(sub, armW, ah - 0.12, zLen, 0.24, x, legH + (ah - 0.12) / 2, zc, fab);
    else if (o.arms !== 'none') rbox(sub, armW, ah, zLen, 0.1, x, legH + ah / 2, zc, fab);
  };
  if (aL) arm(-len / 2 + aL / 2, dep, 0);
  if (aR) arm(len / 2 - aR / 2, dep, 0);
  const seatY = legH + baseH;
  let bT = 0;
  if (R.back) {
    bT = backT;
    const bx0 = -len / 2 + aL - (R.backExtL || 0), bx1 = len / 2 - aR + (R.backExtR || 0);
    const bh = H - seatY;
    const back = rbox(sub, bx1 - bx0, bh, backT, 0.16, (bx0 + bx1) / 2, seatY + bh / 2, -dep / 2 + backT / 2, fab);
    back.rotation.x = -0.05;
    if (o.back === 'tufted') {
      const bm = MT.plain(shade(ctx.f.c1, -0.12), 0.7);
      for (let x = bx0 + 0.45; x < bx1 - 0.3; x += 0.55) for (const y of [seatY + bh * 0.45, seatY + bh * 0.75]) sph(sub, 0.035, x + ((y > seatY + bh * 0.6) ? 0.27 : 0), y, -dep / 2 + backT + 0.01, bm);
    }
  } else if (R.sideArm && o.arms !== 'none') {
    rbox(sub, len, armTop - legH, armW, 0.1, 0, legH + (armTop - legH) / 2, -dep / 2 + armW / 2, fab);
    bT = armW;
  }
  const sx0 = -len / 2 + aL, sx1 = len / 2 - aR, sl = sx1 - sx0;
  const n = R.seats || Math.max(1, Math.round(sl / 2.7));
  const cw = sl / n;
  const pillowBack = R.back && o.back === 'pillow';
  const cushionDepth = dep - bT - (pillowBack ? 0.42 : 0.02);
  for (let i = 0; i < n; i++) {
    const x = sx0 + cw * (i + 0.5);
    rbox(sub, cw - 0.04, 0.45, dep - bT - 0.04, 0.16, x, seatY + 0.22, bT / 2, fab2);
    if (pillowBack) {
      const ph = Math.max(0.8, H - seatY - 0.55);
      const p = rbox(sub, cw - 0.06, ph, 0.5, 0.2, x, seatY + 0.45 + ph / 2, -dep / 2 + backT + 0.22, fab2);
      p.rotation.x = -0.14;
    }
  }
  void cushionDepth;
  return { sub, sx0, sx1, seatY };
}

function sofa(g, f) {
  const o = f.o, W = f.w, D = f.d, H = f.h;
  const fab = MT.fabric(f.c1, o.fabric), fab2 = MT.fabric(shade(f.c1, 0.03), o.fabric);
  const legM = o.legs === 'metal' ? MT.metal('#1f1f21', 0.35) : MT.wood(f.c2);
  const legH = o.legs === 'hidden' ? 0.03 : 0.38;
  const baseH = 0.8;
  const armW = { track: 0.5, rolled: 0.6, slope: 0.55, none: 0 }[o.arms] ?? 0.5;
  const armTop = Math.min(H - 0.2, legH + baseH + 1.05);
  const ctx = { fab, fab2, legM, legH, baseH, armW, armTop, backT: 0.6, H, o, f };
  const L = o.style === 'sectional' || o.style === 'chaise';
  const seats = o.seats || 0;
  let mainRun;
  if (!L) {
    mainRun = sofaRun(g, ctx, { cx: 0, cz: 0, len: W, dep: D, back: true, armL: true, armR: true, seats });
  } else {
    const c = o.corner === 'left' ? -1 : 1;
    const sd = Math.min(D - 1, (o.seatDepth || 38) / 12);
    const chaise = o.style === 'chaise';
    mainRun = sofaRun(g, ctx, { cx: 0, cz: -D / 2 + sd / 2, len: W, dep: sd, back: true, armL: chaise || c > 0, armR: chaise || c < 0, seats });
    const rl = D - sd;
    const cornerLocalMinus = c > 0; // which local end of the return touches the corner
    sofaRun(g, ctx, {
      cx: c * (W / 2 - sd / 2), cz: -D / 2 + sd + rl / 2, len: rl, dep: sd, rot: -c * Math.PI / 2,
      back: !chaise, sideArm: chaise,
      armL: !chaise && !cornerLocalMinus, armR: !chaise && cornerLocalMinus,
      backExtL: !chaise && cornerLocalMinus ? sd - ctx.backT : 0, backExtR: !chaise && !cornerLocalMinus ? sd - ctx.backT : 0,
      seats: chaise ? 1 : 0,
    });
    if (chaise) mainRun.chaise = true;
  }
  // throw pillows on the main run
  const np = o.pillows || 0;
  if (np) {
    const pm = MT.fabric(o.pillowColor || '#d9b98f', 'linen');
    const zBack = (L ? -D / 2 : -D / 2) + ctx.backT + (o.back === 'pillow' ? 0.62 : 0.3);
    const xs = [];
    const a = mainRun.sx0 + 0.8, b = mainRun.sx1 - 0.8;
    if (np >= 2) xs.push(a, b);
    if (np === 3) xs.push((a + b) / 2);
    if (np >= 4) xs.push(a + 0.95, b - 0.95);
    if (np === 1) xs.push((a + b) / 2);
    xs.forEach((x, i) => {
      const p = rbox(g, 1.3, 1.2, 0.36, 0.12, x, mainRun.seatY + 0.45 + 0.5, zBack, i < 2 ? pm : MT.fabric(shade(o.pillowColor || '#d9b98f', -0.12), 'velvet'));
      p.rotation.set(-0.35, 0, (x < 0 ? 1 : -1) * 0.1);
    });
  }
}

// ---------- chairs (shared by dining sets)
function chairAt(g, x, z, rot, style, color, frame) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
  const w = 1.55, d = 1.7, h = 2.95;
  const fr = MT.wood(frame || color);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(c, 0.1, 1.5, 0.1, sx * (w / 2 - 0.1), 0.75, sz * (d / 2 - 0.1), fr);
  if (style === 'upholstered') {
    const fb = MT.fabric(color, 'linen');
    rbox(c, w, 0.3, d, 0.08, 0, 1.6, 0, fb);
    const bk = rbox(c, w, h - 1.6, 0.22, 0.08, 0, 1.6 + (h - 1.6) / 2, -d / 2 + 0.11, fb); bk.rotation.x = -0.08;
  } else {
    rbox(c, w, 0.12, d, 0.04, 0, 1.55, 0, fr);
    for (const sx of [-1, 1]) box(c, 0.1, h - 1.6, 0.1, sx * (w / 2 - 0.1), 1.6 + (h - 1.6) / 2, -d / 2 + 0.1, fr);
    rbox(c, w, 0.5, 0.08, 0.03, 0, h - 0.3, -d / 2 + 0.1, fr);
    rbox(c, w - 0.2, 0.08, 0.06, 0.02, 0, h - 0.95, -d / 2 + 0.1, fr);
  }
}
function diningChairs(f) {
  // positions in table local space: [x, z, rotation]
  const n = f.o.chairs || 0, W = f.w, D = f.d, out = [];
  if (f.kind === 'roundtable') {
    const R = W / 2 + 0.55;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / 2; out.push([Math.cos(a) * R, Math.sin(a) * R, -a + Math.PI / 2 + Math.PI]); }
    return out.map(([x, z]) => [x, z, Math.atan2(x, z) + Math.PI]);
  }
  const ends = n >= 6 ? 2 : 0, side = (n - ends) / 2;
  for (const s of [-1, 1]) for (let i = 0; i < side; i++) {
    const x = -W / 2 + (W / side) * (i + 0.5);
    out.push([x, s * (D / 2 + 0.45), s > 0 ? Math.PI : 0]);
  }
  if (ends) { out.push([-W / 2 - 0.5, 0, Math.PI / 2]); out.push([W / 2 + 0.5, 0, -Math.PI / 2]); }
  return out;
}

// ---------- builders
const BUILD = {
  sofa, loveseat: sofa,
  armchair(g, f) { sofa(g, { ...f, o: { ...f.o, style: 'standard', seats: 1 } }); },
  bed(g, f) {
    const { w, d, h, o } = f;
    const frame = o.headboard === 'panel' || o.headboard === 'slats' ? MT.wood(f.c2) : MT.fabric(f.c2, 'linen');
    const sheet = MT.fabric('#f4f2ee', 'linen'), duvet = MT.fabric(f.c1, 'linen'), pil = MT.fabric(shade(f.c1, 0.05), 'linen');
    rbox(g, w, 0.95, d - 0.25, 0.06, 0, 0.55, 0.12, frame);
    box(g, w - 0.4, 0.12, d - 0.6, 0, 0.06, 0.12, MT.plain('#222', 0.9));
    const hb = o.headboard;
    if (hb === 'upholstered' || hb === 'tufted') {
      rbox(g, w + 0.25, h, 0.32, 0.12, 0, h / 2, -d / 2 + 0.16, frame);
      if (hb === 'tufted') { const bm = MT.plain(shade(f.c2, -0.12)); for (let x = -w / 2 + 0.4; x < w / 2 - 0.2; x += 0.5) for (let y = 2.3; y < h - 0.2; y += 0.5) sph(g, 0.035, x + ((Math.round(y * 2) % 2) * 0.25), y, -d / 2 + 0.33, bm); }
    } else if (hb === 'panel') {
      box(g, w + 0.25, h, 0.2, 0, h / 2, -d / 2 + 0.1, frame);
    } else if (hb === 'slats') {
      for (const x of [-w / 2 - 0.05, w / 2 + 0.05]) box(g, 0.2, h, 0.2, x, h / 2, -d / 2 + 0.1, frame);
      box(g, w + 0.3, 0.2, 0.2, 0, h - 0.1, -d / 2 + 0.1, frame);
      for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.4) box(g, 0.16, h - 1.4, 0.08, x, 1.2 + (h - 1.4) / 2, -d / 2 + 0.1, frame);
    }
    rbox(g, w - 0.15, 0.8, d - 0.5, 0.14, 0, 1.03 + 0.4, 0.12, sheet);
    const dl = d * 0.68;
    rbox(g, w + 0.06, 0.32, dl, 0.14, 0, 1.78, d / 2 - dl / 2 - 0.02, duvet);
    rbox(g, w + 0.08, 0.6, 0.1, 0.04, 0, 1.55, d / 2 - 0.02, duvet);
    if (o.throw) rbox(g, w + 0.14, 0.08, 1.3, 0.04, 0, 1.98, d / 2 - 1.0, MT.fabric(o.throwColor || '#8a9a80', 'boucle'));
    const n = Math.min(o.pillowsN || 2, w > 4 ? 4 : 1);
    const cols = w > 4 ? 2 : 1, pw = (w - 0.5) / cols - 0.1;
    for (let i = 0; i < Math.min(cols, n); i++) {
      const x = cols === 1 ? 0 : (i ? 1 : -1) * (pw / 2 + 0.06);
      const p = rbox(g, pw, 0.45, 1.25, 0.2, x, 2.05, -d / 2 + 0.95, pil); p.rotation.x = -0.25;
      if (n === 4) { const q = rbox(g, pw - 0.15, 0.4, 1.1, 0.2, x, 2.2, -d / 2 + 1.35, MT.fabric(shade(f.c1, -0.08), 'velvet')); q.rotation.x = -0.6; }
    }
  },
  kingbed(g, f) { BUILD.bed(g, f); },
  twinbed(g, f) { BUILD.bed(g, f); },
  nightstand(g, f) {
    const { w, d, h, o } = f, body = MT.wood(f.c1);
    const y0 = caseBase(g, f, body);
    const ch = h - y0;
    box(g, w, ch, d, 0, y0 + ch / 2, 0, body);
    const lay = o.layout || 'drawers2';
    if (lay === 'open') openShelves(g, w, d, y0, ch, 2, body);
    else if (lay === 'drawer1') {
      drawers(g, w - 0.1, ch * 0.4, d, 1, 1, y0 + ch * 0.6 - 0.05, f.c1, f.c2, o.handles);
      openShelves(g, w, d, y0, ch * 0.6, 1, body);
    } else drawers(g, w - 0.1, ch - 0.1, d, lay === 'drawers3' ? 3 : 2, 1, y0 + 0.05, f.c1, f.c2, o.handles);
  },
  dresser(g, f) {
    const { w, d, h, o } = f, body = MT.wood(f.c1);
    const y0 = caseBase(g, f, body);
    const ch = h - y0;
    box(g, w, ch, d, 0, y0 + ch / 2, 0, body);
    const rows = o.rows || Math.max(2, Math.min(5, Math.round(ch / 0.85)));
    const cols = w > 6.2 ? 3 : w > 3.3 ? 2 : 1;
    drawers(g, w - 0.1, ch - 0.1, d, rows, cols, y0 + 0.05, f.c1, f.c2, o.handles);
  },
  wardrobe(g, f) {
    const { w, d, h } = f, body = MT.wood(f.c1, 0.55), hand = MT.metal(f.c2, 0.3);
    box(g, w, h - 0.3, d, 0, 0.3 + (h - 0.3) / 2, 0, body);
    box(g, w - 0.1, 0.3, d - 0.1, 0, 0.15, 0, MT.plain('#222', 0.9));
    const front = MT.wood(shade(f.c1, -0.03), 0.55);
    box(g, w / 2 - 0.06, h - 0.45, 0.04, -w / 4, 0.3 + (h - 0.3) / 2, d / 2 + 0.01, front);
    box(g, w / 2 - 0.06, h - 0.45, 0.04, w / 4, 0.3 + (h - 0.3) / 2, d / 2 + 0.01, front);
    box(g, 0.05, 1.2, 0.06, -0.15, h * 0.55, d / 2 + 0.05, hand);
    box(g, 0.05, 1.2, 0.06, 0.15, h * 0.55, d / 2 + 0.05, hand);
  },
  coffee(g, f) {
    const { w, d, h, o } = f;
    const top = o.top === 'marble' ? MT.glossy('#eeedea', 0.12) : o.top === 'glass' ? new THREE.MeshPhysicalMaterial({ color: '#dfeef2', roughness: 0.05, transparent: true, opacity: 0.35 }) : MT.wood(f.c1, 0.4);
    const leg = MT.metal(f.c2, 0.4);
    if (o.shape === 'round' || o.shape === 'oval') {
      const t = cyl(g, 0.5, 0.5, 0.12, 0, h - 0.06, 0, top, 48); t.scale.set(w, 1, d);
      const b = cyl(g, 0.5, 0.5, h - 0.12, 0, (h - 0.12) / 2, 0, o.top === 'wood' ? MT.wood(f.c1) : leg, 32); b.scale.set(w * 0.55, 1, d * 0.55);
    } else {
      rbox(g, w, 0.14, d, 0.04, 0, h - 0.07, 0, top);
      box(g, w - 0.5, 0.06, d - 0.4, 0, 0.45, 0, MT.wood(f.c1));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, h - 0.14, 0.1, sx * (w / 2 - 0.15), (h - 0.14) / 2, sz * (d / 2 - 0.15), leg);
    }
  },
  sidetable(g, f) {
    const { w, h } = f, top = MT.wood(f.c1, 0.4), base = MT.metal(f.c2, 0.4);
    cyl(g, w / 2, w / 2, 0.1, 0, h - 0.05, 0, top, 40);
    cyl(g, 0.07, 0.07, h - 0.1, 0, (h - 0.1) / 2, 0, base, 12);
    cyl(g, w * 0.3, w * 0.32, 0.06, 0, 0.03, 0, base, 24);
  },
  tvstand(g, f) {
    const { w, d, h, o } = f, body = MT.wood(f.c1, 0.5), dark = MT.plain('#121214', 0.6);
    legs4(g, w, d, 0.4, 0.2, 0.05, MT.metal('#1f1f21'));
    box(g, w, h - 0.4, d, 0, 0.4 + (h - 0.4) / 2, 0, body);
    if (o.doors === 'open') {
      box(g, w - 0.15, h - 0.6, 0.02, 0, 0.4 + (h - 0.4) / 2, d / 2 - 0.08, dark);
      box(g, w - 0.15, 0.05, d - 0.2, 0, 0.4 + (h - 0.4) / 2, 0.05, body);
    } else {
      const front = MT.wood(shade(f.c1, -0.05), 0.5);
      for (let i = 0; i < 3; i++) box(g, w / 3 - 0.06, h - 0.55, 0.04, -w / 3 + (i * w) / 3, 0.4 + (h - 0.4) / 2, d / 2 + 0.01, front);
    }
    if (o.tvSize > 0) tvPanel(g, f, o.tvSize, h, -0.05, true);
  },
  tv(g, f) {
    const y = ((f.o.mount || 56) / 12) - tvH(f.o.tvSize || 65) / 2;
    tvPanel(g, f, f.o.tvSize || 65, y, 0, false);
  },
  bookshelf(g, f) {
    const { w, d, h, o } = f, body = MT.wood(f.c1, 0.6);
    box(g, 0.08, h, d, -w / 2 + 0.04, h / 2, 0, body); box(g, 0.08, h, d, w / 2 - 0.04, h / 2, 0, body);
    box(g, w, h, 0.04, 0, h / 2, -d / 2 + 0.02, body);
    const n = o.shelves || Math.max(1, Math.round((h - 0.2) / 1.25)), sp = (h - 0.2) / n;
    const fill = o.books === 'empty' ? 0 : o.books === 'some' ? 0.35 : 0.85;
    const palette = [f.c2, shade(f.c2, 0.2), shade(f.c2, -0.15), '#a8473c', '#3d5a80', '#d6b56b', '#5b7f62', '#e8e1d4'];
    let seed = 7; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bookMats = palette.map(c => MT.plain(c, 0.8));
    for (let i = 0; i <= n; i++) {
      box(g, w - 0.08, 0.07, d - 0.04, 0, 0.1 + i * sp, 0.02, body);
      if (i === n) break;
      let x = -w / 2 + 0.12;
      while (x < w / 2 - 0.4) {
        if (rr() > fill) { x += 0.25 + rr() * 0.4; continue; }
        const bw = 0.08 + rr() * 0.1, bh = sp * (0.55 + rr() * 0.3);
        box(g, bw, bh, d * 0.7, x + bw / 2, 0.14 + i * sp + bh / 2, 0, bookMats[(rr() * palette.length) | 0]);
        x += bw + 0.01;
      }
    }
  },
  rug(g, f) {
    const { w, d, o } = f;
    const map = MT.rugTexture(o.pattern || 'border', f.c1, f.c2);
    const m = new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.3 });
    const side = MT.plain(f.c2, 1);
    let mesh;
    if (o.round) { mesh = add(g, new THREE.CylinderGeometry(0.5, 0.5, 0.035, 64), [side, m, side], 0, 0.0175, 0, false); mesh.scale.set(w, 1, d); }
    else mesh = add(g, new THREE.BoxGeometry(w, 0.035, d), [side, side, m, side, side, side], 0, 0.0175, 0, false);
    mesh.receiveShadow = true;
  },
  plant(g, f) {
    const { w, h } = f, pot = MT.plain(f.c2, 0.7), leaf = MT.plain(f.c1, 0.75), leaf2 = MT.plain(shade(f.c1, 0.08), 0.75);
    cyl(g, w * 0.32, w * 0.24, 1.2, 0, 0.6, 0, pot);
    cyl(g, 0.05, 0.05, h * 0.5, 0, 1.2 + h * 0.2, 0, MT.wood('#5a4636'));
    let seed = 3; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const a = rr() * Math.PI * 2, rad = 0.15 + rr() * w * 0.3, y = 1.6 + rr() * (h - 1.9);
      const lf = sph(g, 0.3 + rr() * 0.2, Math.cos(a) * rad, y, Math.sin(a) * rad, i % 2 ? leaf : leaf2);
      lf.scale.set(1, 0.18, 0.55); lf.rotation.set(rr() - 0.5, -a, 0.5 + rr() * 0.5);
    }
  },
  lamp(g, f) {
    const { w, h, o } = f, base = MT.metal(f.c2, 0.35);
    const style = o.style || 'drum';
    if (style === 'arc') {
      cyl(g, 0.45, 0.5, 0.25, -w * 0.9, 0.125, 0, MT.glossy('#e9e6e0', 0.2));
      const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3(-w * 0.9 + Math.sin(t * Math.PI * 0.55) * w * 1.1, 0.25 + Math.sin(t * Math.PI * 0.62) * (h + 0.6), 0)); }
      const end = pts[pts.length - 1];
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 8), base, 0, 0, 0);
      const s = add(g, new THREE.SphereGeometry(0.55, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat(f), end.x, end.y - 0.45, 0);
      s.castShadow = false;
      sph(g, 0.12, end.x, end.y - 0.5, 0, bulbMat(f));
      lampLight(g, f, end.x, end.y - 0.75, 0, 1.1);
      return;
    }
    if (style === 'tripod') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, l = cyl(g, 0.03, 0.03, h - 1.1, Math.cos(a) * 0.32, (h - 1.1) / 2, Math.sin(a) * 0.32, MT.wood(f.c2), 8);
        l.rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14);
      }
    } else {
      cyl(g, w * 0.28, w * 0.3, 0.08, 0, 0.04, 0, base);
      cyl(g, 0.035, 0.035, h - 1, 0, (h - 1) / 2, 0, base, 10);
    }
    if (style === 'torchiere') {
      const s = add(g, new THREE.CylinderGeometry(w * 0.42, w * 0.12, 0.6, 32, 1, true), shadeMat(f), 0, h - 0.3, 0); s.castShadow = false;
      sph(g, 0.12, 0, h - 0.35, 0, bulbMat(f));
      lampLight(g, f, 0, h + 0.2, 0, 1.2);
      return;
    }
    const s = add(g, new THREE.CylinderGeometry(w * 0.32, w * 0.42, 1.1, 32, 1, true), shadeMat(f), 0, h - 0.55, 0);
    s.castShadow = false;
    sph(g, 0.1, 0, h - 0.65, 0, bulbMat(f));
    lampLight(g, f, 0, h - 0.6, 0, 1);
  },
  tablelamp(g, f) {
    const { w, h, o } = f, y0 = (o.elev ?? 24) / 12;
    const style = o.style || 'ceramic';
    const baseM = style === 'ceramic' ? MT.glossy(f.c2, 0.2) : style === 'column' ? MT.metal(f.c2, 0.3) : MT.glossy(f.c2, 0.25);
    if (style === 'mushroom') {
      cyl(g, 0.12, 0.3, h * 0.6, 0, y0 + h * 0.3, 0, baseM, 28);
      const s = add(g, new THREE.SphereGeometry(w * 0.45, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat(f, { color: f.c1 }), 0, y0 + h * 0.58, 0);
      s.castShadow = false;
      lampLight(g, f, 0, y0 + h * 0.5, 0, 0.6);
      return;
    }
    if (style === 'ceramic') { const b = sph(g, w * 0.3, 0, y0 + w * 0.3, 0, baseM); b.scale.y = 1.2; cyl(g, 0.03, 0.03, h * 0.35, 0, y0 + h * 0.5, 0, MT.metal('#c9a86a'), 8); }
    else { cyl(g, w * 0.22, w * 0.22, 0.05, 0, y0 + 0.025, 0, baseM); cyl(g, 0.05, 0.05, h * 0.6, 0, y0 + h * 0.3, 0, baseM, 12); }
    const s = add(g, new THREE.CylinderGeometry(w * 0.3, w * 0.45, h * 0.42, 32, 1, true), shadeMat(f), 0, y0 + h * 0.76, 0);
    s.castShadow = false;
    sph(g, 0.08, 0, y0 + h * 0.7, 0, bulbMat(f));
    lampLight(g, f, 0, y0 + h * 0.66, 0, 0.6);
  },
  pendant(g, f) {
    const { w, o } = f, ceil = (f.env && f.env.ceiling) || 9;
    const drop = (o.drop ?? 30) / 12, y = ceil - drop;
    const fit = MT.metal(f.c2, 0.3);
    cyl(g, 0.25, 0.25, 0.08, 0, ceil - 0.04, 0, fit);
    const style = o.style || 'dome';
    const one = (x, z, yy, r) => {
      cyl(g, 0.012, 0.012, ceil - yy, x, yy + (ceil - yy) / 2, z, MT.plain('#111'), 6);
      if (style === 'globe') { const gl = sph(g, r, x, yy - r * 0.8, z, new THREE.MeshPhysicalMaterial({ color: '#fff8ee', roughness: 0.3, transmission: 0, emissive: o.on !== false && f.env?.lightsOn !== false ? BULBS[o.bulb] || BULBS.warm : '#000', emissiveIntensity: o.on !== false ? 1.4 * (o.brightness ?? 1) : 0 })); gl.castShadow = false; }
      else if (style === 'drum') { const s = add(g, new THREE.CylinderGeometry(r, r, r * 0.9, 32, 1, true), shadeMat(f), x, yy - r * 0.45, z); s.castShadow = false; }
      else { const s = add(g, new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), new THREE.MeshStandardMaterial({ color: f.c1, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), x, yy - r * 0.7, z); s.castShadow = false; }
      sph(g, 0.09, x, yy - r * 0.6, z, bulbMat(f));
    };
    if (style === 'cluster') { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; one(Math.cos(a) * w * 0.3, Math.sin(a) * w * 0.3, y + i * 0.4, w * 0.18); } }
    else one(0, 0, y, w * 0.45);
    lampLight(g, f, 0, y - w * 0.5, 0, 1.3);
  },
  sconce(g, f) {
    const y = (f.o.mount ?? 66) / 12, fit = MT.metal(f.c2, 0.3);
    box(g, 0.3, 0.5, 0.05, 0, y, -f.d / 2 + 0.03, fit);
    box(g, 0.05, 0.05, 0.35, 0, y, -f.d / 2 + 0.2, fit);
    const s = add(g, new THREE.CylinderGeometry(f.w * 0.3, f.w * 0.42, 0.65, 24, 1, true), shadeMat(f), 0, y + 0.15, -f.d / 2 + 0.38); s.castShadow = false;
    lampLight(g, f, 0, y + 0.1, -f.d / 2 + 0.5, 0.6);
  },
  dining(g, f) {
    const { w, d, h, o } = f, top = MT.wood(f.c1, 0.4), leg = MT.wood(f.c2, 0.5);
    rbox(g, w, 0.15, d, 0.04, 0, h - 0.075, 0, top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.2, h - 0.15, 0.2, sx * (w / 2 - 0.35), (h - 0.15) / 2, sz * (d / 2 - 0.3), leg);
    for (const [x, z, r] of diningChairs(f)) chairAt(g, x, z, r, o.chairStyle, o.chairColor, o.chairStyle === 'upholstered' ? f.c2 : o.chairColor);
  },
  roundtable(g, f) {
    const { w, h, o } = f, top = MT.glossy(f.c1, 0.3), base = MT.wood(f.c2, 0.5);
    cyl(g, w / 2, w / 2, 0.12, 0, h - 0.06, 0, top, 48);
    cyl(g, 0.18, 0.25, h - 0.12, 0, (h - 0.12) / 2, 0, base, 16);
    cyl(g, w * 0.25, w * 0.28, 0.08, 0, 0.04, 0, base, 24);
    for (const [x, z, r] of diningChairs(f)) chairAt(g, x, z, r, o.chairStyle, o.chairColor, o.chairStyle === 'upholstered' ? '#2d2a27' : o.chairColor);
  },
  chair(g, f) { chairAt(g, 0, 0, 0, f.o.chairStyle, f.c1, f.c2); },
  desk(g, f) {
    const { w, d, h, o } = f, top = MT.wood(f.c1, 0.4);
    const leg = o.legs === 'wood' ? MT.wood(f.c2) : o.legs === 'panel' ? MT.wood(f.c1, 0.45) : MT.metal(f.c2, 0.4);
    box(g, w, 0.1, d, 0, h - 0.05, 0, top);
    if (o.legs === 'panel') for (const sx of [-1, 1]) box(g, 0.1, h - 0.1, d - 0.1, sx * (w / 2 - 0.06), (h - 0.1) / 2, 0, leg);
    else for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, h - 0.1, 0.1, sx * (w / 2 - 0.1), (h - 0.1) / 2, sz * (d / 2 - 0.1), leg);
    if (o.drawers && o.drawers !== 'none') {
      const sx = o.drawers === 'left' ? -1 : 1, dw = Math.min(1.4, w * 0.3);
      const x = sx * (w / 2 - dw / 2 - 0.12);
      box(g, dw, h - 0.6, d - 0.2, x, 0.5 + (h - 0.6) / 2, 0, top);
      const sub = new THREE.Group(); sub.position.x = x; g.add(sub);
      drawers(sub, dw - 0.06, h - 0.65, d - 0.2, 3, 1, 0.52, f.c1, '#9a9ca0', 'bar');
    }
  },
  counter(g, f) {
    const { w, d, h, o } = f, cab = MT.plain(f.c1, 0.45), top = MT.glossy(f.c2, 0.15), kick = MT.plain('#2a2a2c', 0.9);
    box(g, w, 0.35, d - 0.2, 0, 0.175, -0.1, kick);
    box(g, w, h - 0.5, d - 0.1, 0, 0.35 + (h - 0.5) / 2, -0.05, cab);
    box(g, w + 0.05, 0.15, d + 0.05, 0, h - 0.075, 0, top);
    const n = Math.max(1, Math.round(w / 1.5)), dw = w / n, seam = MT.plain(shade(f.c1, -0.12), 0.6), hd = MT.metal('#9a9ca0', 0.25);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5);
      box(g, dw - 0.05, h - 0.6, 0.02, x, 0.35 + (h - 0.5) / 2, d / 2 - 0.09, cab);
      box(g, 0.5, 0.04, 0.05, x, h - 0.45, d / 2 - 0.05, hd);
      box(g, 0.012, h - 0.5, 0.03, -w / 2 + dw * (i + 1), 0.35 + (h - 0.5) / 2, d / 2 - 0.09, seam);
    }
    if (o.sink) {
      box(g, 2, 0.02, 1.4, 0, h + 0.002, 0, MT.metal('#b9bcc0', 0.25));
      const sp = cyl(g, 0.04, 0.04, 1.1, 0, h + 0.55, -d / 2 + 0.3, MT.metal('#c9cbce', 0.2), 10); void sp;
      const arm = cyl(g, 0.03, 0.03, 0.7, 0, h + 1.08, -d / 2 + 0.62, MT.metal('#c9cbce', 0.2), 10); arm.rotation.x = Math.PI / 2;
    }
  },
  upper(g, f) {
    const { w, d, h } = f, cab = MT.plain(f.c1, 0.45), hd = MT.metal(f.c2, 0.3), seam = MT.plain(shade(f.c1, -0.12));
    const y0 = 4.6;
    box(g, w, h, d, 0, y0 + h / 2, 0, cab);
    const n = Math.max(1, Math.round(w / 1.5)), dw = w / n;
    for (let i = 0; i < n; i++) {
      box(g, 0.04, 0.5, 0.05, -w / 2 + dw * (i + 0.5) + (i % 2 ? -1 : 1) * (dw / 2 - 0.2), y0 + 0.45, d / 2 + 0.02, hd);
      if (i) box(g, 0.012, h, 0.02, -w / 2 + dw * i, y0 + h / 2, d / 2, seam);
    }
  },
  island(g, f) {
    const { w, d, h, o } = f, cab = MT.plain(f.c1, 0.45), top = MT.glossy(f.c2, 0.12);
    box(g, w - 0.2, 0.35, d - 0.6, 0, 0.175, -0.2, MT.plain('#2a2a2c'));
    box(g, w - 0.1, h - 0.5, d - 0.7, 0, 0.35 + (h - 0.5) / 2, -0.25, cab);
    box(g, w + 0.1, 0.15, d, 0, h - 0.075, 0, top);
    const n = o.stools || 0;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5), z = d / 2 + 0.6;
      cyl(g, 0.6, 0.6, 0.12, x, 2.15, z, MT.fabric('#6b5a4c', 'leather'), 24);
      for (const a of [0, 1, 2, 3]) { const l = cyl(g, 0.025, 0.025, 2.1, x + Math.cos(a * Math.PI / 2 + 0.78) * 0.38, 1.05, z + Math.sin(a * Math.PI / 2 + 0.78) * 0.38, MT.metal('#1f1f21'), 6); void l; }
    }
  },
  fridge(g, f) {
    const { w, d, h } = f, body = MT.metal(f.c1, 0.28), hd = MT.metal(f.c2, 0.15);
    rbox(g, w, h, d, 0.06, 0, h / 2, 0, body);
    box(g, 0.012, h * 0.62, 0.02, 0, h * 0.66, d / 2 + 0.005, MT.plain('#555'));
    box(g, w - 0.04, 0.012, 0.02, 0, h * 0.34, d / 2 + 0.005, MT.plain('#555'));
    box(g, 0.06, 1.6, 0.12, -0.15, h * 0.62, d / 2 + 0.08, hd); box(g, 0.06, 1.6, 0.12, 0.15, h * 0.62, d / 2 + 0.08, hd);
    box(g, 1.6, 0.06, 0.12, 0, h * 0.3, d / 2 + 0.08, hd);
  },
  stove(g, f) {
    const { w, d, h } = f, body = MT.metal(f.c1, 0.3), top = MT.glossy(f.c2, 0.1), dark = MT.glossy('#1d1d1f', 0.1);
    box(g, w, h - 0.05, d, 0, (h - 0.05) / 2, 0, body);
    box(g, w, 0.05, d, 0, h - 0.025, 0, top);
    box(g, w - 0.4, 1.2, 0.03, 0, 1.2, d / 2 + 0.01, dark);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.3, 0.3, 0.01, sx * w * 0.22, h + 0.005, sz * d * 0.22, MT.plain('#3a3a3c', 0.4));
    box(g, w, 0.5, 0.2, 0, h + 0.25, -d / 2 + 0.1, body);
  },
  bathtub(g, f) {
    const { w, d, h } = f, tub = MT.glossy(f.c1, 0.12), fau = MT.metal(f.c2, 0.15), t = 0.25;
    box(g, w, 0.3, d, 0, 0.15, 0, tub);
    box(g, t, h, d, -w / 2 + t / 2, h / 2, 0, tub); box(g, t, h, d, w / 2 - t / 2, h / 2, 0, tub);
    box(g, w, h, t, 0, h / 2, -d / 2 + t / 2, tub); box(g, w, h, t, 0, h / 2, d / 2 - t / 2, tub);
    box(g, w - 2 * t, 0.02, d - 2 * t, 0, 0.62, 0, new THREE.MeshPhysicalMaterial({ color: '#cfe3ea', roughness: 0.05, transparent: true, opacity: 0.55 }));
    cyl(g, 0.05, 0.05, 0.6, -w / 2 + 0.4, h + 0.2, 0, fau, 10);
  },
  toilet(g, f) {
    const { w, d, h } = f, p = MT.glossy(f.c1, 0.1);
    rbox(g, w, 1.25, 0.65, 0.08, 0, h - 0.63, -d / 2 + 0.33, p);
    const bowl = cyl(g, w * 0.45, w * 0.3, 1.2, 0, 0.6, 0.15, p, 28); bowl.scale.z = 1.35;
    const seat = cyl(g, w * 0.47, w * 0.47, 0.08, 0, 1.24, 0.15, p, 28); seat.scale.z = 1.35;
    box(g, 0.25, 0.05, 0.05, w / 2 - 0.25, h - 0.3, -d / 2 + 0.67, MT.metal(f.c2, 0.2));
  },
  vanity(g, f) {
    const { w, d, h } = f, cab = MT.plain(f.c1, 0.45), top = MT.glossy(f.c2, 0.12), knob = MT.metal('#c9a86a', 0.3);
    box(g, w, h - 0.15, d - 0.1, 0, (h - 0.15) / 2, -0.05, cab);
    box(g, w + 0.05, 0.12, d, 0, h - 0.06, 0, top);
    const sink = cyl(g, 0.6, 0.45, 0.35, 0, h + 0.17, 0.05, MT.glossy('#fbfbfa', 0.1), 28); sink.scale.z = 0.8;
    cyl(g, 0.04, 0.04, 0.45, 0, h + 0.22, -d / 2 + 0.25, MT.metal('#c9cbce', 0.2), 10);
    drawers(g, w - 0.1, h - 0.3, d - 0.1, 1, 2, 0.05, f.c1, knob);
    box(g, w * 0.8, 2.6, 0.06, 0, h + 2.2, -d / 2 + 0.03, new THREE.MeshStandardMaterial({ color: '#e9eef0', roughness: 0.02, metalness: 1 }));
  },
  washer(g, f) {
    const { w, d, h } = f, body = MT.glossy(f.c1, 0.25), door = MT.glossy(f.c2, 0.1);
    for (const sx of [-1, 1]) {
      rbox(g, w / 2 - 0.04, h, d, 0.05, sx * w / 4, h / 2, 0, body);
      const c = cyl(g, 0.65, 0.65, 0.06, sx * w / 4, h * 0.42, d / 2 + 0.02, door, 32); c.rotation.x = Math.PI / 2;
      box(g, w / 2 - 0.2, 0.3, 0.04, sx * w / 4, h - 0.3, d / 2 + 0.01, MT.plain('#d8d8d6'));
    }
  },
};

function drawers(g, w, h, d, rows, cols, y0, bodyHex, hw, style = 'knob', gap = 0.06) {
  const front = MT.wood(shade(bodyHex, -0.04), 0.5);
  const knob = hw && hw.isMaterial ? hw : MT.metal(hw || '#c9a86a', 0.3);
  const dw = (w - gap * (cols + 1)) / cols, dh = (h - gap * (rows + 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + gap + dw / 2 + i * (dw + gap), y = y0 + gap + dh / 2 + j * (dh + gap);
    box(g, dw, dh, 0.04, x, y, d / 2 + 0.01, front);
    if (style === 'bar') box(g, Math.min(0.6, dw * 0.45), 0.04, 0.05, x, y + dh * 0.15, d / 2 + 0.055, knob);
    else if (style !== 'none') sph(g, 0.05, x, y, d / 2 + 0.06, knob);
  }
}
// Legs / plinth under a case piece. Returns the height where the box starts.
function caseBase(g, f, body) {
  const { w, d, o } = f, legs = o.legs || 'short';
  if (legs === 'plinth') { box(g, w - 0.1, 0.25, d - 0.1, 0, 0.125, -0.03, MT.plain(shade(f.c1, -0.25), 0.8)); return 0.25; }
  const lh = legs === 'tall' ? Math.min(0.75, f.h * 0.3) : 0.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.055, 0.035, lh, sx * (w / 2 - 0.12), lh / 2, sz * (d / 2 - 0.12), body, 12);
  return lh;
}
function openShelves(g, w, d, y0, h, n, body) {
  const back = MT.wood(shade('#' + body.color.getHexString(), -0.08), 0.6);
  // carve the look of open cubbies: dark inner back + shelf boards
  box(g, w - 0.14, h - 0.12, 0.03, 0, y0 + h / 2, d / 2 + 0.005, back);
  for (let i = 1; i < n; i++) box(g, w - 0.1, 0.05, 0.08, 0, y0 + (h * i) / n, d / 2 + 0.03, body);
}

function tvPanel(g, f, size, y, z, onStand) {
  const tw = tvW(size), th = tvH(size), frame = MT.plain(f.c2 || '#141416', 0.35);
  const on = !!f.o.screen;
  const scr = new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2, emissive: on ? '#ffffff' : '#000000', emissiveMap: on ? MT.tvPicture() : null, emissiveIntensity: on ? 1.1 : 0 });
  if (onStand) { box(g, Math.min(1.4, tw * 0.4), 0.05, 0.7, 0, y + 0.03, z, frame); box(g, 0.2, 0.35, 0.1, 0, y + 0.22, z - 0.05, frame); y += 0.4; }
  box(g, tw, th, 0.12, 0, y + th / 2, z - 0.05, frame);
  const s = add(g, new THREE.PlaneGeometry(tw - 0.06, th - 0.06), scr, 0, y + th / 2, z + 0.03, false);
  if (on) { const L = new THREE.PointLight('#b9c9ff', 3, 6, 2); L.position.set(0, y + th / 2, z + 0.8); g.add(L); }
  void s;
}

// ---------- public API
export function optionDefaults(kind) {
  const c = CATALOG[kind]; const o = {};
  for (const op of (c && c.opts) || []) o[op.key] = op.def;
  return o;
}
export function furnitureDefaults(kind) {
  const c = CATALOG[kind];
  return { w: c.w, d: c.d, h: c.h, c1: c.c1, c2: c.c2, o: optionDefaults(kind) };
}
export function resolve(f) {
  const def = CATALOG[f.kind] || CATALOG.chair;
  return { kind: f.kind, w: f.w ?? def.w, d: f.d ?? def.d, h: f.h ?? def.h, c1: f.c1 ?? def.c1, c2: f.c2 ?? def.c2, o: { ...optionDefaults(f.kind), ...(f.o || {}) } };
}

export function buildFurniture(f, env = {}) {
  const spec = resolve(f);
  spec.env = env;
  const g = new THREE.Group();
  (BUILD[f.kind] || BUILD.chair)(g, spec);
  return g;
}

// Footprint pieces (local feet, centered) for drawing the item on the 2D plan.
export function footprint(f) {
  const s = resolve(f), o = s.o, W = s.w, D = s.d;
  if ((f.kind === 'sofa' || f.kind === 'loveseat') && (o.style === 'sectional' || o.style === 'chaise')) {
    const c = o.corner === 'left' ? -1 : 1, sd = Math.min(D - 1, (o.seatDepth || 38) / 12);
    return [{ x: 0, z: -D / 2 + sd / 2, w: W, d: sd }, { x: c * (W / 2 - sd / 2), z: -D / 2 + sd + (D - sd) / 2, w: sd, d: D - sd }];
  }
  if (f.kind === 'dining' || f.kind === 'roundtable') {
    const out = [{ x: 0, z: 0, w: W, d: D, round: f.kind === 'roundtable', main: true }];
    for (const [x, z] of diningChairs(s)) out.push({ x, z, w: 1.4, d: 1.4, chair: true });
    return out;
  }
  if (f.kind === 'island' && o.stools) {
    const out = [{ x: 0, z: 0, w: W, d: D, main: true }];
    for (let i = 0; i < o.stools; i++) out.push({ x: -W / 2 + (W / o.stools) * (i + 0.5), z: D / 2 + 0.6, w: 1.2, d: 1.2, round: true, chair: true });
    return out;
  }
  const round = ['plant', 'lamp', 'sidetable', 'roundtable', 'tablelamp', 'pendant'].includes(f.kind) || (f.kind === 'rug' && o.round) || (f.kind === 'coffee' && o.shape !== 'rect');
  return [{ x: 0, z: 0, w: W, d: D, round, main: true }];
}
