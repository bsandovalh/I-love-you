// Click-inside-a-room auto tracing for floor plan screenshots.
// Dark pixels are treated as walls, small gaps (door openings) are closed by
// dilating the walls, then the clicked region is flood filled, outlined,
// simplified and squared up.
import { insetPolygon } from './geom.js';

export function autoTrace(img, imgW, imgH, px, py, opts = {}) {
  const threshold = opts.threshold ?? 150; // luminance below = wall
  const gapFt = opts.gapFt ?? 1.5;         // close openings up to about 2x this
  const scale = opts.scale;                // plan px per foot
  const maxSide = 1600;
  const k = Math.min(1, maxSide / Math.max(imgW, imgH));
  const W = Math.max(1, Math.round(imgW * k)), H = Math.max(1, Math.round(imgH * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.drawImage(img, 0, 0, W, H);
  const data = g.getImageData(0, 0, W, H).data;

  const wall = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
    wall[i] = lum < threshold ? 1 : 0;
  }
  const rad = Math.max(1, Math.round(gapFt * scale * k));
  // Remove thin strokes (door swing arcs, text, dimension lines) but keep thick walls:
  // erode by e, then dilate by e + rad (a morphological opening followed by the gap closing).
  let base = wall, e = 0;
  if (opts.ignoreThin !== false) {
    const wallPx = (opts.wallFt ?? 0.4) * scale * k;
    e = Math.max(1, Math.min(3, Math.floor(wallPx * 0.25)));
    base = erode(wall, W, H, e);
    if (!base.some(v => v)) { base = wall; e = 0; }
  }
  const dil = dilate(base, W, H, rad + e);

  let sx = Math.round(px * k), sy = Math.round(py * k);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return { error: 'Click inside the floor plan image.' };
  if (dil[sy * W + sx]) {
    // Clicked on a label or furniture symbol: look for the nearest open floor nearby.
    let found = null;
    const R = rad * 3;
    for (let r = 1; r <= R && !found; r++) {
      for (let a = 0; a < 32 && !found; a++) {
        const x = Math.round(sx + Math.cos((a / 32) * Math.PI * 2) * r), y = Math.round(sy + Math.sin((a / 32) * Math.PI * 2) * r);
        if (x >= 0 && y >= 0 && x < W && y < H && !dil[y * W + x]) found = [x, y];
      }
    }
    if (!found) return { error: 'That spot looks like a wall. Click an empty part of the room.' };
    [sx, sy] = found;
  }

  const region = new Uint8Array(W * H);
  const stack = [sy * W + sx];
  region[sy * W + sx] = 1;
  let count = 0, touches = false;
  while (stack.length) {
    const i = stack.pop(); count++;
    const x = i % W, y = (i / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touches = true;
    if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W);
  }
  function push(j) { if (!region[j] && !dil[j]) { region[j] = 1; stack.push(j); } }
  if (touches || count > W * H * 0.45) return { error: 'The fill leaked outside the room (an opening is too wide). Increase "Gap closing" or draw this room by hand.' };
  if (count < 30) return { error: 'Area too small. Click in the middle of the room.' };

  let pts = mooreTrace(region, W, H);
  if (pts.length < 4) return { error: 'Could not find the room outline.' };
  pts = simplify(pts, Math.max(1.5, rad * 0.6));
  pts = squareUp(pts);
  pts = dedupe(pts);
  if (pts.length < 3) return { error: 'Could not find the room outline.' };
  // Grow back out by the dilation radius so the outline sits on the wall line.
  const grown = insetPolygon(pts.map(p => [p.x, p.y]), -rad);
  const out = grown.map(([x, y]) => ({ x: x / k, y: y / k }));
  return { pts: out };
}

function dilate(src, W, H, r) {
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    let run = -1e9;
    for (let x = 0; x < W; x++) { if (src[y * W + x]) run = x; if (x - run <= r) tmp[y * W + x] = 1; }
    run = 1e9;
    for (let x = W - 1; x >= 0; x--) { if (src[y * W + x]) run = x; if (run - x <= r) tmp[y * W + x] = 1; }
  }
  for (let x = 0; x < W; x++) {
    let run = -1e9;
    for (let y = 0; y < H; y++) { if (tmp[y * W + x]) run = y; if (y - run <= r) out[y * W + x] = 1; }
    run = 1e9;
    for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x]) run = y; if (run - y <= r) out[y * W + x] = 1; }
  }
  return out;
}

function erode(src, W, H, r) {
  const inv = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) inv[i] = src[i] ? 0 : 1;
  const d = dilate(inv, W, H, r);
  for (let i = 0; i < W * H; i++) d[i] = d[i] ? 0 : 1;
  return d;
}

function mooreTrace(region, W, H) {
  let start = -1;
  for (let i = 0; i < W * H; i++) if (region[i]) { start = i; break; }
  if (start < 0) return [];
  const dirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const idx = (dx, dy) => dirs.findIndex(d => d[0] === dx && d[1] === dy);
  const fg = (x, y) => x >= 0 && y >= 0 && x < W && y < H && region[y * W + x];
  const sx = start % W, sy = (start / W) | 0;
  let cx = sx, cy = sy, b = 0; // backtrack: west of start is background
  const pts = [{ x: cx, y: cy }];
  const limit = W * H * 4;
  for (let it = 0; it < limit; it++) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const di = (b + k) % 8, nx = cx + dirs[di][0], ny = cy + dirs[di][1];
      if (fg(nx, ny)) {
        const pd = (b + k - 1) % 8;
        const bx = cx + dirs[pd][0], by = cy + dirs[pd][1];
        cx = nx; cy = ny; b = idx(bx - cx, by - cy);
        found = true; break;
      }
    }
    if (!found) break;
    if (cx === sx && cy === sy) break;
    pts.push({ x: cx, y: cy });
  }
  return pts;
}

function simplify(pts, eps) {
  // Douglas-Peucker on a closed loop: split at the two farthest points.
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y); if (d > fd) { fd = d; far = i; } }
  const a = dp(pts.slice(0, far + 1), eps), b = dp(pts.slice(far).concat([pts[0]]), eps);
  return a.slice(0, -1).concat(b.slice(0, -1));
}
function dp(pts, eps) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let idx = -1, md = -1;
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b.x - a.x) * (a.y - pts[i].y) - (a.x - pts[i].x) * (b.y - a.y)) / L;
    if (d > md) { md = d; idx = i; }
  }
  if (md <= eps) return [a, b];
  const l = dp(pts.slice(0, idx + 1), eps), r = dp(pts.slice(idx), eps);
  return l.slice(0, -1).concat(r);
}
function squareUp(pts) {
  const n = pts.length, out = pts.map(p => ({ x: p.x, y: p.y }));
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dy) <= Math.abs(dx) * 0.18) { const m = (a.y + b.y) / 2; out[i].y = m; out[(i + 1) % n].y = m; }
    else if (Math.abs(dx) <= Math.abs(dy) * 0.18) { const m = (a.x + b.x) / 2; out[i].x = m; out[(i + 1) % n].x = m; }
  }
  return out;
}
function dedupe(pts) {
  let out = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1; });
  // drop collinear points
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], p = out[i], b = out[(i + 1) % out.length];
      const cr = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
      if (Math.abs(cr) < 1e-6 * (1 + Math.hypot(b.x - a.x, b.y - a.y) ** 2) || Math.abs(cr) < 0.5) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}
