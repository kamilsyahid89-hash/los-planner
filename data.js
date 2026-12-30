// Elevation, tree height, survey files and offline storage.
import { dist } from './engine.js'
export const Z = 12, N = 512, OFF = 'los-offline', RUN = 'los-tiles'
const DEM = 'https://tiles.mapterhorn.com', CHM = 'https://data.source.coop/tge-labs/meta-chm-v2/chm/', OFM = 'https://tiles.openfreemap.org', W = 4096 * N
export const demUrl = (x, y, z = Z) => `${DEM}/${z}/${x}/${y}.webp`, canKey = (x, y) => new URL(`_canopy/${x}/${y}`, location.origin).href
// Map tiles carry a data version in their address; drop it so saved areas keep working after an update (same rule in sw.js)
export const keyOf = u => u.replace(/(openfreemap\.org\/planet)\/[^/]+\/(\d+\/\d+\/\d+)/, '$1/$2')
const gx = lon => (lon + 180) / 360 * W - .5, gy = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * W - .5
const latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / W))) * 180 / Math.PI
export const tileOf = (lat, lon) => [Math.floor((gx(lon) + .5) / N), Math.floor((gy(lat) + .5) / N)]
const mem = new Map(), tif = new Map(); export const surveys = []; let last = null
const hit = async k => { if (!self.caches) return null; for (const n of [OFF, RUN]) { const r = await (await caches.open(n)).match(k); if (r) return r } return null }
const cv = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d', { willReadFrequently: true })
async function decode(blob) { const b = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); cv.clearRect(0, 0, N, N); cv.drawImage(b, 0, 0); b.close(); const d = cv.getImageData(0, 0, N, N).data, h = new Uint16Array(N * N); for (let i = 0, j = 0; i < h.length; i++, j += 4) h[i] = Math.max(0, Math.min(65535, (d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768 + 500) * 10)); return h }
async function getDem(x, y) { const u = demUrl(x, y); let r = await hit(u); r ||= await fetch(u); if (r.status === 404) return new Uint16Array(N * N).fill(5000); if (!r.ok) throw Error('Elevation server answered ' + r.status); return decode(await r.blob()) }
const qk = (x, y, z) => { let s = ''; for (let i = z - 1; i >= 0; i--) s += (x >> i & 1) | (y >> i & 1) << 1; return s }
async function getCanopy(x, y, store = RUN) {
  const k = canKey(x, y), c = await hit(k); if (c) return new Uint8Array(await c.arrayBuffer())
  const q = qk(x >> 2, y >> 2, 10)
  if (!tif.has(q)) { const job = (async () => { const t = await fetch(CHM + q + '.tif', { headers: { Range: 'bytes=0-0' } }); if (t.status === 404 || t.status === 403) return 0; if (!t.ok) throw Error('Tree map answered ' + t.status); const f = await GeoTIFF.fromUrl(CHM + q + '.tif', { blockSize: 262144, cacheSize: 24 }); for (let i = 0; i < 9; i++) { const m = await f.getImage(i); if (m.getWidth() === 4096) return m } throw Error('Tree map has an unexpected format') })(); tif.set(q, job); job.catch(() => tif.delete(q)) }
  const im = await tif.get(q), o = new Uint8Array(N * N)
  if (im) { const a = (x & 3) * 1024, b = (y & 3) * 1024, d = await im.readRasters({ window: [a, b, a + 1024, b + 1024], interleave: true }); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * 2048 + i * 2; o[j * N + i] = Math.max(d[p], d[p + 1], d[p + 1024], d[p + 1025]) } }
  if (self.caches) await (await caches.open(store)).put(k, new Response(o)).catch(() => {})
  return o
}
async function load(k, tr) { const [x, y] = k.split('/').map(Number), t = { ...mem.get(k) }; if (!t.h) t.h = await getDem(x, y); if (tr && !t.c) t.c = await getCanopy(x, y).catch(() => null); const o = mem.get(k); mem.delete(k); mem.set(k, { h: t.h, c: t.c || o?.c }); if (mem.size > 260) mem.delete(mem.keys().next().value) }
async function pool(list, n, f) { const q = [...list]; let bad = 0; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { try { await f(q.shift()) } catch (e) { if (e.name === 'AbortError') throw e; bad++ } } })); return bad }
export async function ensure(keys, tick, tr = true) { last = null; const need = [...keys].filter(k => !mem.get(k)?.h || tr && !mem.get(k).c); let i = 0; const bad = await pool(need, 6, async k => { try { await load(k, tr) } finally { last = null; tick?.(++i, need.length) } }); return { bad, trees: [...keys].every(k => mem.get(k)?.c) } }
export const ready = keys => [...keys].every(k => mem.get(k)?.h && mem.get(k).c)
// Tiles touched by straight lines from a to each point
export function along(a, pts, set = new Set()) { for (const b of pts) { const n = Math.max(1, Math.ceil(dist(a, b) / 2500)); for (let i = 0; i <= n; i++) { const la = a.lat + (b.lat - a.lat) * i / n, lo = a.lon + (b.lon - a.lon) * i / n; for (const [u, v] of [[0, 0], [.003, .003], [-.003, .003], [.003, -.003], [-.003, -.003]]) set.add(tileOf(la + u, lo + v).join('/')) } } return set }
const get = (x, y) => { const tx = x >> 9, ty = y >> 9; if (!last || last.tx !== tx || last.ty !== ty) { const t = mem.get(tx + '/' + ty); if (!t?.h) return null; last = { tx, ty, h: t.h, c: t.c } } return last }
export function base(lat, lon) { const u = gx(lon), v = gy(lat), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, px = (x, y) => { const t = get(x, y); return t ? t.h[(y & 511) * N + (x & 511)] / 10 - 500 : NaN }, g = (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b; if (!Number.isFinite(g)) return null; const x = Math.round(u), y = Math.round(v), t = get(x, y); return { g, c: t?.c ? t.c[(y & 511) * N + (x & 511)] : 0 } }
export function surf(lat, lon) { for (const s of surveys) { if (s.on === false) continue; const v = sampleSurvey(s, lat, lon); if (v != null) return { g: v + s.shift, c: 0, own: true } } return base(lat, lon) }

// ---- grid for the coverage worker: highest ground and trees in each cell
export function mosaic(st, half) { const cell = Math.max(25, half / 500), n = Math.ceil(2 * half / cell), dLat = half / 111195, dLon = half / (111195 * Math.cos(st.lat * Math.PI / 180)), G = new Float32Array(n * n).fill(-1e5), T = new Uint8Array(n * n), O = new Uint8Array(n * n)
  const [x0, y0] = tileOf(st.lat + dLat, st.lon - dLon), [x1, y1] = tileOf(st.lat - dLat, st.lon + dLon)
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const t = mem.get(tx + '/' + ty); if (!t?.h) continue; const ci = new Int32Array(N), cj = new Int32Array(N); for (let k = 0; k < N; k++) { ci[k] = Math.floor(((tx * N + k + .5) / W * 360 - 180 - st.lon + dLon) / (2 * dLon) * n); cj[k] = Math.floor((st.lat + dLat - latOf(ty * N + k)) / (2 * dLat) * n) }
    for (let j = 0; j < N; j++) { const J = cj[j]; if (J < 0 || J >= n) continue; for (let i = 0; i < N; i++) { const I = ci[i]; if (I < 0 || I >= n) continue; const q = J * n + I, p = j * N + i, h = t.h[p] / 10 - 500; if (h > G[q]) G[q] = h; if (t.c && t.c[p] > T[q]) T[q] = t.c[p] } } }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, own = surveys.some(s => s.on !== false); if (G[q] < -1e4 || own) { const s = surf(st.lat + dLat - (j + .5) / n * 2 * dLat, st.lon - dLon + (i + .5) / n * 2 * dLon); if (s && (s.own || G[q] < -1e4)) { G[q] = s.g; T[q] = s.c; O[q] = s.own ? 1 : 0 } } }
  return { G, T, O, n, half, dLat, dLon } }
export function around(st, half) { const a = half / 111195, b = a / Math.cos(st.lat * Math.PI / 180), [x0, y0] = tileOf(st.lat + a, st.lon - b), [x1, y1] = tileOf(st.lat - a, st.lon + b), o = new Set(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o.add(x + '/' + y); return o }

// ---- the team's own survey surfaces (GeoTIFF)
const RSO = '+proj=omerc +no_uoff +units=m +no_defs '
const EPSG = { 4326: 'WGS84', 4742: 'WGS84', 3857: 'EPSG:3857', 3375: RSO + '+lat_0=4 +lonc=102.25 +alpha=323.025796466667 +gamma=323.130102361111 +k=0.99984 +x_0=804671 +y_0=0 +ellps=GRS80 +towgs84=0,0,0', 3376: RSO + '+lat_0=4 +lonc=115 +alpha=53.31580995 +gamma=53.1301023611111 +k=0.99984 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0' }
export const projOf = c => EPSG[c] || (c > 32600 && c < 32661 ? `+proj=utm +zone=${c - 32600} +datum=WGS84 +units=m` : c > 32700 && c < 32761 ? `+proj=utm +zone=${c - 32700} +south +datum=WGS84 +units=m` : null)
function sampleSurvey(s, lat, lon) { if (lat < s.bb[0] || lat > s.bb[2] || lon < s.bb[1] || lon > s.bb[3]) return null; s.fwd ||= proj4('WGS84', projOf(s.epsg)); const [x, y] = s.fwd.forward([lon, lat]), i = Math.floor((x - s.x0) / s.sx), j = Math.floor((s.y0 - y) / s.sy); if (i < 0 || j < 0 || i >= s.w || j >= s.h) return null; const v = s.d[j * s.w + i]; return Number.isFinite(v) ? v : null }
export async function readSurvey(file, tick) {
  const f = await GeoTIFF.fromBlob(file), im = await f.getImage(), k = im.getGeoKeys() || {}, epsg = k.ProjectedCSTypeGeoKey || k.GeographicTypeGeoKey, pr = projOf(epsg)
  if (!pr) throw Error(epsg ? `Coordinate system EPSG:${epsg} isn't supported. Export the file as WGS 84, UTM, or GDM2000 RSO.` : 'This file has no coordinate system. Export it as a GeoTIFF with one.')
  const w = im.getWidth(), h = im.getHeight(), [x0, y1, x2, y3] = im.getBoundingBox(), no = im.getGDALNoData(), q = Math.max(1, Math.ceil(Math.max(w, h) / 2500)), W2 = Math.ceil(w / q), H2 = Math.ceil(h / q), d = new Float32Array(W2 * H2).fill(NaN), rows = Math.max(q, Math.floor(8e6 / w / q) * q)
  for (let y = 0; y < h; y += rows) { const e = Math.min(h, y + rows), r = await im.readRasters({ window: [0, y, w, e], samples: [0], interleave: true }); for (let j = 0; j < e - y; j++) for (let i = 0, a = Math.floor((y + j) / q) * W2; i < w; i++) { const v = r[j * w + i]; if (v === no || !(v > -500 && v < 9000)) continue; const o = a + (i / q | 0); if (!(d[o] >= v)) d[o] = v } tick?.(e / h) }
  const inv = proj4(pr, 'WGS84'), cs = [[x0, y1], [x2, y1], [x0, y3], [x2, y3]].map(c => inv.forward(c)), la = cs.map(c => c[1]), lo = cs.map(c => c[0])
  const s = { id: Date.now().toString(36), name: file.name, epsg, x0, y0: y3, sx: (x2 - x0) / w * q, sy: (y3 - y1) / h * q, w: W2, h: H2, d, bb: [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)], shift: 0 }
  // Compare with the satellite surface: a steady gap usually means heights are above the ellipsoid, not sea level
  const keys = new Set(); for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) keys.add(tileOf(s.bb[0] + (s.bb[2] - s.bb[0]) * i / 6, s.bb[1] + (s.bb[3] - s.bb[1]) * j / 6).join('/')); if (keys.size <= 49) await ensure(keys)
  const df = []; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const a = s.bb[0] + (s.bb[2] - s.bb[0]) * (i + .5) / 40, b = s.bb[1] + (s.bb[3] - s.bb[1]) * (j + .5) / 40, v = sampleSurvey(s, a, b), g = base(a, b); if (v != null && g) df.push(g.g - v) } df.sort((a, b) => a - b); s.gap = df.length > 20 ? df[df.length >> 1] : null
  await putSurvey(s); surveys.unshift(s); return s
}
const db = () => new Promise((ok, no) => { const r = indexedDB.open('los', 1); r.onupgradeneeded = () => r.result.createObjectStore('surveys', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const tx = async (m, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('surveys', m), r = f(t.objectStore('surveys')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error) }) }
export const putSurvey = s => { const { fwd, ...o } = s; return tx('readwrite', q => q.put(o)) }, dropSurvey = id => { surveys.splice(surveys.findIndex(s => s.id === id), 1); return tx('readwrite', q => q.delete(id)) }, loadSurveys = async () => surveys.push(...await tx('readonly', q => q.getAll()))

// ---- offline areas
const range = (bb, z) => { const n = 2 ** z, X = l => Math.min(n - 1, Math.max(0, Math.floor((l + 180) / 360 * n))), Y = l => Math.min(n - 1, Math.max(0, Math.floor((1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n))); return [X(bb[1]), Y(bb[2]), X(bb[3]), Y(bb[0])] }
export function areaTiles(bb, sat) { const ter = [], map = [], img = []; const each = (z, f) => { const [a, b, c, d] = range(bb, z); for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) f(x, y) }
  for (let z = 0; z <= Z; z++) each(z, (x, y) => ter.push(demUrl(x, y, z))); if (sat) for (let z = 0; z <= 13; z++) each(z, (x, y) => img.push(`${DEM}/imagery/${z}/${x}/${y}.webp`))
  let mz = 0; for (let z = 0; z <= 14; z++) { const [a, b, c, d] = range(bb, z), k = (c - a + 1) * (d - b + 1); if (map.length + k > 2800) break; each(z, (x, y) => map.push([z, x, y])); mz = z }
  const can = []; each(Z, (x, y) => can.push([x, y])); return { ter, map, img, can, mz } }
// OpenFreeMap terms: each download at most 3,000 tiles, 50 MB and 4 requests at a time
export async function saveArea(area, sat, signal, tick) {
  const c = await caches.open(OFF), L = areaTiles(area.bb, sat), total = L.ter.length + L.map.length + L.img.length + L.can.length; let done = 0, bytes = 0, mapB = 0; const keys = []
  const grab = async u => { signal.throwIfAborted(); const k = keyOf(u); keys.push(k); let r = await c.match(k); if (!r) { r = await hit(k) || await fetch(u, { signal }); if (r.status === 404) r = new Response(null, { status: 404 }); else if (!r.ok) throw Error('Server answered ' + r.status); if (r.status !== 404) await c.put(k, r.clone()); } const b = r.status === 404 ? 0 : (await r.blob()).size; bytes += b; return b }
  const step = f => async a => { try { await f(a) } finally { tick(++done / total, bytes) } }
  const tj = await (await fetch(OFM + '/planet', { signal })).json(), sr = await (await fetch(OFM + '/styles/positron', { signal })).json(), extra = [OFM + '/planet', OFM + '/styles/positron', ...['', '@2x'].flatMap(s => [sr.sprite + s + '.json', sr.sprite + s + '.png']), ...['Regular', 'Bold', 'Italic'].flatMap(f => ['0-255', '256-511', '512-767', '7680-7935', '8192-8447'].map(r => sr.glyphs.replace('{fontstack}', 'Noto Sans ' + f).replace('{range}', r)))]
  let bad = await pool(extra, 4, u => grab(encodeURI(decodeURI(u))))
  bad += await pool(L.map, 4, step(async ([z, x, y]) => { if (mapB > 48e6) return; mapB += await grab(tj.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y)) }))
  bad += await pool([...L.ter, ...L.img], 6, step(grab))
  bad += await pool(L.can, 6, step(async ([x, y]) => { signal.throwIfAborted(); const k = canKey(x, y); keys.push(k); if (await c.match(k)) return; const d = await getCanopy(x, y, OFF); await c.put(k, new Response(d)); bytes += d.length }))
  return { keys, bytes, bad, mz: L.mz } }
export async function dropArea(keys, others) { const keep = new Set(others.flat()), c = await caches.open(OFF); for (const k of keys) if (!keep.has(k)) await c.delete(k) }
export const inArea = async bb => { const c = await caches.open(OFF), [a, b, x, y] = range(bb, Z); for (let j = b; j <= y; j++) for (let i = a; i <= x; i++) if (!await c.match(demUrl(i, j)) || !await c.match(canKey(i, j))) return false; return true }
