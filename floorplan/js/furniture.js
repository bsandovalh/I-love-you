// Furniture catalog. Local space: x = width, z = depth (front faces +z), y = up, units in feet.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const CATALOG = {
  bed: { label: 'Queen bed', group: 'Bedroom', w: 5.2, d: 6.9, h: 3.8, c1: '#e9e4da', c2: '#7a5a43', l1: 'Bedding', l2: 'Frame' },
  kingbed: { label: 'King bed', group: 'Bedroom', w: 6.6, d: 7.1, h: 4, c1: '#dfe3e6', c2: '#3a3a3c', l1: 'Bedding', l2: 'Frame' },
  twinbed: { label: 'Twin bed', group: 'Bedroom', w: 3.4, d: 6.6, h: 3.2, c1: '#e7dccb', c2: '#c9b79c', l1: 'Bedding', l2: 'Frame' },
  nightstand: { label: 'Nightstand', group: 'Bedroom', w: 1.8, d: 1.4, h: 2, c1: '#8a6a50', c2: '#c9a86a', l1: 'Wood', l2: 'Knobs' },
  dresser: { label: 'Dresser', group: 'Bedroom', w: 5, d: 1.6, h: 2.8, c1: '#8a6a50', c2: '#c9a86a', l1: 'Wood', l2: 'Knobs' },
  wardrobe: { label: 'Wardrobe', group: 'Bedroom', w: 4, d: 2, h: 6.6, c1: '#ece7de', c2: '#b9a07c', l1: 'Body', l2: 'Handles' },
  sofa: { label: 'Sofa', group: 'Living', w: 7.5, d: 3.2, h: 2.8, c1: '#8d97a3', c2: '#3b2f28', l1: 'Fabric', l2: 'Legs' },
  loveseat: { label: 'Loveseat', group: 'Living', w: 5.2, d: 3.1, h: 2.8, c1: '#b48a6c', c2: '#3b2f28', l1: 'Fabric', l2: 'Legs' },
  armchair: { label: 'Armchair', group: 'Living', w: 3, d: 3.1, h: 2.8, c1: '#c9b79c', c2: '#3b2f28', l1: 'Fabric', l2: 'Legs' },
  coffee: { label: 'Coffee table', group: 'Living', w: 4, d: 2, h: 1.5, c1: '#9b7653', c2: '#2d2a27', l1: 'Top', l2: 'Legs' },
  sidetable: { label: 'Side table', group: 'Living', w: 1.6, d: 1.6, h: 2, c1: '#c7b299', c2: '#2d2a27', l1: 'Top', l2: 'Base' },
  tvstand: { label: 'TV + stand', group: 'Living', w: 5.5, d: 1.4, h: 1.8, c1: '#5e4636', c2: '#141416', l1: 'Stand', l2: 'TV' },
  bookshelf: { label: 'Bookshelf', group: 'Living', w: 3, d: 1, h: 6.4, c1: '#efeae1', c2: '#7a6655', l1: 'Shelf', l2: 'Books' },
  rug: { label: 'Rug', group: 'Living', w: 8, d: 5, h: 0.04, c1: '#c9b9a0', c2: '#6f5e4c', l1: 'Field', l2: 'Border' },
  plant: { label: 'Plant', group: 'Living', w: 1.6, d: 1.6, h: 4.5, c1: '#4f7a4a', c2: '#e2d8cb', l1: 'Leaves', l2: 'Pot' },
  lamp: { label: 'Floor lamp', group: 'Living', w: 1.3, d: 1.3, h: 5.5, c1: '#f2e6cf', c2: '#2d2a27', l1: 'Shade', l2: 'Base' },
  dining: { label: 'Dining table', group: 'Dining', w: 6, d: 3.3, h: 2.5, c1: '#9b7653', c2: '#2d2a27', l1: 'Top', l2: 'Legs' },
  roundtable: { label: 'Round table', group: 'Dining', w: 3.6, d: 3.6, h: 2.5, c1: '#e7e1d7', c2: '#2d2a27', l1: 'Top', l2: 'Base' },
  chair: { label: 'Chair', group: 'Dining', w: 1.6, d: 1.8, h: 2.9, c1: '#c49a6c', c2: '#c49a6c', l1: 'Seat', l2: 'Frame' },
  desk: { label: 'Desk', group: 'Office', w: 4.5, d: 2, h: 2.5, c1: '#d8c2a0', c2: '#2d2a27', l1: 'Top', l2: 'Legs' },
  counter: { label: 'Kitchen counter', group: 'Kitchen', w: 8, d: 2.1, h: 3, c1: '#f0ede6', c2: '#cfcac2', l1: 'Cabinets', l2: 'Countertop' },
  upper: { label: 'Upper cabinets', group: 'Kitchen', w: 6, d: 1.1, h: 2.6, c1: '#f0ede6', c2: '#b9a07c', l1: 'Cabinets', l2: 'Handles' },
  island: { label: 'Kitchen island', group: 'Kitchen', w: 6, d: 3, h: 3, c1: '#4f5f6f', c2: '#efeeea', l1: 'Cabinets', l2: 'Countertop' },
  fridge: { label: 'Fridge', group: 'Kitchen', w: 3, d: 2.6, h: 6, c1: '#c9cbce', c2: '#8d9094', l1: 'Body', l2: 'Handles' },
  stove: { label: 'Stove', group: 'Kitchen', w: 2.5, d: 2.2, h: 3, c1: '#c9cbce', c2: '#1b1b1d', l1: 'Body', l2: 'Cooktop' },
  bathtub: { label: 'Bathtub', group: 'Bath', w: 5, d: 2.5, h: 1.8, c1: '#f7f7f5', c2: '#c9cbce', l1: 'Tub', l2: 'Faucet' },
  toilet: { label: 'Toilet', group: 'Bath', w: 1.6, d: 2.4, h: 2.6, c1: '#f7f7f5', c2: '#c9cbce', l1: 'Porcelain', l2: 'Handle' },
  vanity: { label: 'Vanity', group: 'Bath', w: 3, d: 1.8, h: 2.8, c1: '#3f5245', c2: '#efeeea', l1: 'Cabinet', l2: 'Top' },
  washer: { label: 'Washer/Dryer', group: 'Bath', w: 4.6, d: 2.3, h: 3.2, c1: '#f2f2f0', c2: '#3a3a3c', l1: 'Body', l2: 'Doors' },
};

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0, transparent: !!o.op, opacity: o.op ?? 1, emissive: o.e || '#000000', emissiveIntensity: o.ei ?? 0 });

function add(g, geo, m, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  g.add(mesh); return mesh;
}
const box = (g, w, h, d, x, y, z, m) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const rbox = (g, w, h, d, r, x, y, z, m) => add(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
const cyl = (g, rt, rb, h, x, y, z, m, seg = 24) => add(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const sph = (g, r, x, y, z, m) => add(g, new THREE.SphereGeometry(r, 18, 14), m, x, y, z);

function shade(hex, f) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + f)));
  return '#' + c.getHexString();
}

function legs4(g, w, d, h, inset, r, m) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, r, r * 0.8, h, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), m, 12);
}

function seating(g, w, d, h, n, c1, c2) {
  const fab = mat(c1, { r: 0.95 }), fab2 = mat(shade(c1, 0.04), { r: 0.95 }), wood = mat(c2, { r: 0.5 });
  const legH = 0.35, arm = Math.min(0.55, w * 0.18), back = 0.75;
  legs4(g, w, d, legH, 0.25, 0.07, wood);
  rbox(g, w, 0.85, d, 0.12, 0, legH + 0.42, 0, fab);
  rbox(g, arm, 1.15, d, 0.2, -w / 2 + arm / 2, legH + 0.85 + 0.25, 0, fab);
  rbox(g, arm, 1.15, d, 0.2, w / 2 - arm / 2, legH + 0.85 + 0.25, 0, fab);
  rbox(g, w - arm * 2 + 0.02, h - legH - 0.85, back, 0.18, 0, legH + 0.85 + (h - legH - 0.85) / 2, -d / 2 + back / 2, fab);
  const inner = w - arm * 2, cw = inner / n;
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    rbox(g, cw - 0.04, 0.42, d - back - 0.05, 0.15, x, legH + 0.85 + 0.2, back / 2, fab2);
    const bc = rbox(g, cw - 0.06, Math.max(0.8, h - legH - 1.4), 0.45, 0.18, x, legH + 0.85 + 0.42 + 0.5, -d / 2 + back + 0.2, fab2);
    bc.rotation.x = -0.12;
  }
}

function drawers(g, w, h, d, rows, cols, y0, body, knob, gap = 0.06) {
  const front = mat(shade('#' + body.color.getHexString(), -0.03), { r: 0.6 });
  const dw = (w - gap * (cols + 1)) / cols, dh = (h - gap * (rows + 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + gap + dw / 2 + i * (dw + gap), y = y0 + gap + dh / 2 + j * (dh + gap);
    box(g, dw, dh, 0.04, x, y, d / 2 + 0.01, front);
    sph(g, 0.05, x, y, d / 2 + 0.06, knob);
  }
}

const BUILD = {
  bed(g, f) {
    const { w, d, h } = f, frame = mat(f.c2, { r: 0.6 }), sheet = mat('#f4f2ee', { r: 0.95 }), duvet = mat(f.c1, { r: 0.95 }), pil = mat(shade(f.c1, 0.06), { r: 0.95 });
    rbox(g, w, 0.9, d - 0.2, 0.05, 0, 0.45, 0.1, frame);
    box(g, w + 0.15, h, 0.25, 0, h / 2, -d / 2 + 0.12, frame);
    rbox(g, w - 0.2, 0.75, d - 0.45, 0.12, 0, 0.9 + 0.37, 0.12, sheet);
    rbox(g, w + 0.05, 0.3, d * 0.66, 0.12, 0, 1.62, d / 2 - d * 0.33 - 0.02, duvet);
    const pw = w > 4 ? (w - 0.6) / 2 : w - 0.5;
    const n = w > 4 ? 2 : 1;
    for (let i = 0; i < n; i++) rbox(g, pw, 0.42, 1.25, 0.18, n === 1 ? 0 : (i ? 1 : -1) * (pw / 2 + 0.08), 1.82, -d / 2 + 0.95, pil);
  },
  kingbed(g, f) { BUILD.bed(g, f); },
  twinbed(g, f) { BUILD.bed(g, f); },
  nightstand(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.6 }), knob = mat(f.c2, { r: 0.3, m: 0.7 });
    legs4(g, w, d, 0.4, 0.12, 0.05, body);
    box(g, w, h - 0.4, d, 0, 0.4 + (h - 0.4) / 2, 0, body);
    drawers(g, w - 0.1, h - 0.5, d, 2, 1, 0.45, body, knob);
  },
  dresser(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.6 }), knob = mat(f.c2, { r: 0.3, m: 0.7 });
    legs4(g, w, d, 0.35, 0.15, 0.06, body);
    box(g, w, h - 0.35, d, 0, 0.35 + (h - 0.35) / 2, 0, body);
    drawers(g, w - 0.1, h - 0.45, d, 3, 2, 0.4, body, knob);
  },
  wardrobe(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.6 }), hand = mat(f.c2, { r: 0.3, m: 0.7 });
    box(g, w, h - 0.3, d, 0, 0.3 + (h - 0.3) / 2, 0, body);
    box(g, w - 0.1, 0.3, d - 0.1, 0, 0.15, 0, mat('#222', { r: 0.9 }));
    const front = mat(shade(f.c1, -0.03), { r: 0.6 });
    box(g, w / 2 - 0.06, h - 0.45, 0.04, -w / 4, 0.3 + (h - 0.3) / 2, d / 2 + 0.01, front);
    box(g, w / 2 - 0.06, h - 0.45, 0.04, w / 4, 0.3 + (h - 0.3) / 2, d / 2 + 0.01, front);
    box(g, 0.05, 1.2, 0.06, -0.15, h * 0.55, d / 2 + 0.05, hand);
    box(g, 0.05, 1.2, 0.06, 0.15, h * 0.55, d / 2 + 0.05, hand);
  },
  sofa(g, f) { seating(g, f.w, f.d, f.h, f.w > 6 ? 3 : 2, f.c1, f.c2); },
  loveseat(g, f) { seating(g, f.w, f.d, f.h, 2, f.c1, f.c2); },
  armchair(g, f) { seating(g, f.w, f.d, f.h, 1, f.c1, f.c2); },
  coffee(g, f) {
    const { w, d, h } = f, top = mat(f.c1, { r: 0.45 }), leg = mat(f.c2, { r: 0.5 });
    rbox(g, w, 0.14, d, 0.04, 0, h - 0.07, 0, top);
    box(g, w - 0.5, 0.06, d - 0.4, 0, 0.45, 0, top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.12, h - 0.14, 0.12, sx * (w / 2 - 0.15), (h - 0.14) / 2, sz * (d / 2 - 0.15), leg);
  },
  sidetable(g, f) {
    const { w, h } = f, top = mat(f.c1, { r: 0.45 }), base = mat(f.c2, { r: 0.5 });
    cyl(g, w / 2, w / 2, 0.1, 0, h - 0.05, 0, top, 32);
    cyl(g, 0.08, 0.08, h - 0.1, 0, (h - 0.1) / 2, 0, base, 12);
    cyl(g, w * 0.3, w * 0.32, 0.06, 0, 0.03, 0, base, 24);
  },
  tvstand(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.55 }), tv = mat(f.c2, { r: 0.35, m: 0.3 }), scr = mat('#0d1117', { r: 0.15, m: 0.2, e: '#1b2a3d', ei: 0.35 });
    legs4(g, w, d, 0.4, 0.2, 0.05, tv);
    box(g, w, h - 0.4, d, 0, 0.4 + (h - 0.4) / 2, 0, body);
    const front = mat(shade(f.c1, -0.05), { r: 0.55 });
    for (let i = 0; i < 3; i++) box(g, w / 3 - 0.08, h - 0.55, 0.04, -w / 3 + (i * w) / 3, 0.4 + (h - 0.4) / 2, d / 2 + 0.01, front);
    const tw = Math.min(w - 0.4, 4.1), th = tw * 0.5625;
    box(g, 0.8, 0.05, 0.6, 0, h + 0.03, 0, tv); box(g, 0.15, 0.4, 0.1, 0, h + 0.25, -0.05, tv);
    box(g, tw, th, 0.1, 0, h + 0.45 + th / 2, -0.05, tv);
    box(g, tw - 0.1, th - 0.1, 0.01, 0, h + 0.45 + th / 2, 0.006, scr);
  },
  bookshelf(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.6 });
    box(g, 0.08, h, d, -w / 2 + 0.04, h / 2, 0, body); box(g, 0.08, h, d, w / 2 - 0.04, h / 2, 0, body);
    box(g, w, h, 0.04, 0, h / 2, -d / 2 + 0.02, body);
    const n = 5, sp = (h - 0.2) / n;
    const palette = [f.c2, shade(f.c2, 0.2), shade(f.c2, -0.15), '#a8473c', '#3d5a80', '#d6b56b', '#5b7f62', '#e8e1d4'];
    let seed = 7; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i <= n; i++) {
      box(g, w - 0.08, 0.07, d - 0.04, 0, 0.1 + i * sp, 0.02, body);
      if (i === n) break;
      let x = -w / 2 + 0.12;
      while (x < w / 2 - 0.4) {
        if (rr() < 0.15) { x += 0.3; continue; }
        const bw = 0.08 + rr() * 0.1, bh = sp * (0.55 + rr() * 0.3);
        box(g, bw, bh, d * 0.7, x + bw / 2, 0.14 + i * sp + bh / 2, 0, mat(palette[(rr() * palette.length) | 0], { r: 0.8 }));
        x += bw + 0.01;
      }
    }
  },
  rug(g, f) {
    const { w, d } = f, bm = mat(f.c2, { r: 1 }), fm = mat(f.c1, { r: 1 });
    add(g, new THREE.BoxGeometry(w, 0.03, d), bm, 0, 0.015, 0, false);
    add(g, new THREE.BoxGeometry(w - 0.5, 0.032, d - 0.5), fm, 0, 0.017, 0, false);
  },
  plant(g, f) {
    const { w, h } = f, pot = mat(f.c2, { r: 0.7 }), leaf = mat(f.c1, { r: 0.8 }), leaf2 = mat(shade(f.c1, 0.08), { r: 0.8 });
    cyl(g, w * 0.32, w * 0.26, 1.2, 0, 0.6, 0, pot);
    cyl(g, 0.05, 0.05, h * 0.5, 0, 1.2 + h * 0.2, 0, mat('#5a4636'));
    let seed = 3; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) {
      const a = rr() * Math.PI * 2, rad = rr() * w * 0.3, y = 1.6 + rr() * (h - 2.2);
      sph(g, 0.35 + rr() * 0.3, Math.cos(a) * rad, y, Math.sin(a) * rad, i % 2 ? leaf : leaf2).scale.set(1, 0.8, 1);
    }
  },
  lamp(g, f) {
    const { w, h } = f, base = mat(f.c2, { r: 0.4, m: 0.5 }), shadeM = mat(f.c1, { r: 0.9, e: '#ffcc88', ei: 0.6 });
    cyl(g, w * 0.3, w * 0.32, 0.08, 0, 0.04, 0, base);
    cyl(g, 0.04, 0.04, h - 1, 0, (h - 1) / 2, 0, base, 10);
    const s = add(g, new THREE.CylinderGeometry(w * 0.32, w * 0.45, 1.1, 28, 1, true), shadeM, 0, h - 0.55, 0);
    s.material.side = THREE.DoubleSide;
  },
  dining(g, f) {
    const { w, d, h } = f, top = mat(f.c1, { r: 0.45 }), leg = mat(f.c2, { r: 0.5 });
    rbox(g, w, 0.15, d, 0.04, 0, h - 0.075, 0, top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.2, h - 0.15, 0.2, sx * (w / 2 - 0.35), (h - 0.15) / 2, sz * (d / 2 - 0.3), leg);
  },
  roundtable(g, f) {
    const { w, h } = f, top = mat(f.c1, { r: 0.35 }), base = mat(f.c2, { r: 0.5 });
    cyl(g, w / 2, w / 2, 0.12, 0, h - 0.06, 0, top, 40);
    cyl(g, 0.18, 0.25, h - 0.12, 0, (h - 0.12) / 2, 0, base, 16);
    cyl(g, w * 0.25, w * 0.28, 0.08, 0, 0.04, 0, base, 24);
  },
  chair(g, f) {
    const { w, d, h } = f, seat = mat(f.c1, { r: 0.7 }), fr = mat(f.c2, { r: 0.55 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, 1.5, 0.1, sx * (w / 2 - 0.1), 0.75, sz * (d / 2 - 0.1), fr);
    rbox(g, w, 0.14, d, 0.05, 0, 1.55, 0, seat);
    for (const sx of [-1, 1]) box(g, 0.1, h - 1.6, 0.1, sx * (w / 2 - 0.1), 1.6 + (h - 1.6) / 2, -d / 2 + 0.1, fr);
    rbox(g, w, 0.55, 0.1, 0.04, 0, h - 0.3, -d / 2 + 0.1, seat);
  },
  desk(g, f) {
    const { w, d, h } = f, top = mat(f.c1, { r: 0.45 }), leg = mat(f.c2, { r: 0.4, m: 0.3 });
    box(g, w, 0.1, d, 0, h - 0.05, 0, top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, h - 0.1, 0.1, sx * (w / 2 - 0.1), (h - 0.1) / 2, sz * (d / 2 - 0.1), leg);
    box(g, 1.3, 0.5, d - 0.2, w / 2 - 0.8, h - 0.35, 0, top);
  },
  counter(g, f) {
    const { w, d, h } = f, cab = mat(f.c1, { r: 0.5 }), top = mat(f.c2, { r: 0.2 }), kick = mat('#2a2a2c', { r: 0.9 });
    box(g, w, 0.35, d - 0.2, 0, 0.175, -0.1, kick);
    box(g, w, h - 0.5, d - 0.1, 0, 0.35 + (h - 0.5) / 2, -0.05, cab);
    box(g, w + 0.05, 0.15, d + 0.05, 0, h - 0.075, 0, top);
    const n = Math.max(1, Math.round(w / 1.5)), dw = w / n, seam = mat(shade(f.c1, -0.12), { r: 0.6 }), hd = mat('#9a9ca0', { r: 0.3, m: 0.8 });
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5);
      box(g, dw - 0.05, h - 0.6, 0.02, x, 0.35 + (h - 0.5) / 2, d / 2 - 0.09, seam).material = cab;
      box(g, 0.5, 0.04, 0.05, x, h - 0.45, d / 2 - 0.05, hd);
      box(g, 0.012, h - 0.5, 0.03, -w / 2 + dw * (i + 1), 0.35 + (h - 0.5) / 2, d / 2 - 0.09, seam);
    }
  },
  upper(g, f) {
    const { w, d, h } = f, cab = mat(f.c1, { r: 0.5 }), hd = mat(f.c2, { r: 0.3, m: 0.7 }), seam = mat(shade(f.c1, -0.12));
    const y0 = 4.6;
    box(g, w, h, d, 0, y0 + h / 2, 0, cab);
    const n = Math.max(1, Math.round(w / 1.5)), dw = w / n;
    for (let i = 0; i < n; i++) {
      box(g, 0.04, 0.5, 0.05, -w / 2 + dw * (i + 0.5) + (i % 2 ? -1 : 1) * (dw / 2 - 0.2), y0 + 0.45, d / 2 + 0.02, hd);
      if (i) box(g, 0.012, h, 0.02, -w / 2 + dw * i, y0 + h / 2, d / 2, seam);
    }
  },
  island(g, f) {
    const { w, d, h } = f, cab = mat(f.c1, { r: 0.5 }), top = mat(f.c2, { r: 0.15 });
    box(g, w - 0.2, 0.35, d - 0.6, 0, 0.175, -0.2, mat('#2a2a2c'));
    box(g, w - 0.1, h - 0.5, d - 0.7, 0, 0.35 + (h - 0.5) / 2, -0.25, cab);
    box(g, w + 0.1, 0.15, d, 0, h - 0.075, 0, top);
  },
  fridge(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.25, m: 0.6 }), hd = mat(f.c2, { r: 0.2, m: 0.9 });
    rbox(g, w, h, d, 0.06, 0, h / 2, 0, body);
    box(g, 0.012, h * 0.62, 0.02, 0, h * 0.66, d / 2 + 0.005, mat('#555'));
    box(g, w - 0.04, 0.012, 0.02, 0, h * 0.34, d / 2 + 0.005, mat('#555'));
    box(g, 0.06, 1.6, 0.12, -0.15, h * 0.62, d / 2 + 0.08, hd); box(g, 0.06, 1.6, 0.12, 0.15, h * 0.62, d / 2 + 0.08, hd);
    box(g, 1.6, 0.06, 0.12, 0, h * 0.3, d / 2 + 0.08, hd);
  },
  stove(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.3, m: 0.6 }), top = mat(f.c2, { r: 0.15, m: 0.1 }), dark = mat('#1d1d1f', { r: 0.2 });
    box(g, w, h - 0.05, d, 0, (h - 0.05) / 2, 0, body);
    box(g, w, 0.05, d, 0, h - 0.025, 0, top);
    box(g, w - 0.4, 1.2, 0.03, 0, 1.2, d / 2 + 0.01, dark);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.3, 0.3, 0.01, sx * w * 0.22, h + 0.005, sz * d * 0.22, mat('#3a3a3c', { r: 0.4 }));
    box(g, w, 0.5, 0.2, 0, h + 0.25, -d / 2 + 0.1, body);
  },
  bathtub(g, f) {
    const { w, d, h } = f, tub = mat(f.c1, { r: 0.2 }), fau = mat(f.c2, { r: 0.2, m: 0.9 }), t = 0.25;
    box(g, w, 0.3, d, 0, 0.15, 0, tub);
    box(g, t, h, d, -w / 2 + t / 2, h / 2, 0, tub); box(g, t, h, d, w / 2 - t / 2, h / 2, 0, tub);
    box(g, w, h, t, 0, h / 2, -d / 2 + t / 2, tub); box(g, w, h, t, 0, h / 2, d / 2 - t / 2, tub);
    box(g, w - 2 * t, 0.02, d - 2 * t, 0, 0.62, 0, mat('#cfe3ea', { r: 0.05, op: 0.6 }));
    cyl(g, 0.05, 0.05, 0.6, -w / 2 + 0.4, h + 0.2, 0, fau, 10);
  },
  toilet(g, f) {
    const { w, d, h } = f, p = mat(f.c1, { r: 0.15 });
    rbox(g, w, 1.25, 0.65, 0.08, 0, h - 0.63, -d / 2 + 0.33, p);
    const bowl = cyl(g, w * 0.45, w * 0.3, 1.2, 0, 0.6, 0.15, p, 28); bowl.scale.z = 1.35;
    const seat = cyl(g, w * 0.47, w * 0.47, 0.08, 0, 1.24, 0.15, p, 28); seat.scale.z = 1.35;
    box(g, 0.25, 0.05, 0.05, w / 2 - 0.25, h - 0.3, -d / 2 + 0.67, mat(f.c2, { m: 0.9, r: 0.2 }));
  },
  vanity(g, f) {
    const { w, d, h } = f, cab = mat(f.c1, { r: 0.5 }), top = mat(f.c2, { r: 0.15 }), knob = mat('#c9a86a', { m: 0.8, r: 0.3 });
    box(g, w, h - 0.15, d - 0.1, 0, (h - 0.15) / 2, -0.05, cab);
    box(g, w + 0.05, 0.12, d, 0, h - 0.06, 0, top);
    const sink = cyl(g, 0.6, 0.45, 0.35, 0, h + 0.17, 0.05, mat('#fbfbfa', { r: 0.1 }), 28); sink.scale.z = 0.8;
    cyl(g, 0.04, 0.04, 0.45, 0, h + 0.22, -d / 2 + 0.25, mat('#c9cbce', { m: 0.9, r: 0.2 }), 10);
    drawers(g, w - 0.1, h - 0.3, d - 0.1, 1, 2, 0.05, cab, knob);
    box(g, w * 0.8, 2.6, 0.06, 0, h + 2.2, -d / 2 + 0.03, mat('#dfe8ec', { r: 0.02, m: 0.9 }));
  },
  washer(g, f) {
    const { w, d, h } = f, body = mat(f.c1, { r: 0.3 }), door = mat(f.c2, { r: 0.1, m: 0.3 });
    for (const sx of [-1, 1]) {
      rbox(g, w / 2 - 0.04, h, d, 0.05, sx * w / 4, h / 2, 0, body);
      const c = cyl(g, 0.65, 0.65, 0.06, sx * w / 4, h * 0.42, d / 2 + 0.02, door, 32); c.rotation.x = Math.PI / 2;
      box(g, w / 2 - 0.2, 0.3, 0.04, sx * w / 4, h - 0.3, d / 2 + 0.01, mat('#d8d8d6'));
    }
  },
};

export function furnitureDefaults(kind) {
  const c = CATALOG[kind];
  return { w: c.w, d: c.d, h: c.h, c1: c.c1, c2: c.c2 };
}

export function buildFurniture(f) {
  const def = CATALOG[f.kind] || CATALOG.chair;
  const spec = { w: f.w ?? def.w, d: f.d ?? def.d, h: f.h ?? def.h, c1: f.c1 ?? def.c1, c2: f.c2 ?? def.c2 };
  const g = new THREE.Group();
  (BUILD[f.kind] || BUILD.chair)(g, spec);
  return g;
}
