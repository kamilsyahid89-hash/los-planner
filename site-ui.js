// The "Site report" tab: inputs, calculation, preview and export.
import * as D from './data.js'
import { sweep, profile, highGround } from './site.js'
import { toPptx } from './pptx.js'
import { draw, headline, mapImage, toPdf, TXT, W, H } from './report.js'
const $ = i => document.getElementById(i), FT = .3048, NUM = { h1: [10, .5, 150], h2: [30, .5, 300], a1: [1000, 50, 20000], a2: [3000, 50, 20000], a3: [5000, 50, 20000] }
const DEF = { title: '', site: 'GCS', mark: '1', page: '', head: '', lang: 'ms', R: '40', search: '3', basis: 'terrain', h1: 10, h2: 30, a1: 1000, a2: 3000, a3: 5000 }, PICK = { lang: ['ms', 'en'], R: ['10', '20', '30', '40', '50'], search: ['0', '1', '2', '3', '5', '10'], basis: ['terrain', 'full'] }
let ctx, o, logos = { L: null, R: null }, last = null, job = 0

// Border lines and town names come from the same map data as the main map
function features(st, half, near) {
  return new Promise(done => {
    if (!self.maplibregl) return done(null); const el = Object.assign(document.createElement('div'), { style: 'position:fixed;left:0;top:0;width:640px;height:640px;opacity:0;pointer-events:none;z-index:-1' }); document.body.append(el); let m, out = { places: [] }, over = false
    const end = v => { if (over) return; over = true; clearTimeout(t); try { m?.remove() } catch {} el.remove(); done(v) }, t = setTimeout(() => end(out.border ? out : null), 20000), k = Math.cos(st.lat * Math.PI / 180), box = r => [[st.lon - r / 111195 / k, st.lat - r / 111195], [st.lon + r / 111195 / k, st.lat + r / 111195]]
    const lines = () => m.querySourceFeatures('o', { sourceLayer: 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]] }).flatMap(f => f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [])
    try { m = new maplibregl.Map({ container: el, interactive: false, attributionControl: false, fadeDuration: 0, bounds: box(half), style: { version: 8, sources: { o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [{ id: 'b', type: 'line', source: 'o', 'source-layer': 'boundary' }, { id: 'p', type: 'circle', source: 'o', 'source-layer': 'place' }] } }) } catch { return end(null) }
    m.once('idle', () => { if (!m.isSourceLoaded('o')) return end(null); out.border = lines(); const seen = new Set(); out.places = m.querySourceFeatures('o', { sourceLayer: 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]] }).map(f => ({ name: f.properties['name:latin'] || f.properties['name:en'] || f.properties.name || '', rank: ({ city: 0, town: 50 }[f.properties.class] ?? 100) + (f.properties.rank || 20), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })).filter(p => Math.hypot((p.lat - st.lat), (p.lon - st.lon) * Math.cos(st.lat * Math.PI / 180)) * 111195 < half * .88 && /^[\u0020-\u024f]+$/.test(p.name) && !seen.has(p.name) && seen.add(p.name)).sort((a, b) => a.rank - b.rank).slice(0, 6)
      if (!near) return end(out); m.once('idle', () => { out.close = lines(); end(out) }); m.fitBounds(box(near), { duration: 0 }) })
    m.on('error', () => { if (!navigator.onLine && !m.isSourceLoaded('o')) end(null) })
  }) }

// A hidden page cannot draw the map that supplies the border, so wait until it is on screen
const shown = () => new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r() } }; document.addEventListener('visibilitychange', f); f() })
const status = t => { $('rT').textContent = t }, stamp = () => JSON.stringify([ctx.plan().station, o.R, o.search, o.basis, o.h1, o.h2, o.a1, o.a2, o.a3, o.basis === 'full' ? [ctx.set().trees, ctx.set().err, ctx.set().open] : 0, ctx.set().k, D.surveys.map(s => [s.id, s.on, s.shift])])
const params = () => { const s = ctx.set(); return o.basis === 'full' ? { trees: s.trees, err: s.err, open: s.open, k: +s.k } : { trees: 'none', err: 0, open: 0, k: +s.k } }
async function make() {
  const id = ++job, live = () => id === job, st = { ...ctx.plan().station }, R = +o.R * 1000, search = +o.search * 1000, half = R * 300 / 286 + 200, p = params(), alts = [o.a1, o.a2, o.a3], am = alts.map(v => v * FT), key = stamp(), full = o.basis === 'full'
  if (!(o.a1 < o.a2 && o.a2 < o.a3)) return status('The three heights must go from lowest to highest.')
  $('rGo').disabled = true; $('rX').hidden = false; status('Loading terrain…')
  try {
    const got = await D.ensure(D.around(st, half), (a, b) => live() && status(`Loading terrain${full ? ' and trees' : ''}, ${a} of ${b}`), full); if (!live()) return
    if (!D.surf(st.lat, st.lon)) return status(navigator.onLine ? 'The terrain could not load. Check the connection and try again.' : 'This area isn’t saved on this device. Save it on the Offline tab while you have internet.')
    let f = null; for (let i = 0; i < 2 && !f; i++) { if (document.hidden) { status('Open the app again to load the border.'); await shown() } if (!live()) return; status('Loading the border and town names…'); f = await features(st, half, search); if (!live()) return; if (!document.hidden && !navigator.onLine) break }
    const main = await sweep(st, [o.h1, o.h2], R, am, p, D.surf, { keep: true, live, tick: v => status(`Checking every direction, ${Math.round(v * 100)}%`) }); if (!main || !live()) return
    let high = null; if (search && f) { high = await highGround(st, o.h1, R, search, am, p, D.surf, f?.close || f?.border, { live, tick: v => live() && status(`Comparing high ground, ${Math.round(v * 100)}%`) }); if (!live()) return; if (high) { const h = await sweep(high, [o.h1], R, am, p, D.surf, { na: 720, live }); if (!h || !live()) return; high.pct = h.pct[0] } }
    status('Drawing the report…'); await new Promise(r => setTimeout(r))
    last = { key, st, R, alts, hs: [o.h1, o.h2], sweep: main, high, border: f?.border || null, places: f?.places || [], prof: main.worst ? profile(st, o.h1, R, main.worst.az, p, D.surf) : [], trees: full, err: p.err, treesOk: got.trees, own: D.surveys.some(s => s.on !== false && s.bb[0] < st.lat + half / 111195 && s.bb[2] > st.lat - half / 111195 && s.bb[1] < st.lon + half / 109000 && s.bb[3] > st.lon - half / 109000) }
    last.img = mapImage(last, D.surf, 1000); paint()
    status([main.gap > .002 && `${Math.round(main.gap * 100) || 'Under 1'}% of the area has no terrain data, so the percentages are incomplete.`, full && !got.trees && 'Some tree heights could not load.', search && !f && 'The border could not load, so no high ground is suggested. Keep the app on screen and create the report again.', search && f && !high && 'No ground nearby is 20 m higher than the site, on this side of the border and at least 300 m from it.', high && 'Check access, ownership and safety of the high ground before you use it.'].filter(Boolean).join(' ') || 'Done.')
  } catch (e) { console.error(e); if (live()) status('The report could not be made. Try again.') } finally { if (live()) { $('rGo').disabled = false; $('rX').hidden = true } }
}
function paint() {
  if (!last) return; const T = TXT[o.lang], a = Object.assign(last, { lang: o.lang, site: o.site || 'GCS', mark: (o.mark || '1').slice(0, 2), page: o.page, title: (o.title || `LOS ${ctx.plan().name}`).toUpperCase(), logoL: logos.L, logoR: logos.R })
  a.rows = [{ name: T.ant(a.site, a.hs[0]), pct: a.sweep.pct[0] }, { name: T.mast(a.site, a.hs[1]), pct: a.sweep.pct[1] }]; if (a.high) a.rows.push({ name: T.high(Math.round(a.high.g), (a.high.d / 1000).toFixed(1), a.site), pct: a.high.pct }); const auto = headline(a); $('r-head').placeholder = auto; a.head = o.head || auto
  draw($('rC'), a); $('rOut').hidden = false; stale() }
function stale() { if (last) $('rOld').hidden = last.key === stamp() }
const png = () => new Promise(r => $('rC').toBlob(r, 'image/png')), fname = () => (last.title.replace(/[^\w\- ]+/g, '').trim() || 'LOS report')
async function logo(k, f) { const b = await createImageBitmap(f), s = Math.min(1, 260 / Math.max(b.width, b.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(b.width * s)), height: Math.max(1, Math.round(b.height * s)) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const l = ctx.store.get('logos', {}); l[k] = c.toDataURL(); ctx.store.set('logos', l); await loadLogos(); paint() }
async function loadLogos() { const l = ctx.store.get('logos', {}); for (const k of ['L', 'R']) { logos[k] = null; if (typeof l[k] === 'string' && l[k].startsWith('data:image/')) { const i = new Image(); i.src = l[k]; await i.decode().then(() => logos[k] = i).catch(() => {}) } $('rL' + k + 'x').hidden = !logos[k] } }

export async function init(c) {
  ctx = c; const s = c.store.get('rep', {}); o = { ...DEF }; for (const k in o) { if (NUM[k]) { if (s[k] >= NUM[k][1] && s[k] <= NUM[k][2]) o[k] = s[k] } else if (PICK[k]) { if (PICK[k].includes(s[k])) o[k] = s[k] } else if (typeof s[k] === 'string') o[k] = s[k].slice(0, 220); $('r-' + k).value = o[k] }
  $('rC').width = 1920; $('rC').height = Math.round(1920 * H / W)
  $('rF').oninput = e => { const k = e.target.id.slice(2), n = NUM[k]; if (!(k in o)) return; if (n) { const v = e.target.valueAsNumber; if (!(v >= n[1] && v <= n[2])) return; o[k] = v } else o[k] = e.target.value; c.store.set('rep', o); paint() }
  $('rF').onchange = e => { const k = e.target.id.slice(2); if (NUM[k]) e.target.value = o[k] }; $('rF').onsubmit = e => { e.preventDefault(); make() }; $('rX').onclick = () => { job++; $('rGo').disabled = false; $('rX').hidden = true; status('Cancelled.') }
  for (const k of ['L', 'R']) { $('rL' + k).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) logo(k, f).catch(() => status('This picture could not be read. Use PNG or JPEG.')) }; $('rL' + k + 'x').onclick = async () => { const l = c.store.get('logos', {}); delete l[k]; c.store.set('logos', l); await loadLogos(); paint() } }
  $('rPng').onclick = async () => c.give(fname() + '.png', await png(), 'image/png'); $('rPdf').onclick = async () => c.give(fname() + '.pdf', await toPdf($('rC')), 'application/pdf')
  $('rPpt').onclick = async () => { const b = $('rPpt'); b.disabled = true; b.textContent = 'Making the slide…'; try { await c.give(fname() + '.pptx', await toPptx(last), 'application/vnd.openxmlformats-officedocument.presentationml.presentation') } catch (e) { console.error(e); status(e.message === 'library' ? 'The PowerPoint maker could not load. Connect to the internet and open the app once.' : 'The PowerPoint file could not be made. Save the PDF or picture instead.') } b.disabled = false; b.textContent = 'Save PowerPoint' }
  $('rV').onclick = () => { $('rI').src = $('rC').toDataURL('image/jpeg', .92); $('rD').showModal() }; $('rD').onclick = e => { if (e.target.id !== 'rI') $('rD').close() }
  await loadLogos(); return { toPptx, stale, radius: () => +o.R * 1000 * 300 / 286 + 200, make, get last() { return last } }
}
