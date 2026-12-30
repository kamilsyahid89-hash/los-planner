const APP = 'los-app-7', OFF = 'los-offline', RUN = 'los-tiles', META = 'los-meta', CDN = 'https://cdn.jsdelivr.net/npm/'
const FILES = ['./', 'app.css', 'app.js', 'engine.js', 'data.js', 'files.js', 'site.js', 'report.js', 'site-ui.js', 'pptx.js', 'cov-worker.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', CDN + 'maplibre-gl@5.24.1/dist/maplibre-gl.js', CDN + 'maplibre-gl@5.24.1/dist/maplibre-gl.css', CDN + 'geotiff@3.0.5/dist-browser/geotiff.js', CDN + 'proj4@2.21.0/dist/proj4.js', CDN + 'pptxgenjs@4.0.1/dist/pptxgen.bundle.js']
const keyOf = u => u.replace(/(openfreemap\.org\/planet)\/[^/]+\/(\d+\/\d+\/\d+)/, '$1/$2')
// redirect: 'error' stops a sign-in page from being saved in place of the app
addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'no-cache', redirect: 'error' }); if (!r.ok) throw Error(f + ' ' + r.status); await c.put(f, r) })))))
addEventListener('message', e => { if (e.data === 'update') skipWaiting() })
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('los-app-') && k !== APP) await caches.delete(k); await clients.claim() })()))
let puts = 0
const trim = async () => { const c = await caches.open(RUN), k = await c.keys(); for (const q of k.slice(0, Math.max(0, k.length - 2500))) await c.delete(q) }
async function tile(e) { const k = keyOf(e.request.url); for (const n of [OFF, RUN]) { const r = await (await caches.open(n)).match(k); if (r) return r } let r; try { r = await fetch(e.request.url, { mode: 'cors', credentials: 'omit' }) } catch (x) { if (k.includes('/fonts/')) return new Response(new Uint8Array(0), { headers: { 'Content-Type': 'application/x-protobuf' } }); throw x } /* one missing glyph file must not blank the map */ if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(RUN).then(q => q.put(k, c)).then(() => ++puts % 200 ? 0 : trim()).catch(() => {})) } return r }
async function fresh(e) { const c = await caches.open(META), u = e.request.url; try { const r = await fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(6000) }); if (r.ok) await c.put(u, r.clone()); return r } catch { return await c.match(u) || await (await caches.open(OFF)).match(u) || Response.error() } }
async function shell(e) { const c = await caches.open(APP), r = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }); return r || fetch(e.request) }
async function font(e) { const c = await caches.open(META), r = await c.match(e.request.url); if (r) return r; const n = await fetch(e.request.url, { mode: 'cors', credentials: 'omit' }); if (n.ok) await c.put(e.request.url, n.clone()); return n }
addEventListener('fetch', e => { const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || r.headers.has('range')) return
  if (/\/signin(\.html)?$/.test(u.pathname) && u.origin === location.origin) return // must reach the server, so an expired sign-in can be renewed
  if (u.origin === location.origin) { if (!u.pathname.includes('/_canopy/') && !u.pathname.includes('/cdn-cgi/')) e.respondWith(shell(e)) }
  else if (u.href.startsWith(CDN)) e.respondWith(shell(e))
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) e.respondWith(font(e))
  else if (u.host === 'tiles.mapterhorn.com') e.respondWith(tile(e))
  else if (u.host === 'tiles.openfreemap.org') e.respondWith(/^\/(planet|styles\/[^/]+)$/.test(u.pathname) ? fresh(e) : tile(e)) })
