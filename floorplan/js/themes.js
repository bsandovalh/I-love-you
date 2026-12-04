// One click whole-home styles: floors, paint, trim, doors, fabrics, wood tones and lighting.
import { matchOpening } from './geom.js';

export const THEMES = [
  {
    id: 'scandi', name: 'Scandinavian', blurb: 'Light oak, soft whites, cozy textures',
    floor: { type: 'wood', c1: '#d8c2a0', c2: '#a88c69', size: 7 / 12 }, bed: { type: 'wood', c1: '#d8c2a0', c2: '#a88c69', size: 7 / 12 },
    wet: { type: 'tile', c1: '#eeeeea', c2: '#c9c6be', size: 0.5 }, kitchen: { type: 'tile', c1: '#e6e2da', c2: '#c9c4ba', size: 1 },
    wall: '#f3f0e9', accent: '#a9b5a3', trim: '#f7f6f2', door: '#f7f6f2', frame: '#f7f6f2', window: '#2b2b2d', ceiling: '#fbfaf7',
    sofa: '#c9c7c2', fabric: 'boucle', pillow: '#9fb1a3', bedding: '#f1eee8', throwC: '#c7b9a6', wood: '#d8c2a0', woodDark: '#b9a07c',
    rug: ['#ebe6dc', '#b9b2a6', 'solid'], cabinet: '#f2f0eb', counter: '#d9d6cf', island: '#cdbfa9', curtain: '#efebe3', bulb: 'soft', finish: 'white', lamp: '#f2ede4',
  },
  {
    id: 'farmhouse', name: 'Modern Farmhouse', blurb: 'Warm wood, crisp white, black accents',
    floor: { type: 'wood', c1: '#c49a6c', c2: '#8f6642', size: 6 / 12 }, bed: { type: 'wood', c1: '#c49a6c', c2: '#8f6642', size: 6 / 12 },
    wet: { type: 'checker', c1: '#f2f0ea', c2: '#2b2b2d', size: 1 }, kitchen: { type: 'tile', c1: '#ecebe6', c2: '#9a968f', size: 1 },
    wall: '#f2efe8', accent: '#7d8f74', trim: '#f7f6f2', door: '#2a2a2c', frame: '#f7f6f2', window: '#2a2a2c', ceiling: '#fbfaf7',
    sofa: '#d8cdb9', fabric: 'linen', pillow: '#7d8f74', bedding: '#f1eee8', throwC: '#8a9a80', wood: '#9b7653', woodDark: '#5e4636',
    rug: ['#dccfb8', '#3f4a52', 'vintage'], cabinet: '#f2efe8', counter: '#ecebe7', island: '#3d4f5c', curtain: '#ece5d8', bulb: 'warm', finish: 'black', lamp: '#efe7d6',
  },
  {
    id: 'midcentury', name: 'Mid-Century Modern', blurb: 'Walnut, mustard and teal, warm light',
    floor: { type: 'wood', c1: '#8b5e3c', c2: '#5a3a24', size: 5 / 12 }, bed: { type: 'carpet', c1: '#cbbda6', c2: '#a99a82' },
    wet: { type: 'tile', c1: '#e8e1d3', c2: '#bfb5a2', size: 0.33 }, kitchen: { type: 'checker', c1: '#efe6d2', c2: '#55705c', size: 1 },
    wall: '#efe7d8', accent: '#2f5d62', trim: '#f4efe6', door: '#6e4b33', frame: '#f4efe6', window: '#f4efe6', ceiling: '#faf6ef',
    sofa: '#c9952e', fabric: 'velvet', pillow: '#2f5d62', bedding: '#efe9df', throwC: '#c06f4f', wood: '#6e4b33', woodDark: '#4a3020',
    rug: ['#e2d4b8', '#2f5d62', 'trellis'], cabinet: '#6e4b33', counter: '#f1efe9', island: '#2f5d62', curtain: '#e9dcc4', bulb: 'warm', finish: 'brass', lamp: '#f1e3c6',
  },
  {
    id: 'japandi', name: 'Japandi', blurb: 'Calm neutrals, pale wood, black details',
    floor: { type: 'wood', c1: '#d6c2a3', c2: '#a8916f', size: 8 / 12 }, bed: { type: 'wood', c1: '#d6c2a3', c2: '#a8916f', size: 8 / 12 },
    wet: { type: 'concrete', c1: '#b9b4ab', c2: '#9a948a' }, kitchen: { type: 'concrete', c1: '#c3bcb1', c2: '#a39b8f' },
    wall: '#e9e4da', accent: '#c9bfae', trim: '#e9e4da', door: '#cdb896', frame: '#e9e4da', window: '#1f1f21', ceiling: '#f2efe9',
    sofa: '#bfb5a4', fabric: 'linen', pillow: '#5b5b55', bedding: '#e6e0d5', throwC: '#8c8172', wood: '#cdb896', woodDark: '#3a332d',
    rug: ['#d9d0c1', '#8c8172', 'border'], cabinet: '#cbbfae', counter: '#4a4743', island: '#3a332d', curtain: '#e4ddd0', bulb: 'warm', finish: 'black', lamp: '#ece3d2',
  },
  {
    id: 'coastal', name: 'Coastal', blurb: 'Breezy whites, sandy wood, ocean blues',
    floor: { type: 'wood', c1: '#d9cfc0', c2: '#ab9f8c', size: 7 / 12 }, bed: { type: 'wood', c1: '#d9cfc0', c2: '#ab9f8c', size: 7 / 12 },
    wet: { type: 'tile', c1: '#a8c4d6', c2: '#eef2f3', size: 0.33 }, kitchen: { type: 'tile', c1: '#f3f4f2', c2: '#cfd8dc', size: 1 },
    wall: '#f1f3f0', accent: '#a9c4d4', trim: '#fafafa', door: '#fafafa', frame: '#fafafa', window: '#fafafa', ceiling: '#fdfdfc',
    sofa: '#e8e6df', fabric: 'linen', pillow: '#5f8fb0', bedding: '#f6f6f3', throwC: '#7fa7c0', wood: '#cbb89a', woodDark: '#9c8a6f',
    rug: ['#ece4d4', '#6b8fae', 'stripes'], cabinet: '#e9eef0', counter: '#f5f4f0', island: '#6b8fae', curtain: '#f6f5f0', bulb: 'neutral', finish: 'nickel', lamp: '#f4f2ec',
  },
  {
    id: 'industrial', name: 'Industrial Loft', blurb: 'Concrete, leather, dark metal',
    floor: { type: 'concrete', c1: '#9c9a96', c2: '#7c7a76' }, bed: { type: 'wood', c1: '#6e4b33', c2: '#3e2819', size: 6 / 12 },
    wet: { type: 'tile', c1: '#5d6268', c2: '#3a3d41', size: 1 }, kitchen: { type: 'concrete', c1: '#8f8d89', c2: '#6f6d69' },
    wall: '#d8d4ce', accent: '#3c3d40', trim: '#3c3d40', door: '#3c3d40', frame: '#3c3d40', window: '#1f1f21', ceiling: '#e6e3de',
    sofa: '#8a4f2c', fabric: 'leather', pillow: '#c9b79c', bedding: '#d9d6d0', throwC: '#3c3d40', wood: '#5e4030', woodDark: '#2d2a27',
    rug: ['#7a7570', '#2f2f31', 'shag'], cabinet: '#3d3e42', counter: '#bdbab3', island: '#5e4030', curtain: '#8d8a85', bulb: 'warm', finish: 'black', lamp: '#e6dccb',
  },
  {
    id: 'classic', name: 'Classic Traditional', blurb: 'Herringbone oak, cream trim, brass',
    floor: { type: 'herringbone', c1: '#b88a5c', c2: '#7d5a3a', size: 4 / 12 }, bed: { type: 'carpet', c1: '#d9cdb8', c2: '#bfb19a' },
    wet: { type: 'marble', c1: '#eeedea', c2: '#8f949a', size: 1 }, kitchen: { type: 'marble', c1: '#f4f1ea', c2: '#b29a74', size: 2 },
    wall: '#ece3d2', accent: '#3f5245', trim: '#f3ecdd', door: '#f3ecdd', frame: '#f3ecdd', window: '#f3ecdd', ceiling: '#faf6ee',
    sofa: '#3f5245', fabric: 'velvet', pillow: '#c9a86a', bedding: '#f3eee4', throwC: '#7d2f2b', wood: '#7a5a43', woodDark: '#4a3020',
    rug: ['#e7d9bf', '#b9563f', 'vintage'], cabinet: '#e9e2d2', counter: '#f1efe9', island: '#3f5245', curtain: '#d9c9a8', bulb: 'warm', finish: 'brass', lamp: '#f1e6cf', crown: true,
  },
  {
    id: 'bold', name: 'Bold & Colorful', blurb: 'A different confident color in every room',
    floor: { type: 'wood', c1: '#d39b56', c2: '#9d6a33', size: 5 / 12 }, bed: { type: 'carpet', c1: '#d9bbb0', c2: '#bb9a8f' },
    wet: { type: 'checker', c1: '#f0d9cf', c2: '#a9473c', size: 0.75 }, kitchen: { type: 'tile', c1: '#6e8fae', c2: '#eceae4', size: 0.5 },
    wall: ['#2f3d55', '#c0714f', '#c8bedb', '#f0dea4', '#7c9282', '#e6c4ba'], trim: '#f7f6f2', door: '#c0714f', frame: '#f7f6f2', window: '#f7f6f2', ceiling: '#fbfaf7',
    sofa: '#d6a33a', fabric: 'velvet', pillow: '#c0496b', bedding: '#f6efe4', throwC: '#2f3d55', wood: '#8b5e3c', woodDark: '#2d2a27',
    rug: ['#f0d9cf', '#2f3d55', 'trellis'], cabinet: '#2f5d62', counter: '#f5f4f0', island: '#c0714f', curtain: '#f2b544', bulb: 'warm', finish: 'brass', lamp: '#fbe7c6',
  },
];

// The longest wall of a room that has no door or window on it (a good accent wall).
function featureWall(state, r) {
  const tol = 1.6 * state.scale, busy = new Set();
  for (const o of state.openings) for (const m of matchOpening([r], o, tol)) busy.add(m.i);
  let best = 0, bl = -1;
  r.pts.forEach((p, i) => {
    const q = r.pts[(i + 1) % r.pts.length], L = Math.hypot(q.x - p.x, q.y - p.y) * (busy.has(i) ? 0.3 : 1);
    if (L > bl) { bl = L; best = i; }
  });
  return best;
}

const isWet = n => /bath|wc|powder|laundry|toilet|shower|utility/i.test(n);
const isKitchen = n => /kitchen|pantry/i.test(n);
const isBed = n => /bed|primary|master|nursery|guest|kid/i.test(n);

export function applyTheme(state, theme) {
  const t = theme, st = state.settings;
  state.rooms.forEach((r, i) => {
    const n = r.name || '';
    const fl = isWet(n) ? t.wet : isKitchen(n) ? t.kitchen : isBed(n) ? t.bed : t.floor;
    r.floor = { type: fl.type, c1: fl.c1, c2: fl.c2, size: fl.size || 1, dir: r.floor?.dir || 0 };
    r.wall = Array.isArray(t.wall) ? t.wall[i % t.wall.length] : isWet(n) ? '#f6f4ee' : t.wall;
    r.accents = {};
    if (!Array.isArray(t.wall) && isBed(n) && r.pts.length >= 3) r.accents = { [featureWall(state, r)]: t.accent };
    r.baseboard = null; r.ceiling = null;
    r.light = { ...(r.light || { type: 'flush', on: true, brightness: 1 }), finish: t.finish, bulb: null };
  });
  Object.assign(st, { trimColor: t.trim, doorColor: t.door, doorFrameColor: t.frame, windowFrameColor: t.window, ceilingColor: t.ceiling, lighting: t.bulb, crown: !!t.crown });
  for (const o of state.openings) {
    o.frameColor = null;
    if (o.type === 'door') o.doorColor = null;
    if (o.type === 'window' && o.treatment && o.treatment !== 'none') o.treatColor = t.curtain;
  }
  for (const f of state.furniture) {
    f.o = f.o || {};
    switch (f.kind) {
      case 'sofa': case 'loveseat': case 'armchair':
        f.c1 = t.sofa; f.c2 = t.woodDark; f.o.fabric = t.fabric; f.o.pillowColor = t.pillow; break;
      case 'bed': case 'kingbed': case 'twinbed':
        f.c1 = t.bedding; f.c2 = t.wood; f.o.throwColor = t.throwC; break;
      case 'nightstand': case 'dresser': case 'tvstand': case 'bookshelf': case 'wardrobe':
        f.c1 = f.kind === 'bookshelf' || f.kind === 'wardrobe' ? t.cabinet : t.wood; break;
      case 'coffee': case 'sidetable': case 'dining': case 'roundtable': case 'desk':
        f.c1 = t.wood; f.c2 = t.woodDark; if (f.o.chairColor !== undefined || f.kind === 'dining' || f.kind === 'roundtable') f.o.chairColor = t.wood; break;
      case 'rug': f.c1 = t.rug[0]; f.c2 = t.rug[1]; f.o.pattern = t.rug[2]; break;
      case 'counter': case 'upper': f.c1 = t.cabinet; f.c2 = f.kind === 'counter' ? t.counter : t.woodDark; break;
      case 'island': f.c1 = t.island; f.c2 = t.counter; break;
      case 'vanity': f.c1 = t.island; f.c2 = t.counter; break;
      case 'lamp': case 'tablelamp': case 'sconce': f.c1 = t.lamp; f.o.bulb = t.bulb; break;
      case 'pendant': f.o.bulb = t.bulb; break;
      default: break;
    }
  }
}
