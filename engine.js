// Pure radio line-of-sight maths. No page or network access, so it can be tested alone and used in a worker.
export const RE = 6371008.8, C = 299.792458
const rad = Math.PI / 180
export const dist = (a, b) => { const p = (b.lat - a.lat) * rad, q = (b.lon - a.lon) * rad, s = Math.sin(p / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(q / 2) ** 2; return 2 * RE * Math.asin(Math.min(1, Math.sqrt(s))) }
export const bearing = (a, b) => { const q = (b.lon - a.lon) * rad, y = Math.sin(q) * Math.cos(b.lat * rad), x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(q); return (Math.atan2(y, x) / rad + 360) % 360 }
export const lerp = (a, b, t) => ({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t })
// ITU-R P.526 single knife edge
export const knife = v => v <= -0.78 ? 0 : 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1)
// Part of the mapped tree height added on top of the radar surface
export const treeAdd = (c, mode) => mode === 'full' ? c : mode === 'none' ? 0 : c / 2

/* Path from the station antenna (ha, m above sea level) to a point (hb).
   surf(lat, lon) -> {g: ground, c: mapped tree height}. All lengths in metres. */
export function path(st, ha, pt, hb, p, surf, keep) {
  const d = Math.max(1, dist(st, pt)), n = Math.max(40, Math.min(1600, Math.ceil(d / 25))), lam = C / p.freq, kr = 2 * RE * p.k
  let mr = Infinity, mc = Infinity, wi = 1, ci = 1, hi = 1, needB = -Infinity, needA = -Infinity, st1 = -Infinity, sr1 = -Infinity, vmax = -Infinity, gap = false
  const P = keep ? [] : null
  for (let i = 0; i <= n; i++) {
    const t = i / n, d1 = d * t, d2 = d - d1, s = surf(st.lat + (pt.lat - st.lat) * t, st.lon + (pt.lon - st.lon) * t)
    if (!s) { gap = true; if (keep) P.push({ t, d1, gap: true }); continue }
    const tr = d1 > p.open && d2 > 60 ? treeAdd(s.c, p.trees) : 0, bul = d1 * d2 / kr, err = d1 > p.open && !s.own ? p.err : 0, top = s.g + tr + err + bul
    const los = ha + (hb - ha) * t, c = los - top, F1 = Math.sqrt(lam * d1 * d2 / d)
    if (keep) P.push({ t, d1, g: s.g, tr, err, bul, los, c, F1 })
    if (i && i < n) {
      const q = c / F1; if (q < mr) { mr = q; wi = i } if (c < mc) { mc = c; ci = i }
      needB = Math.max(needB, (top + 0.6 * F1 - ha * (1 - t)) / t); needA = Math.max(needA, (top + 0.6 * F1 - hb * t) / (1 - t))
      const sl = (top - ha) / d1; if (sl > st1) { st1 = sl; hi = i }  sr1 = Math.max(sr1, (top - hb) / d2); vmax = Math.max(vmax, -Math.SQRT2 * q)
    }
  }
  // Bullington construction (ITU-R P.526) merges several ridges into one equivalent edge
  let v = vmax
  if (mc < 0) { const db = Math.max(1, Math.min(d - 1, (hb - ha + sr1 * d) / (st1 + sr1))), h = ha + st1 * db - (ha * (d - db) + hb * db) / d; v = h * Math.sqrt(2 * d / (lam * db * (d - db))) }
  const J = Number.isFinite(v) ? knife(v) : 0, loss = J + (1 - Math.exp(-J / 6)) * (10 + 0.02 * d / 1000)
  const slant = Math.hypot(d, hb - ha), fspl = 32.44 + 20 * Math.log10(slant / 1000) + 20 * Math.log10(p.freq)
  const rx = p.model === 'budget' ? p.ptx + p.gst + p.guav - p.cable - fspl - loss : null
  const m = p.model === 'budget' ? rx - p.sens : 20 * Math.log10(p.range * 1000 / slant) - loss
  const status = gap ? 'gap' : mc < 0 || m < 0 ? 'bad' : mr < 0.6 || m < p.margin ? 'mid' : 'ok'
  return { d, slant, n, P, mr, mc, wi, ci, hi, needB, needA, loss, fspl, rx, m, status, gap, tilt: Math.atan2(hb - ha - d * d / kr, d) / rad }
}

/* Whole route. wps: [{lat, lon, alt}]; ref: msl | ato | agl (agl follows the ground between waypoints). */
export function route(plan, p, surf, count = 260) {
  const st = plan.station, s0 = surf(st.lat, st.lon), W = plan.wps
  if (!s0) return { missing: true, S: [], len: 0 }
  if (!W.length) return { S: [], len: 0, cum: [0], ha: s0.g + st.h, g0: s0.g, missing: false }
  const ha = s0.g + st.h, cum = [0]; for (let i = 1; i < W.length; i++) cum.push(cum[i - 1] + dist(W[i - 1], W[i]))
  const len = cum[cum.length - 1] || 0, ds = new Set(cum); if (len) for (let i = 0; i <= count; i++) ds.add(len * i / count)
  const at = s => { let i = 0; while (i < W.length - 2 && s > cum[i + 1]) i++; const L = (cum[i + 1] ?? 0) - cum[i], t = L > 0 ? Math.min(1, (s - cum[i]) / L) : 0, a = W[i], b = W[i + 1] || a, q = lerp(a, b, t), g = surf(q.lat, q.lon); if (!g) return { ...q, s, leg: i, gap: true }
    const alt = a.alt + (b.alt - a.alt) * t, h = plan.ref === 'msl' ? alt : (plan.ref === 'ato' ? s0.g : g.g) + alt; return { ...q, s, leg: i, alt, h, g: g.g, tree: treeAdd(g.c, p.trees) } }
  const S = [...ds].sort((a, b) => a - b).map(s => { const q = at(s); if (q.gap) return { ...q, status: 'gap' }; const r = path(st, ha, q, q.h, p, surf); return { ...q, status: q.h < q.g ? 'bad' : r.status, need: r.needB, m: r.m, loss: r.loss, mr: r.mr, mc: r.mc, hd: r.d * r.hi / r.n, d: r.d, agl: q.h - q.g, over: q.h - q.g - q.tree } })
  return { S, len, cum, ha, g0: s0.g, at, missing: S.some(q => q.status === 'gap') }
}
// Join neighbouring samples of the same status into stretches
export function stretches(S) { const o = []; for (let i = 0; i < S.length; i++) { const q = S[i], l = o[o.length - 1]; if (l && l.status === q.status) { l.to = q.s; l.pts.push(q) } else { if (l) { l.to = q.s; l.pts.push(q) } o.push({ status: q.status, from: q.s, to: q.s, pts: [q] }) } } return o }
// Lowest waypoint altitudes that keep every leg above the clear-path floor
export function raise(plan, r) { const base = q => plan.ref === 'msl' ? 0 : plan.ref === 'ato' ? r.g0 : q.g, need = plan.wps.map(w => w.alt); for (const q of r.S) if (Number.isFinite(q.need)) { const v = Math.ceil((q.need - base(q)) / 5) * 5; for (const i of [q.leg, q.leg + 1]) if (i in need) need[i] = Math.max(need[i], v) } return need }

/* Straight flight home from every route sample at one fixed height.
   Each sample gets back: need (lowest safe height above sea level, clear metres over ground, trees and allowance),
   the obstacle that sets it, and the lowest ground passed. The last `near` metres are left out because the UAV descends there. */
export function returns(r, st, p, surf, clear, near = 300) {
  return r.S.filter(q => q.status !== 'gap').map(q => {
    const d = dist(st, q), n = Math.max(1, Math.ceil(d / 20)), o = { s: q.s, d, need: -Infinity, gmin: Infinity, gap: false }
    for (let i = 0; i <= n; i++) { const t = i / n; if (d * t < near) continue; const a = lerp(st, q, t), g = surf(a.lat, a.lon); if (!g) { o.gap = true; continue }
      const top = g.g + treeAdd(g.c, p.trees) + (g.own ? 0 : p.err) + clear; if (top > o.need) { o.need = top; o.at = { ...a, d: d * t } } o.gmin = Math.min(o.gmin, g.g) }
    return o }) }
