// Plan geometry helpers. Plan coordinates are image pixels (x right, y down).

export function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function area(pts) { return Math.abs(signedArea(pts)); }

export function centroid(pts) {
  const A = signedArea(pts);
  if (Math.abs(A) < 1e-6) {
    const s = pts.reduce((m, p) => ({ x: m.x + p.x, y: m.y + p.y }), { x: 0, y: 0 });
    return { x: s.x / pts.length, y: s.y / pts.length };
  }
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}

export function pointInPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1 };
}

// Edge info for edge i of a polygon, with interior normal.
export function edgeInfo(pts, i) {
  const a = pts[i], b = pts[(i + 1) % pts.length];
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
  const dx = (b.x - a.x) / L, dy = (b.y - a.y) / L;
  const sg = signedArea(pts) >= 0 ? 1 : -1;
  return { a, b, L, dx, dy, nx: -dy * sg, ny: dx * sg };
}

export function projectOnSegment(p, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const L2 = vx * vx + vy * vy || 1e-9;
  let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2;
  const tc = Math.max(0, Math.min(1, t));
  const x = a.x + vx * tc, y = a.y + vy * tc;
  return { t, tc, x, y, dist: Math.hypot(p.x - x, p.y - y) };
}

// Find nearest room edge to point p (plan px). Returns null if farther than maxDist.
export function nearestEdge(rooms, p, maxDist) {
  let best = null;
  for (const r of rooms) {
    for (let i = 0; i < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length];
      const pr = projectOnSegment(p, a, b);
      if (pr.dist <= maxDist && (!best || pr.dist < best.dist)) best = { room: r, i, ...pr };
    }
  }
  return best;
}

// All room edges an opening sits on (both sides of a shared wall). tol in px.
export function matchOpening(rooms, o, tol) {
  const out = [];
  for (const r of rooms) {
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeInfo(r.pts, i);
      const s = (o.x - e.a.x) * e.dx + (o.y - e.a.y) * e.dy;
      if (s < -tol * 0.25 || s > e.L + tol * 0.25) continue;
      const px = e.a.x + e.dx * s, py = e.a.y + e.dy * s;
      const dist = Math.hypot(o.x - px, o.y - py);
      if (dist <= tol) out.push({ room: r, i, s, dist, e });
    }
  }
  out.sort((m1, m2) => m1.dist - m2.dist);
  // Keep one edge per room (closest) and require roughly parallel to the primary edge.
  const seen = new Set(), res = [];
  for (const m of out) {
    if (seen.has(m.room.id)) continue;
    if (res.length && Math.abs(m.e.dx * res[0].e.dx + m.e.dy * res[0].e.dy) < 0.9) continue;
    seen.add(m.room.id); res.push(m);
  }
  return res;
}

// Inset polygon given as [[x,y],...] by t (positive = inward). Mitered corners.
export function insetPolygon(P, t) {
  const n = P.length;
  let A = 0;
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
  const sg = A >= 0 ? 1 : -1;
  const lines = P.map((a, i) => {
    const b = P[(i + 1) % n];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const nx = -dy * sg, ny = dx * sg;
    return { px: a[0] + nx * t, py: a[1] + ny * t, dx, dy, nx, ny };
  });
  return P.map((p, i) => {
    const l1 = lines[(i - 1 + n) % n], l2 = lines[i];
    const cr = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(cr) < 1e-4) return [p[0] + l2.nx * t, p[1] + l2.ny * t];
    const wx = l2.px - l1.px, wy = l2.py - l1.py;
    const u = (wx * l2.dy - wy * l2.dx) / cr;
    let x = l1.px + l1.dx * u, y = l1.py + l1.dy * u;
    const dd = Math.hypot(x - p[0], y - p[1]), lim = Math.abs(t) * 4;
    if (dd > lim) { x = p[0] + ((x - p[0]) / dd) * lim; y = p[1] + ((y - p[1]) / dd) * lim; }
    return [x, y];
  });
}

// ---------- units (imperial feet/inches or metric). Internally everything is feet.
let UNITS = 'imperial';
try { UNITS = localStorage.getItem('floorplan-studio-v1:units') || (/^en-(US|LR|MM)$/i.test(navigator.language || 'en-US') ? 'imperial' : 'metric'); } catch (e) { /* ignore */ }
export function units() { return UNITS; }
export function setUnits(u) { UNITS = u === 'metric' ? 'metric' : 'imperial'; try { localStorage.setItem('floorplan-studio-v1:units', UNITS); } catch (e) { /* ignore */ } }
export const isMetric = () => UNITS === 'metric';

// Format a length given in feet.
export function fmtFt(ft) {
  if (!isFinite(ft)) return '';
  if (isMetric()) {
    const cm = ft * 30.48;
    return cm >= 100 ? `${(cm / 100).toFixed(2)} m` : `${Math.round(cm)} cm`;
  }
  let inches = Math.round(ft * 12);
  const f = Math.floor(inches / 12), i = inches - f * 12;
  return i ? `${f}' ${i}"` : `${f}'`;
}
export const fmtLen = fmtFt;
// Format an area given in square feet.
export function fmtArea(sqft) {
  return isMetric() ? `${(sqft * 0.092903).toFixed(1)} m²` : `${Math.round(sqft)} sq ft`;
}

// Parse "12'6\"", "12 6", "12.5", "150in", "3.5m", "350cm" into feet.
export function parseLength(str) {
  if (str == null) return NaN;
  let s = String(str).trim().toLowerCase().replace(/,/g, '.');
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(mm|cm|m)$/);
  if (m) { const v = parseFloat(m[1]); return (m[2] === 'mm' ? v / 1000 : m[2] === 'cm' ? v / 100 : v) / 0.3048; }
  s = s.replace(/feet|foot|ft/g, "'").replace(/inches|inch|in/g, '"').replace(/[\u2019\u2032]/g, "'").replace(/[\u201d\u2033]/g, '"');
  m = s.match(/^(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*"?)?$/);
  if (m) return parseFloat(m[1]) + (m[2] ? parseFloat(m[2]) / 12 : 0);
  m = s.match(/^(\d+(?:\.\d+)?)\s*"$/);
  if (m) return parseFloat(m[1]) / 12;
  m = s.match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)$/);
  if (m) return parseFloat(m[1]) + parseFloat(m[2]) / 12;
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return isMetric() ? parseFloat(m[1]) / 0.3048 : parseFloat(m[1]); // bare number: meters or feet
  return NaN;
}
