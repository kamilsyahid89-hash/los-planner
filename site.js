// Lowest flying height (above ground) that keeps a straight line of sight to a station, in every direction.
import { RE, dist, treeAdd } from './engine.js'
const DEG = 111195, rad = Math.PI / 180, rest = () => new Promise(r => setTimeout(r))
export const offset = (st, d, az) => ({ lat: st.lat + d * Math.cos(az * rad) / DEG, lon: st.lon + d * Math.sin(az * rad) / (DEG * Math.cos(st.lat * rad)) })

/* Walks outward along na directions and remembers the steepest obstacle so far (4/3 earth by default).
   hs: antenna heights above ground. alts: heights above ground to report, in metres.
   Returns the area share visible at each height, weighted by true area, for every antenna. */
export async function sweep(st, hs, R, alts, p, surf, { na = 1440, ds = 30, keep = false, tick, live } = {}) {
  const s0 = surf(st.lat, st.lon); if (!s0) return null
  const ns = Math.round(R / ds), kr = 2 * RE * p.k, H = hs.map(h => ({ ha: s0.g + h, seen: alts.map(() => 0), S: 0 })), agl = keep ? new Float32Array(na * ns).fill(NaN) : null, end = new Float32Array(na).fill(NaN); let all = 0, gap = 0
  const kx = 1 / (DEG * Math.cos(st.lat * rad))
  for (let a = 0; a < na; a++) {
    if (a % 120 === 0) { tick?.(a / na); await rest(); if (live && !live()) return null }
    const c = Math.cos(a / na * 2 * Math.PI) / DEG, s = Math.sin(a / na * 2 * Math.PI) * kx; for (const h of H) h.S = -Infinity
    for (let i = 1; i <= ns; i++) {
      const d = i * ds, q = surf(st.lat + c * d, st.lon + s * d); if (!q) { gap += d; continue }
      const drop = d * d / kr, top = q.g + (d > p.open ? treeAdd(q.c, p.trees) + (q.own ? 0 : p.err) : 0) - drop; all += d
      for (let k = 0; k < H.length; k++) { const h = H[k], v = Math.max(0, h.ha + h.S * d + drop - q.g); for (let j = 0; j < alts.length; j++) if (v <= alts[j]) h.seen[j] += d; if (!k) { if (keep) agl[a * ns + i - 1] = v; if (i === ns) end[a] = v } const m = (top - h.ha) / d; if (m > h.S) h.S = m }
    }
  }
  let w = -1; for (let a = 0; a < na; a++) if (end[a] >= 0 && (w < 0 || end[a] > end[w])) w = a
  return { g0: s0.g, pct: H.map(h => h.seen.map(v => all ? v / all * 100 : 0)), agl, na, ns, ds, R, gap: gap / (all + gap), worst: w < 0 ? null : { az: w / na * 360, agl: end[w] } }
}
// Ground and lowest flying height (both above sea level) along one direction
export function profile(st, h, R, az, p, surf, ds = 30) {
  const s0 = surf(st.lat, st.lon), ha = s0.g + h, kr = 2 * RE * p.k, o = []; let S = -Infinity
  for (let d = ds; d <= R + 1; d += ds) { const e = offset(st, d, az), q = surf(e.lat, e.lon); if (!q) continue; const drop = d * d / kr; o.push({ d, g: q.g, need: Math.max(q.g, ha + S * d + drop) }); S = Math.max(S, (q.g + (d > p.open ? treeAdd(q.c, p.trees) + (q.own ? 0 : p.err) : 0) - drop - ha) / d) }
  return o
}
// Border helpers work in metres around the station
const flat = (st, c) => [(c[0] - st.lon) * DEG * Math.cos(st.lat * rad), (c[1] - st.lat) * DEG]
export function borderCheck(st, q, lines) {
  const [bx, by] = flat(st, [q.lon, q.lat]), hits = []; let near = Infinity
  for (const L of lines) for (let i = 1; i < L.length; i++) { const [x1, y1] = flat(st, L[i - 1]), [x2, y2] = flat(st, L[i]), dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (!l2) continue
    const t = Math.max(0, Math.min(1, ((bx - x1) * dx + (by - y1) * dy) / l2)); near = Math.min(near, Math.hypot(x1 + t * dx - bx, y1 + t * dy - by))
    const den = bx * dy - by * dx; if (!den) continue; const u = (x1 * dy - y1 * dx) / den, v = (x1 * by - y1 * bx) / den; if (u > 0 && u < 1 && v >= 0 && v <= 1) { const x = u * bx, y = u * by; if (!hits.some(h => Math.hypot(h[0] - x, h[1] - y) < 40)) hits.push([x, y]) } }
  return { across: hits.length % 2 === 1, near }
}
// Best nearby high ground: the highest allowed point of each 300 m block, ranked by the area it can see.
// Points across the border or within 300 m of it are left out.
export async function highGround(st, h, R, search, alts, p, surf, lines, opt = {}) {
  const g0 = surf(st.lat, st.lon)?.g; if (g0 == null) return null
  const step = 60, n = Math.floor(search / step), cell = 5, best0 = new Map(), reach = search + 2000
  const segs = lines && lines.flatMap(L => L.slice(1).map((c, i) => [L[i], c])).filter(q => q.some(c => { const [x, y] = flat(st, c); return Math.hypot(x, y) < reach }))
  for (let j = -n; j <= n; j++) { if (opt.live && !opt.live()) return null; if (j % 20 === 0) await rest(); for (let i = -n; i <= n; i++) { if (i * i + j * j > n * n) continue; const q = { lat: st.lat + j * step / DEG, lon: st.lon + i * step / (DEG * Math.cos(st.lat * rad)) }, g = surf(q.lat, q.lon)?.g; if (!(g >= g0 + 20)) continue; const k = Math.floor(i / cell) + '/' + Math.floor(j / cell); if (best0.get(k)?.g >= g) continue; if (segs) { const b = borderCheck(st, q, segs); if (b.across || b.near < 300) continue } best0.set(k, { ...q, g }) } }
  const pick = [...best0.values()].sort((a, b) => b.g - a.g).slice(0, 30)
  let best = null; for (let i = 0; i < pick.length; i++) { opt.tick?.(i / pick.length); const r = await sweep(pick[i], [h], R, alts, p, surf, { na: 240, ds: 60, live: opt.live }); if (!r) { if (opt.live && !opt.live()) return null; continue } const score = r.pct[0].reduce((a, b) => a + b) / alts.length; if (!best || score > best.score) best = { ...pick[i], score } }
  return best && { ...best, d: dist(st, best) }
}
