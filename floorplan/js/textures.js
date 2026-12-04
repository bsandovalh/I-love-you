// Procedural, tileable floor textures drawn on canvas.
import * as THREE from 'three';

const cache = new Map();

function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb(a) { return `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`; }
function rgba(a, al) { return `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`; }
function shadeA(c, f) { return c.map(v => (f >= 0 ? v + (255 - v) * f : v * (1 + f))); }
function mixA(a, b, t) { return a.map((v, i) => v + (b[i] - v) * t); }

function canvas(S) { const c = document.createElement('canvas'); c.width = c.height = S; return c; }

// Draw fn(g) at the 9 wrapped offsets so the result tiles seamlessly.
function wrapped(g, S, fn) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); fn(g); g.restore(); } }

function speckle(g, S, r, n, c, amp, size = 1) {
  for (let i = 0; i < n; i++) {
    const f = (r() - 0.5) * 2 * amp;
    g.fillStyle = rgba(shadeA(c, f), 0.5 + r() * 0.5);
    g.fillRect(r() * S, r() * S, size, size);
  }
}

function plank(g, x, y, len, wid, horiz, base, dark, r) {
  // A single wood plank with grain running along its length.
  const v = (r() - 0.5) * 0.16;
  const col = shadeA(mixA(base, dark, r() * 0.35), v);
  g.save();
  if (!horiz) { g.translate(x + wid, y); g.rotate(Math.PI / 2); x = 0; y = 0; } else { g.translate(x, y); x = 0; y = 0; }
  const grd = g.createLinearGradient(0, 0, len, 0);
  grd.addColorStop(0, rgb(shadeA(col, 0.04))); grd.addColorStop(0.5, rgb(col)); grd.addColorStop(1, rgb(shadeA(col, -0.05)));
  g.fillStyle = grd; g.fillRect(0, 0, len, wid);
  const lines = 5 + ((r() * 7) | 0);
  for (let k = 0; k < lines; k++) {
    g.strokeStyle = rgba(dark, 0.12 + r() * 0.22); g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath();
    const yy = r() * wid, amp = r() * wid * 0.12, ph = r() * 6, fr = 1 + r() * 3;
    for (let s = 0; s <= 24; s++) { const xx = (s / 24) * len; const py = yy + Math.sin(ph + (s / 24) * fr * Math.PI) * amp; s ? g.lineTo(xx, py) : g.moveTo(xx, py); }
    g.stroke();
  }
  if (r() < 0.25) { // knot
    g.fillStyle = rgba(dark, 0.35); g.beginPath();
    g.ellipse(r() * len, wid * (0.3 + r() * 0.4), wid * 0.12, wid * 0.07, 0, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.38)'; g.lineWidth = 1.4; g.strokeRect(0.5, 0.5, len - 1, wid - 1);
  g.restore();
}

function wood(f) {
  const S = 1024, unit = 8, r = rng(11);
  const c = canvas(S), g = c.getContext('2d');
  const base = hex2rgb(f.c1), dark = hex2rgb(f.c2);
  const pw = Math.max(0.15, f.size || 0.46);
  const rows = Math.max(1, Math.round(unit / pw)), rh = S / rows;
  g.fillStyle = rgb(dark); g.fillRect(0, 0, S, S);
  for (let i = 0; i < rows; i++) {
    const start = r() * S; let x = start;
    while (x < start + S - 1) {
      let len = (0.22 + r() * 0.4) * S;
      if (start + S - (x + len) < 0.12 * S) len = start + S - x;
      const seed = (r() * 1e9) | 0;
      for (const off of [0, -S]) plank(g, x + off, i * rh, len, rh, true, base, dark, rng(seed));
      x += len;
    }
  }
  return { canvas: c, unit, roughness: 0.55 };
}

function herringbone(f) {
  const S = 1024, r = rng(5);
  const c = canvas(S), g = c.getContext('2d');
  const base = hex2rgb(f.c1), dark = hex2rgb(f.c2);
  const k = 4, w = Math.max(0.15, f.size || 0.33); // plank length = k * width
  const unit = 2 * k * w; // texture covers 2L x 2L feet
  const px = S / (2 * k); // one plank width in px
  g.fillStyle = rgb(dark); g.fillRect(0, 0, S, S);
  for (let m = -6; m <= 6; m++) for (let n = -4 * k; n <= 4 * k; n++) {
    const ox = m * k, oy = -m * k;
    const H = [n + ox, n + oy, k, 1], V = [n + k + ox, n + 1 - k + oy, 1, k];
    for (const [x, y, wq, hq] of [H, V]) {
      if (x * px > S || y * px > S || (x + wq) * px < 0 || (y + hq) * px < 0) continue;
      const seed = (((x % (2 * k)) + 2 * k) * 977 + ((y % (2 * k)) + 2 * k) * 131 + (wq > hq ? 7 : 3)) | 0;
      const rr = rng(seed); // seed depends only on position modulo the period, so it tiles
      if (wq > hq) plank(g, x * px, y * px, wq * px, hq * px, true, base, dark, rr);
      else plank(g, x * px, y * px, hq * px, wq * px, false, base, dark, rr);
    }
  }
  void r;
  return { canvas: c, unit, roughness: 0.55 };
}

function carpet(f) {
  const S = 512, unit = 2, r = rng(3);
  const c = canvas(S), g = c.getContext('2d');
  const base = hex2rgb(f.c1), fleck = hex2rgb(f.c2);
  g.fillStyle = rgb(base); g.fillRect(0, 0, S, S);
  wrapped(g, S, gg => {
    const rr = rng(99);
    for (let i = 0; i < 40; i++) {
      const x = rr() * S, y = rr() * S, rad = 30 + rr() * 80;
      const grd = gg.createRadialGradient(x, y, 0, x, y, rad);
      const col = shadeA(base, (rr() - 0.5) * 0.12);
      grd.addColorStop(0, rgba(col, 0.5)); grd.addColorStop(1, rgba(col, 0));
      gg.fillStyle = grd; gg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  speckle(g, S, r, 70000, base, 0.22, 1);
  speckle(g, S, r, 9000, fleck, 0.08, 1.5);
  return { canvas: c, unit, roughness: 1 };
}

function tile(f, checker) {
  const S = 512, r = rng(17);
  const c = canvas(S), g = c.getContext('2d');
  const ts = Math.max(0.1, f.size || 1), unit = ts * 2, cell = S / 2;
  const grout = Math.max(2, Math.min(10, (cell * 0.021) / ts));
  const a = hex2rgb(f.c1), b = hex2rgb(f.c2);
  g.fillStyle = checker ? '#d9d6cf' : rgb(b); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const base = checker ? ((i + j) % 2 ? b : a) : a;
    const col = shadeA(base, (r() - 0.5) * 0.06);
    const x = i * cell + grout / 2, y = j * cell + grout / 2, s = cell - grout;
    g.fillStyle = rgb(col); g.fillRect(x, y, s, s);
    const grd = g.createLinearGradient(x, y, x + s, y + s);
    grd.addColorStop(0, 'rgba(255,255,255,0.07)'); grd.addColorStop(1, 'rgba(0,0,0,0.05)');
    g.fillStyle = grd; g.fillRect(x, y, s, s);
    g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
    speckle(g, S, r, 2500, col, 0.05, 1.5);
    g.restore();
  }
  return { canvas: c, unit, roughness: 0.22 };
}

function marble(f) {
  const S = 1024, unit = 6, r = rng(23);
  const c = canvas(S), g = c.getContext('2d');
  const base = hex2rgb(f.c1), vein = hex2rgb(f.c2);
  g.fillStyle = rgb(base); g.fillRect(0, 0, S, S);
  wrapped(g, S, gg => {
    const rr = rng(41);
    for (let i = 0; i < 60; i++) {
      const x = rr() * S, y = rr() * S, rad = 60 + rr() * 200;
      const grd = gg.createRadialGradient(x, y, 0, x, y, rad);
      const col = mixA(base, vein, rr() * 0.25);
      grd.addColorStop(0, rgba(col, 0.25)); grd.addColorStop(1, rgba(col, 0));
      gg.fillStyle = grd; gg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let v = 0; v < 9; v++) {
      let x = rr() * S, y = rr() * S, ang = rr() * Math.PI * 2;
      const w = 0.6 + rr() * 2.4, al = 0.25 + rr() * 0.45;
      gg.strokeStyle = rgba(vein, al); gg.lineWidth = w; gg.beginPath(); gg.moveTo(x, y);
      for (let s = 0; s < 70; s++) {
        ang += (rr() - 0.5) * 0.7; x += Math.cos(ang) * 12; y += Math.sin(ang) * 12; gg.lineTo(x, y);
        if (rr() < 0.04) { gg.stroke(); gg.lineWidth = Math.max(0.4, gg.lineWidth * 0.6); gg.beginPath(); gg.moveTo(x, y); }
      }
      gg.stroke();
    }
  });
  // subtle slab seams
  const slab = Math.max(0.5, f.size || 2), n = Math.max(1, Math.round(unit / slab));
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1.5;
  for (let i = 0; i <= n; i++) { const p = (i / n) * S; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); }
  void r;
  return { canvas: c, unit, roughness: 0.12 };
}

function concrete(f) {
  const S = 512, unit = 8, r = rng(31);
  const c = canvas(S), g = c.getContext('2d');
  const base = hex2rgb(f.c1), mott = hex2rgb(f.c2);
  g.fillStyle = rgb(base); g.fillRect(0, 0, S, S);
  wrapped(g, S, gg => {
    const rr = rng(77);
    for (let i = 0; i < 90; i++) {
      const x = rr() * S, y = rr() * S, rad = 20 + rr() * 110;
      const grd = gg.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, rgba(mott, 0.18 * rr())); grd.addColorStop(1, rgba(mott, 0));
      gg.fillStyle = grd; gg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  speckle(g, S, r, 20000, base, 0.12, 1);
  return { canvas: c, unit, roughness: 0.45 };
}

export function floorTexture(floor, maxAniso = 8) {
  const key = JSON.stringify([floor.type, floor.c1, floor.c2, floor.size, floor.dir]);
  if (cache.has(key)) return cache.get(key);
  let res;
  switch (floor.type) {
    case 'carpet': res = carpet(floor); break;
    case 'tile': res = tile(floor, false); break;
    case 'checker': res = tile(floor, true); break;
    case 'marble': res = marble(floor); break;
    case 'concrete': res = concrete(floor); break;
    case 'herringbone': res = herringbone(floor); break;
    default: res = wood(floor);
  }
  const tex = new THREE.CanvasTexture(res.canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.repeat.set(1 / res.unit, 1 / res.unit);
  if (floor.dir === 90) tex.rotation = Math.PI / 2;
  const out = { map: tex, roughness: res.roughness, canvas: res.canvas };
  if (cache.size > 60) { const k = cache.keys().next().value; cache.get(k).map.dispose(); cache.delete(k); }
  cache.set(key, out);
  return out;
}

// Small swatch preview (for the 2D plan) as a CanvasPattern-friendly canvas.
export function floorSwatch(floor) { return floorTexture(floor).canvas; }
