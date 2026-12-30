// Builds an editable PowerPoint slide of the site report: real text, table and chart, with movable map labels.
import { draw, labels, nice, shade, BAND, W, H } from './report.js'
const LIB = 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js', SRI = 'sha384-qb0Xhi7LLYpvW1HCK6oMrmDLSY9sy7vwm6ZlV6KjtrlL9yg30+YN4neTwnmX+Kp8'
let lib; const load = () => lib ||= new Promise((ok, no) => { const s = Object.assign(document.createElement('script'), { src: LIB, integrity: SRI, crossOrigin: 'anonymous', onload: ok, onerror: () => { lib = null; no(Error('library')) } }); document.head.append(s) })
const U = 13.333 / W, pt = px => Math.round(px * U * 72 * 2) / 2, hex = c => c.map(v => v.toString(16).padStart(2, '0')).join(''), FONT = 'Arial', f0 = v => Math.round(v).toLocaleString('en')

export async function toPptx(r) {
  await load(); const P = new PptxGenJS(), Q = labels(r), T = Q.T, box = (x, y, w, h) => ({ x: x * U, y: y * U, w: w * U, h: h * U })
  P.layout = 'LAYOUT_WIDE'; P.title = r.title; P.author = 'UAV line of sight'; P.company = ''; P.theme = { headFontFace: FONT, bodyFontFace: FONT }
  P.defineSlideMaster({ title: 'LOS report', background: { color: 'FFFFFF' }, objects: [{ rect: { ...box(0, 131, W, 7), fill: { color: 'C00000' } } }, { placeholder: { options: { name: 'title', type: 'title', ...box(135, 20, 1197, 98), align: 'center', valign: 'middle', bold: true, fontSize: 30, fontFace: FONT, color: '000000', margin: 0 }, text: '' } }] })
  const s = P.addSlide({ masterName: 'LOS report' }), text = (t, b, o, name) => s.addText(t, { ...b, isTextBox: true, margin: 0, fontFace: FONT, color: '000000', valign: 'middle', objectName: name, ...o }), cv = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 }), m = cv.getContext('2d')
  const width = (t, px, b) => { m.font = `${b ? 'bold ' : ''}${px}px Arial, "Liberation Sans", Helvetica, sans-serif`; return m.measureText(t).width }
  let ts = 46; while (width(r.title, ts, 1) > 1160 && ts > 26) ts--; s.addText([{ text: r.title, options: { fontSize: pt(ts) } }], { placeholder: 'title' })
  for (const [im, cx, n] of [[r.logoL, 61, 'Left logo'], [r.logoR, 1395, 'Right logo']]) if (im) { const k = Math.min(100 / im.width, 112 / im.height), w = im.width * k, h = im.height * k; s.addImage({ data: im.src, ...box(cx - w / 2, 65 - h / 2, w, h), altText: n, objectName: n }) }
  // The relief, height bands, rings and border are one picture. Everything on top of it is a shape.
  const items = []; draw(cv, r, items); const mp = Object.assign(document.createElement('canvas'), { width: 1200, height: 1200 }); mp.getContext('2d').drawImage(cv, 88, 306, 1200, 1200, 0, 0, 1200, 1200)
  s.addImage({ data: mp.toDataURL('image/jpeg', .93), ...box(44, 153, 600, 600), altText: `${T.key} ${Q.bands.join(', ')}`, objectName: 'Map' })
  for (const i of items) {
    if (i.k === 'line') s.addShape('line', { ...box(Math.min(i.a, i.mx), Math.min(i.b, i.my), Math.abs(i.a - i.mx), Math.abs(i.b - i.my)), flipV: (i.a - i.mx) * (i.b - i.my) < 0, line: { color: '000000', width: 2.25 }, objectName: 'Profile direction' })
    if (i.k === 'dot') s.addShape('ellipse', { ...box(i.a - 4.5, i.b - 4.5, 9, 9), fill: { color: '000000' }, line: { color: 'FFFFFF', width: 1 }, objectName: 'Town marker' })
    if (i.k === 'box') text(i.t, box(i.cx - i.w / 2 - 2, i.cy - i.h / 2, i.w + 4, i.h), { fontSize: pt(i.s), bold: !!i.b, align: 'center', fill: { color: 'FFFFFF', transparency: 9 }, wrap: false }, 'Label ' + i.t)
    if (i.k === 'tri') s.addShape('triangle', { ...box(i.a - 10, i.b - 10, 20, 18), fill: { color: 'FFFFFF' }, line: { color: '000000', width: 1.25 }, objectName: 'High ground' })
    if (i.k === 'north') s.addShape('triangle', { ...box(i.a - 8.5, i.b - 13, 17, 26), fill: { color: '000000' }, objectName: 'North arrow' })
    if (i.k === 'mark') s.addText(i.t, { shape: 'ellipse', ...box(i.a - 12.5, i.b - 12.5, 25, 25), fill: { color: '000000' }, line: { color: 'FFFFFF', width: 1.5 }, color: 'FFFFFF', bold: true, fontSize: 10, fontFace: FONT, align: 'center', valign: 'middle', margin: 0, wrap: false, objectName: 'Site' })
  }
  const kw = width(T.key, 16.5, 1); text(T.key, box(44, 761, kw + 12, 24), { fontSize: pt(16.5), bold: true, wrap: false }, 'Map key title'); if (r.high) { s.addShape('triangle', { ...box(44 + kw + 14, 766, 14, 13), fill: { color: 'FFFFFF' }, line: { color: '000000', width: 1.25 }, objectName: 'High ground key' }); text(T.tri, box(44 + kw + 34, 761, 120, 24), { fontSize: pt(16.5), bold: true, wrap: false }, 'High ground key text') }
  let kx = 44; Q.bands.forEach((t, i) => { const w = width(t, 16.5); s.addShape('rect', { ...box(kx, 789, 22, 18), fill: { color: hex(BAND[i]) }, line: { color: '444444', width: .75 }, objectName: 'Key ' + (i + 1) }); text(t, box(kx + 28, 786, w + 12, 24), { fontSize: pt(16.5), wrap: false }, 'Key text ' + (i + 1)); kx += Math.max(120, w + 56) })
  // Right side
  let hs = 27; while (width(r.head, hs, 1) > 742 * 1.88 && hs > 18) hs--; text(r.head, box(677, 150, 742, 78), { fontSize: pt(hs), bold: true }, 'Main message')
  const bd = { type: 'solid', pt: .75, color: '000000' }, cell = (t, o) => ({ text: t, options: { fontFace: FONT, valign: 'middle', border: [bd, bd, bd, bd], margin: [.02, .05, .02, .07], color: '000000', ...o } }), cw = (742 - 396) / 3 * U
  s.addTable([[cell(T.area(r.R / 1000), { bold: true, color: 'FFFFFF', fill: { color: '1F3864' }, fontSize: 13 }), ...Q.a.map(v => cell(v + ' ft', { bold: true, color: 'FFFFFF', fill: { color: '1F3864' }, align: 'center', fontSize: 13 }))], ...r.rows.map((q, j) => { let k = 21.5; while (width(q.name, k) > 372 && k > 15) k -= .5; return [cell(q.name, { fontSize: pt(k), fill: { color: 'FFFFFF' } }), ...q.pct.map(v => cell(f0(v) + '%', { fontSize: 14, bold: !j, align: 'center', fill: { color: shade(v).toUpperCase() } }))] })], { x: 677 * U, y: 236 * U, w: 742 * U, colW: [396 * U, cw, cw, cw], rowH: Array(r.rows.length + 1).fill(39.3 * U), objectName: 'LOS table' })
  if (r.prof?.length) {
    text(Q.prof, box(677, 408, 742, 32), { fontSize: 14, bold: true }, 'Profile title')
    // 81 evenly spaced points keep the chart data easy to edit in PowerPoint
    const n = 80, D = [{ d: 0, g: r.sweep.g0, need: r.sweep.g0 + r.hs[0] }, ...r.prof], at = d => D.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a), S = Array.from({ length: n + 1 }, (_, i) => ({ k: r.R / n * i, ...at(r.R / n * i) })), top = Math.max(100, ...S.map(q => Math.max(q.need, q.g))), st = nice(top / 4), x = S.map(q => String(+(q.k / 1000).toFixed(3)))
    const lab = { catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, legendFontFace: FONT, catAxisTitleFontFace: FONT, valAxisTitleFontFace: FONT, catAxisLabelFontSize: 11, valAxisLabelFontSize: 11, legendFontSize: 11, catAxisTitleFontSize: 11, valAxisTitleFontSize: 11, catAxisLabelColor: '000000', valAxisLabelColor: '000000', legendColor: '000000', catAxisTitleColor: '000000', valAxisTitleColor: '000000' }
    s.addChart(P.charts.LINE, [{ name: T.ground, labels: x, values: S.map(q => Math.round(q.g)) }, { name: T.need, labels: x, values: S.map(q => Math.round(q.need)) }], { ...box(677, 440, 742, 278), ...lab, chartColors: ['7F6000', '1F4E9C'], lineSize: 2.5, lineDataSymbol: 'none', showLegend: true, legendPos: 't', showCatAxisTitle: true, catAxisTitle: T.x(r.site), showValAxisTitle: true, valAxisTitle: T.y, valAxisMinVal: 0, valAxisMaxVal: Math.ceil(top / st) * st, valAxisMajorUnit: st, valAxisLabelFormatCode: '#,##0', valGridLine: { color: 'D9D9D9', size: .75 }, catGridLine: { style: 'none' }, catAxisLabelFrequency: n / 4, altText: Q.prof, objectName: 'Profile chart' })
    text(Q.far, box(677, 722, 742, 52), { fontSize: 13, valign: 'top' }, 'Profile result')
  }
  text(Q.src, box(677, 780, r.page ? 690 : 742, 34), { fontSize: 8.5, color: '595959', valign: 'top' }, 'Source'); if (r.page) text(r.page, box(1375, 780, 60, 26), { fontSize: 14, bold: true, align: 'right' }, 'Page number')
  return dash(await P.write({ outputType: 'blob' })) }

// Corrects what the library cannot write itself: a dashed second line, the schema order of the tick settings, and unique shape numbers
async function dash(b) {
  const z = await JSZip.loadAsync(b), edit = async (re, fn) => { for (const f of Object.keys(z.files).filter(n => re.test(n))) z.file(f, fn(await z.file(f).async('string'))) }
  await edit(/^ppt\/charts\/chart\d+\.xml$/, x => { let i = 0; return x.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, s => i++ === 1 ? s.replace('<a:prstDash val="solid"/>', '<a:prstDash val="dash"/>') : s).replace(/(<c:noMultiLvlLbl val="\d"\/>)\s*<c:tickLblSkip val="(\d+)"\/>/g, '<c:tickLblSkip val="$2"/><c:tickMarkSkip val="$2"/>$1') })
  await edit(/^ppt\/slides\/slide\d+\.xml$/, x => { let i = 1; return x.replace(/<p:cNvPr id="\d+"/g, () => `<p:cNvPr id="${i++}"`) })
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }) }
