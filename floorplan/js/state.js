// App state model, presets and the built in sample apartment.

export const uid = () => Math.random().toString(36).slice(2, 10);

export const PAINTS = [
  ['Pure White', '#f6f4ee'], ['Warm White', '#efe7d8'], ['Greige', '#cfc6b8'], ['Mushroom', '#a99b8b'],
  ['Sage', '#a9b59a'], ['Eucalyptus', '#7c9282'], ['Dusty Blue', '#93a8b8'], ['Navy', '#2f3d55'],
  ['Charcoal', '#3d3e42'], ['Blush', '#e6c4ba'], ['Terracotta', '#c0714f'], ['Butter', '#f0dea4'],
  ['Lavender', '#c8bedb'], ['Forest', '#3f5245'], ['Black', '#1e1e20'],
];

export const TRIMS = [
  ['White', '#f7f6f2'], ['Cream', '#efe6d2'], ['Natural oak', '#b88a5c'], ['Walnut', '#5e4030'],
  ['Gray', '#8e9094'], ['Black', '#1f1f21'], ['Navy', '#2f3d55'], ['Sage', '#8a9a80'],
];

export const FLOOR_TYPES = {
  wood: {
    label: 'Wood planks', size: 5.5 / 12, sizeLabel: 'Plank width (in)', c2Label: 'Grain / seam',
    presets: [['Natural oak', '#c49a6c', '#8f6642'], ['White oak', '#d8c2a0', '#a88c69'], ['Walnut', '#6e4b33', '#3e2819'],
      ['Gray wash', '#a8a097', '#756c63'], ['Honey', '#d39b56', '#9d6a33'], ['Espresso', '#3d2d24', '#211712']],
  },
  herringbone: {
    label: 'Herringbone wood', size: 4 / 12, sizeLabel: 'Plank width (in)', c2Label: 'Grain / seam',
    presets: [['Natural oak', '#c49a6c', '#8f6642'], ['White oak', '#d8c2a0', '#a88c69'], ['Walnut', '#6e4b33', '#3e2819'], ['Gray wash', '#a8a097', '#756c63']],
  },
  carpet: {
    label: 'Carpet', c2Label: 'Fleck color',
    presets: [['Oatmeal', '#cbbda6', '#a99a82'], ['Dove gray', '#b9b7b1', '#96948f'], ['Charcoal', '#5b5b5e', '#3f3f42'],
      ['Navy', '#3d4a63', '#2a3446'], ['Blush', '#d9bbb0', '#bb9a8f'], ['Cream', '#e8e0cf', '#cfc4ad'], ['Sage', '#a3ad96', '#87917b']],
  },
  tile: {
    label: 'Tile', size: 1, sizeLabel: 'Tile size (in)', c2Label: 'Grout color',
    presets: [['White', '#f1f0ec', '#c9c6be'], ['Bone', '#e6dccb', '#bfb3a0'], ['Slate', '#5d6268', '#3a3d41'],
      ['Terracotta', '#bb6b4a', '#e5d9c7'], ['Sage', '#a8b5a0', '#e9e6df'], ['Black', '#262628', '#8d8d8d'], ['Blue', '#6e8fae', '#eceae4']],
  },
  checker: {
    label: 'Checkerboard', size: 1, sizeLabel: 'Tile size (in)', c2Label: 'Second color',
    presets: [['Black & white', '#f2f0ea', '#232325'], ['Cream & green', '#efe6d2', '#55705c'], ['Blush & red', '#f0d9cf', '#a9473c'], ['Sand & brown', '#e5d6bc', '#7b5a40']],
  },
  marble: {
    label: 'Marble', size: 2, sizeLabel: 'Slab size (in)', c2Label: 'Vein color',
    presets: [['Carrara', '#eeedea', '#8f949a'], ['Calacatta', '#f4f1ea', '#b29a74'], ['Nero', '#262628', '#d8d6d0'], ['Verde', '#3d5a4c', '#c9d6cc'], ['Rosa', '#e9d5cc', '#a7776a']],
  },
  concrete: {
    label: 'Polished concrete', c2Label: 'Mottle color',
    presets: [['Light', '#c9c6c0', '#a7a39c'], ['Mid gray', '#9c9a96', '#7c7a76'], ['Dark', '#5f5e5c', '#464543'], ['Warm', '#c3b7a6', '#a3968a']],
  },
};

export function defaultSettings() {
  return {
    wallHeight: 9, wallThickness: 0.4, doorHeight: 6.75,
    trimColor: '#f7f6f2', doorColor: '#f7f6f2', doorFrameColor: '#f7f6f2', windowFrameColor: '#f7f6f2',
    ceilingColor: '#fbfaf7', lighting: 'soft', brightness: 1, crown: false, cutaway: true,
    time: 14, sunlight: true, lightsOn: true,
    planOpacity: 0.85, planIn3D: true, daylight: true,
  };
}

export function newState() {
  return {
    version: 1, image: null, imgW: 1400, imgH: 1000, scale: 20, calibrated: false,
    settings: defaultSettings(), rooms: [], openings: [], furniture: [],
  };
}

export function newRoom(name, pts, type = 'wood') {
  const ft = FLOOR_TYPES[type];
  const p = ft.presets[0];
  return {
    id: uid(), name, pts: pts.map(q => ({ x: q.x, y: q.y })),
    floor: { type, c1: p[1], c2: p[2], size: ft.size || 1, dir: 0 },
    wall: '#efe7d8', accents: {}, ceiling: null, baseboard: null,
    light: { type: 'flush', on: true, brightness: 1, bulb: null, finish: 'white' },
  };
}

export function newOpening(type, x, y) {
  const base = { id: uid(), type, x, y };
  if (type === 'door') return { ...base, width: 3, style: 'panel', swingOut: false, hingeRight: false, openAngle: 70, doorColor: null, frameColor: null };
  if (type === 'window') return { ...base, width: 4, sill: 2.75, height: 4.5, grid: false, frameColor: null, treatment: 'curtains', treatColor: '#e9e2d4' };
  return { ...base, type: 'opening', width: 4, height: 7, frameColor: null, cased: true };
}

// Sample apartment, authored in feet then scaled to plan px.
export function sampleState() {
  const s = newState();
  const S = 20, O = 6; // px per ft, margin in ft
  s.scale = S; s.calibrated = true; s.imgW = (26 + O * 2) * S; s.imgH = (27 + O * 2) * S;
  const P = (x, y) => ({ x: (x + O) * S, y: (y + O) * S });
  const rect = (x0, y0, x1, y1) => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
  const living = newRoom('Living Room', rect(0, 0, 16, 14), 'wood');
  const kitchen = newRoom('Kitchen', rect(16, 0, 26, 10), 'tile');
  kitchen.floor.c1 = '#e6dccb'; kitchen.floor.c2 = '#bfb3a0'; kitchen.wall = '#f6f4ee';
  const hall = newRoom('Entry', rect(16, 10, 26, 14), 'wood');
  const bed = newRoom('Bedroom', rect(0, 14, 13, 27), 'carpet');
  bed.wall = '#a9b59a'; bed.accents = { 2: '#7c9282' };
  const bath = newRoom('Bathroom', rect(13, 14, 21, 22), 'checker');
  bath.wall = '#f6f4ee';
  living.light = { type: 'recessed', on: true, brightness: 0.9, bulb: null, finish: 'white' };
  kitchen.light = { type: 'recessed', on: true, brightness: 1, bulb: 'neutral', finish: 'white' };
  bed.light = { type: 'fan', on: true, brightness: 0.8, bulb: null, finish: 'wood' };
  hall.light = { type: 'pendant', on: true, brightness: 0.8, bulb: null, finish: 'black' };
  s.rooms = [living, kitchen, hall, bed, bath];
  const op = (type, x, y, extra = {}) => Object.assign(newOpening(type, P(x, y).x, P(x, y).y), extra);
  s.openings = [
    op('door', 10.5, 14, { swingOut: true }),
    op('door', 18.5, 14, { width: 2.67, swingOut: true }),
    op('door', 26, 12, { style: 'flat', doorColor: '#2f3d55', hingeRight: true }),
    op('opening', 16, 5.5, { width: 5 }),
    op('opening', 16, 12, { width: 3 }),
    op('window', 5, 0), op('window', 11, 0),
    op('window', 0, 20.5, { width: 5, treatColor: '#f3efe6' }),
    op('window', 22, 0, { width: 3, sill: 3.6, height: 3.4, treatment: 'none', grid: true }),
    op('window', 17.5, 22, { width: 2, sill: 4.5, height: 2.5, treatment: 'blinds' }),
  ];
  const F = (kind, x, y, rot = 0, extra = {}) => ({ id: uid(), kind, x: P(x, y).x, y: P(x, y).y, rot, ...extra });
  s.furniture = [
    F('rug', 8, 7.8, 0, { w: 9, d: 6, o: { pattern: 'vintage' }, c1: '#cdbb9f', c2: '#7d4f3a' }),
    F('sofa', 8, 11.9, 180, { o: { pillows: 3, pillowColor: '#c98f62' } }), F('tvstand', 8, 0.95, 0, { o: { tvSize: 65 } }), F('coffee', 8, 7.6, 0),
    F('armchair', 2.3, 7.2, 270), F('plant', 14.6, 1.4, 0), F('lamp', 1.4, 12.4, 0, { o: { style: 'arc' } }),
    F('sidetable', 2.3, 9.3, 0), F('tablelamp', 2.3, 9.3, 0, { o: { elev: 24 } }),
    F('bed', 6.5, 23.4, 180), F('nightstand', 2.6, 26.1, 180), F('nightstand', 10.4, 26.1, 180),
    F('tablelamp', 2.6, 26.1, 180), F('tablelamp', 10.4, 26.1, 180, { o: { on: false } }),
    F('dresser', 4.5, 14.95, 0), F('rug', 6.5, 20.5, 0, { w: 8, d: 5, c1: '#d9cbb5', c2: '#8f7a62' }),
    F('fridge', 17.55, 1.45, 0), F('counter', 22.5, 1.05, 0, { w: 7 }), F('stove', 24.6, 9.0, 180),
    F('island', 21.5, 5.6, 0, { w: 5.5 }), F('pendant', 20.3, 5.4, 0, { o: { style: 'globe', drop: 36, brightness: 0.7 } }), F('pendant', 22.7, 5.4, 0, { o: { style: 'globe', drop: 36, brightness: 0.7 } }),
    F('bathtub', 15.6, 20.7, 180), F('toilet', 19.75, 18.6, 90), F('vanity', 15, 15.0, 0),
  ];
  return s;
}
