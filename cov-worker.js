import { path } from './engine.js'
// Grid is n x n cells centred on the station; out x out result pixels.
onmessage = ({ data: { id, G, T, O, n, half, dLat, dLon, st, ha, alt, ref, g0, p, out } }) => {
  const lat0 = st.lat + dLat, lon0 = st.lon - dLon, kY = n / (2 * dLat), kX = n / (2 * dLon)
  const surf = (la, lo) => { const i = Math.min(n - 1, Math.max(0, (lo - lon0) * kX | 0)), j = Math.min(n - 1, Math.max(0, (lat0 - la) * kY | 0)), g = G[j * n + i]; return g < -1e4 ? null : { g, c: T[j * n + i], own: O[j * n + i] === 1 } }
  const px = new Uint8ClampedArray(out * out * 4), col = { ok: [22, 104, 184, 105], mid: [243, 189, 29, 130], bad: [16, 32, 42, 150] }; let seen = 0, all = 0
  for (let j = 0; j < out; j++) for (let i = 0; i < out; i++) {
    const v = 1 - (j + .5) / out * 2, u = (i + .5) / out * 2 - 1; if (u * u + v * v > 1) continue
    const pt = { lat: st.lat + v * dLat, lon: st.lon + u * dLon }, s = surf(pt.lat, pt.lon); if (!s) continue
    const hb = ref === 'msl' ? alt : (ref === 'ato' ? g0 : s.g) + alt, r = hb < s.g ? { status: 'bad' } : path(st, ha, pt, hb, p, surf); if (r.status === 'gap') continue
    all++; if (r.status !== 'bad') seen++; px.set(col[r.status], (j * out + i) * 4)
  }
  postMessage({ id, px, out, pct: all ? seen / all * 100 : 0, all }, [px.buffer])
}
