// Starter floor plans for people who do not have a screenshot yet. Authored in feet.
import { newState, newRoom, newOpening, uid } from './state.js';

function build(def) {
  const s = newState();
  const S = 20, O = 6;
  s.scale = S; s.calibrated = true;
  s.imgW = (def.w + O * 2) * S; s.imgH = (def.h + O * 2) * S;
  const P = (x, y) => ({ x: (x + O) * S, y: (y + O) * S });
  s.rooms = def.rooms.map(([name, type, x0, y0, x1, y1, extra]) => {
    const r = newRoom(name, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], type);
    return Object.assign(r, extra || {});
  });
  const op = (type, [x, y, extra]) => Object.assign(newOpening(type, P(x, y).x, P(x, y).y), extra || {});
  s.openings = [
    ...(def.doors || []).map(d => op('door', d)),
    ...(def.windows || []).map(d => op('window', d)),
    ...(def.openings || []).map(d => op('opening', d)),
  ];
  s.furniture = (def.furniture || []).map(([kind, x, y, rot, extra]) => ({ id: uid(), kind, x: P(x, y).x, y: P(x, y).y, rot: rot || 0, ...(extra || {}) }));
  return s;
}

const T = {
  studio: {
    name: 'Studio', blurb: 'One open room with kitchen and bath', w: 24, h: 20,
    rooms: [
      ['Main Room', 'wood', 0, 0, 17, 20],
      ['Kitchen', 'tile', 17, 0, 24, 11],
      ['Bathroom', 'tile', 17, 11, 24, 20],
    ],
    doors: [[8.5, 20, { style: 'flat', doorColor: '#2f3d55' }], [20.5, 11, { width: 2.5, swingOut: true }]],
    openings: [[17, 5.5, { width: 5 }]],
    windows: [[4.5, 0, { width: 4 }], [11.5, 0, { width: 4 }], [0, 10, { width: 4 }]],
    furniture: [
      ['bed', 3.2, 4.2, 90], ['nightstand', 1.2, 1.2, 90], ['sofa', 10.5, 16.6, 180, { w: 6.5 }], ['coffee', 10.5, 13.4, 0, { w: 3.5 }],
      ['tvstand', 10.5, 9.4, 180, { w: 4.5, o: { tvSize: 50 } }], ['rug', 10.5, 13.6, 0, { w: 8, d: 5 }],
      ['counter', 20.5, 1.1, 0, { w: 6.8 }], ['fridge', 23, 9.6, 270, { w: 2.5, d: 2.4 }],
      ['vanity', 18.6, 12.1, 0, { w: 2.5 }], ['toilet', 23.2, 13.0, 270], ['bathtub', 20.5, 18.7, 180],
      ['plant', 16, 1.2, 0],
    ],
  },
  onebed: {
    name: '1 Bedroom', blurb: 'Living room, kitchen, bedroom, bath', w: 26, h: 29,
    rooms: [
      ['Living Room', 'wood', 0, 0, 16, 16],
      ['Kitchen', 'tile', 16, 0, 26, 10],
      ['Entry', 'wood', 16, 10, 26, 16],
      ['Bedroom', 'carpet', 0, 16, 14, 29],
      ['Bathroom', 'tile', 14, 16, 22, 24],
      ['Closet', 'carpet', 22, 16, 26, 24],
    ],
    doors: [[10.5, 16, { swingOut: true }], [18.5, 16, { width: 2.5, swingOut: true }], [24, 16, { width: 2.5, swingOut: true }], [26, 13, { style: 'flat', doorColor: '#2f3d55', hingeRight: true }]],
    openings: [[16, 5, { width: 6 }], [16, 13, { width: 3 }]],
    windows: [[5, 0], [11, 0], [21, 0, { width: 3, sill: 3.6, height: 3.4, treatment: 'none' }], [0, 22.5, { width: 5 }]],
    furniture: [
      ['sofa', 8, 13.9, 180], ['tvstand', 8, 0.9, 0], ['coffee', 8, 9.6, 0], ['rug', 8, 9.8, 0, { w: 9, d: 6 }], ['armchair', 2.2, 8.5, 270], ['lamp', 1.3, 14.6, 0],
      ['counter', 21.4, 1.1, 0, { w: 7.6, o: { sink: true } }], ['fridge', 25, 8, 270, { w: 2.5, d: 2.5 }],
      ['bed', 7, 25.3, 180], ['nightstand', 3.1, 28.1, 180], ['nightstand', 10.9, 28.1, 180], ['dresser', 6, 17, 0],
      ['vanity', 16, 17, 0, { w: 2.5 }], ['toilet', 21.2, 19.5, 90], ['bathtub', 18, 22.7, 180, { w: 5 }],
    ],
  },
  twobed: {
    name: '2 Bedroom', blurb: 'Open kitchen, two bedrooms, hall closet', w: 32, h: 30,
    rooms: [
      ['Living Room', 'wood', 0, 0, 18, 16],
      ['Kitchen & Dining', 'tile', 18, 0, 32, 12],
      ['Hall', 'wood', 18, 12, 32, 16],
      ['Bedroom 1', 'carpet', 0, 16, 14, 30],
      ['Bathroom', 'tile', 14, 16, 22, 24],
      ['Bedroom 2', 'carpet', 22, 16, 32, 30],
      ['Closet', 'carpet', 14, 24, 22, 30],
    ],
    doors: [[10, 16, { swingOut: true }], [20, 16, { width: 2.5, swingOut: true }], [26, 16, { swingOut: true }], [14, 27, { width: 2.5 }], [32, 14, { style: 'flat', doorColor: '#3f5245', hingeRight: true }]],
    openings: [[18, 6, { width: 6 }], [25, 12, { width: 5 }]],
    windows: [[5, 0], [13, 0], [25, 0, { width: 3, sill: 3.6, height: 3.4, treatment: 'none' }], [0, 23], [27, 30]],
    furniture: [
      ['sofa', 9, 13.9, 180, { o: { style: 'chaise', corner: 'right' }, d: 5.4 }], ['tvstand', 9, 0.9, 0, { o: { tvSize: 65 } }], ['coffee', 9, 9.8, 0], ['rug', 9, 10, 0, { w: 10, d: 7 }],
      ['counter', 22, 1.1, 0, { w: 7.8, o: { sink: true } }], ['fridge', 27.6, 1.4, 0], ['dining', 25, 7.2, 0, { w: 5, d: 3, o: { chairs: 4 } }],
      ['bed', 7, 26.3, 180, { o: { headboard: 'tufted' } }], ['nightstand', 3.1, 29.1, 180], ['nightstand', 10.9, 29.1, 180], ['dresser', 7, 17, 0],
      ['twinbed', 28.3, 26.5, 180], ['desk', 27, 17.1, 0, { w: 4 }], ['nightstand', 24.2, 29.1, 180],
      ['vanity', 16, 17, 0, { w: 2.5 }], ['toilet', 21.2, 20, 90], ['bathtub', 18, 22.7, 180],
    ],
  },
  threebed: {
    name: '3 Bedroom Home', blurb: 'Primary suite, dining room, laundry', w: 48, h: 32,
    rooms: [
      ['Living Room', 'wood', 0, 0, 20, 18],
      ['Kitchen', 'tile', 20, 0, 32, 14],
      ['Dining Room', 'wood', 32, 0, 48, 14],
      ['Hall', 'wood', 20, 14, 48, 18],
      ['Primary Bedroom', 'carpet', 0, 18, 14, 32],
      ['Primary Bath', 'tile', 14, 18, 20, 26],
      ['Walk-in Closet', 'carpet', 14, 26, 20, 32],
      ['Bedroom 2', 'carpet', 20, 18, 31, 32],
      ['Bathroom', 'tile', 31, 18, 37, 26],
      ['Laundry', 'tile', 31, 26, 37, 32],
      ['Bedroom 3', 'carpet', 37, 18, 48, 32],
    ],
    doors: [[8, 18, { swingOut: true }], [14, 22, { width: 2.5 }], [14, 29, { width: 2.5 }], [25.5, 18, { swingOut: true }], [34, 18, { width: 2.5, swingOut: true }], [34, 26, { width: 2.5 }], [42.5, 18, { swingOut: true }], [0, 9, { style: 'glass', doorColor: '#2f3d55' }]],
    openings: [[20, 7, { width: 6 }], [26, 14, { width: 4 }], [32, 7, { width: 6 }], [40, 14, { width: 4 }]],
    windows: [[6, 0], [14, 0], [26, 0, { width: 3, sill: 3.6, height: 3.4, treatment: 'none' }], [36, 0], [44, 0], [0, 25], [25.5, 32], [42.5, 32], [48, 25]],
    furniture: [
      ['sofa', 11, 15.9, 180, { o: { style: 'sectional', corner: 'left' }, w: 9, d: 7 }], ['tvstand', 11, 0.9, 0, { o: { tvSize: 75 } }], ['coffee', 11, 10.5, 0], ['rug', 11, 10.5, 0, { w: 12, d: 9 }], ['lamp', 18.8, 16.8, 0, { o: { style: 'arc' } }], ['armchair', 2.6, 4.2, 270], ['sidetable', 2.4, 6.6, 0], ['tablelamp', 2.4, 6.6, 0, { o: { elev: 24 } }], ['plant', 19, 1.3, 0, { w: 2, d: 2, h: 6 }], ['bookshelf', 19.3, 6, 270, { w: 3, d: 1 }],
      ['counter', 26, 1.1, 0, { w: 11.5, o: { sink: true } }], ['island', 26, 7.5, 0, { w: 6 }],
      ['dining', 40, 7, 0, { w: 7, d: 3.5, o: { chairs: 6 } }], ['pendant', 40, 7, 0, { o: { style: 'drum', drop: 32 } }],
      ['kingbed', 7, 28.3, 180], ['nightstand', 2.4, 31.1, 180], ['nightstand', 11.6, 31.1, 180], ['dresser', 7, 19, 0],
      ['vanity', 17, 19, 0, { w: 5 }], ['toilet', 19.2, 24, 90], ['wardrobe', 17, 31, 180, { w: 4.5 }],
      ['bed', 25.5, 28.3, 180], ['nightstand', 21.6, 31.1, 180], ['bed', 42.5, 28.3, 180, { o: { headboard: 'slats' } }], ['desk', 45.6, 21, 270, { w: 4 }],
      ['vanity', 33, 19, 0, { w: 2.5 }], ['toilet', 36.2, 22, 90], ['washer', 34, 31, 180],
    ],
  },
};

export const TEMPLATES = Object.entries(T).map(([id, t]) => ({ id, name: t.name, blurb: t.blurb, sqft: t.rooms.reduce((a, r) => a + (r[4] - r[2]) * (r[5] - r[3]), 0), make: () => build(t) }));
