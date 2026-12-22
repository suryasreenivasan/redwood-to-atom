// Open http://127.0.0.1:8851/dev/test.html (python dev/serve.py). Takes a few seconds.
import { World, LEVELS } from '../js/world.js';
import { STOPS } from '../js/stops.js';
import { S_MAX, S_MIN, SKIN, subjectHeight, scaleBar, formatLength, viewHeight, comparison } from '../js/scale.js';
import { buildChlorophyll } from '../js/chlorophyll.js';
import { NEEDLE } from '../js/levels/foliage.js';
import { GRANA } from '../js/levels/membrane.js';
import { CHL } from '../js/levels/cell.js';
let bad = 0; const results = []; const check = (name, ok, info = '') => { results.push([ok, name, info]); if (!ok) bad++; const li = document.createElement('li'); li.className = ok ? '' : 'bad'; li.textContent = (ok ? 'ok: ' : 'FAIL: ') + name + (info ? ' (' + info + ')' : ''); document.getElementById('out').append(li); };
const W = new World(document.getElementById('c'), { quality: 1 }), w = 640, h = 360; W.resize(w, h, 1);
const pixels = s => { W.render(s, 0); const x = W.renderer.getContext(), b = new Uint8Array(w * h * 4); x.readPixels(0, 0, w, h, x.RGBA, x.UNSIGNED_BYTE, b); return b; };
const diff = (a, b) => { let t = 0; for (let i = 0; i < a.length; i += 4) t += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return t / (a.length * .75); };

// 1. The scale bar against objects of known size, measured on screen through the real camera.
const known = [ // name, size, view, distance in front of the target
  ['hero tree, 104 m tall', 104, 150], ['needle, 19 mm long', NEEDLE.L * 1e-3, .03, SKIN], ['needle, 2.1 mm wide', NEEDLE.W * 1e-3, .017, SKIN], ['row spacing of stomata, 58 µm', 58e-6, 1.2e-3, SKIN], ['pore, 26 µm long', 26e-6, 165e-6, SKIN], ['chloroplast, 5.4 µm', 2 * CHL.x * 1e-6, 9e-6], ['granum, 500 nm wide', 2 * GRANA.R * 1e-9, 620e-9], ['membrane repeat, 15.7 nm', GRANA.repeat * 1e-9, 27e-9], ['Mg to N, 0.206 nm', 2.06e-10, 4.6e-10]];
for (const [name, size, s, z = 0] of known) for (const [aw, ah] of [[1280, 720], [375, 812]]) { W.resize(aw, ah, .25); W.render(s, 0); const keep = W.pivot.rotation.clone(); W.pivot.rotation.set(0, 0, 0); const a = W.project([0, 0, z]), b = W.project([size, 0, z]), c = W.project([0, size, z]); W.pivot.rotation.copy(keep); const bar = scaleBar(subjectHeight(W.H), ah, 160), want = size / bar.metres * bar.px; const e = Math.max(Math.abs(b[0] - a[0] - want), Math.abs(a[1] - c[1] - want)) / want; check(`scale bar agrees with ${name} at ${aw}x${ah}`, e < 1e-3, `off by ${(e * 100).toFixed(4)}%`); }
W.resize(w, h, 1);
// 2. Models have the sizes they claim (in metres, from the geometry actually drawn).
const size = (id, k = 0) => { const l = W.levels.find(l => l.id === id), g = W.ensure(l); return [l, g]; };
{ const [l, g] = size('chloroplast'), m = g.children[0]; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; const L = (b.max.x - b.min.x) * l.unit; check('chloroplast model is about 5 µm long', L > 4e-6 && L < 7e-6, formatLength(L)); }
{ const [l, g] = size('granum'), m = g.children[0]; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; const t = b.max.y - b.min.y; check('a thylakoid is lumen + 2 membranes thick, and the rest of the repeat is the gap', Math.abs(t - 12.5) < .01 && Math.abs(GRANA.repeat - t - GRANA.gap) < .01, t.toFixed(2) + ' nm'); }
{ const [, g] = size('forest'), m = g.children[0], e = m.instanceMatrix.array, h = Math.hypot(e[4], e[5], e[6]); check('the hero tree is drawn 104 m tall', Math.abs(h - 104) < .1, h.toFixed(1) + ' m'); }
{ const [, g] = size('shoot'), p = g.children[0].geometry.attributes.position; const nv = 11, row = 19 * nv; let L = 0; for (let q = 0; q < p.count / row; q++) { const a = q * row + 5, b = a + 18 * nv; L = Math.max(L, Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b))); } check('longest needle on the shoot is about 19 mm', Math.abs(L - 19) < 2, L.toFixed(1) + ' mm'); }
{ const { atoms } = buildChlorophyll(), N = atoms.filter(a => a.el === 'N').map(a => Math.hypot(...a.p)); check('magnesium to nitrogen is drawn 0.20 to 0.21 nm', N.every(x => x > 2 && x < 2.12), N.map(x => (x / 10).toFixed(3)).join(' ')); }
{ let ok = true, last = 1e9; for (let i = 0; i <= 3000; i++) { const x = subjectHeight(S_MAX * Math.pow(S_MIN / S_MAX, i / 3000)); if (x <= 0 || x > last * 1.002) ok = false; last = x; } check('the scale never runs backwards while zooming in', ok); }
// 3. The bar label is always a 1-2-5 length that fits, over the whole range.
{ let ok = true; for (let i = 0; i <= 2000; i++) { const s = S_MAX * Math.pow(S_MIN / S_MAX, i / 2000), H = viewHeight(s, 1.6), b = scaleBar(H, 800, 190), m = +(b.metres / Math.pow(10, Math.floor(Math.log10(b.metres) + 1e-9))).toFixed(6); if (![1, 2, 5].includes(m) || b.px > 190.01 || b.px < 75 || Math.abs(b.px * H / 800 / b.metres - 1) > 1e-9 || !comparison(b.metres)) ok = false; } check('scale bar is a 1-2-5 length of 75 to 190 px at 2,001 depths', ok); }
// 4. In and out again gives the same picture.
{ const some = STOPS.map(s => s.s), first = some.map(pixels), back = [...some].reverse().map(pixels).reverse(); first.forEach((p, i) => { const d = diff(p, back[i]); check(`same picture after zooming in and back out: ${STOPS[i].name}`, d < .05, d.toFixed(3) + ' of 255'); }); }
// 5. No jumps: compare each small step with its neighbours, everywhere, including every level boundary.
{ const N = 720, step = []; let prev = null; for (let i = 0; i <= N; i++) { const p = pixels(S_MAX * Math.pow(S_MIN / S_MAX, i / N)); if (prev) step.push(diff(prev, p)); prev = p; }
  let worst = 0, where = 0, most = 0; for (let i = 3; i < step.length - 3; i++) { const near = [step[i - 3], step[i - 2], step[i + 2], step[i + 3]].sort((a, b) => a - b), k = step[i] / Math.max(near[2], 1.5); if (k > worst) { worst = k; where = i; } most = Math.max(most, step[i]); }
  const s = S_MAX * Math.pow(S_MIN / S_MAX, where / N); check(`no jump in ${N} steps from forest to atom`, worst < 2.2, `largest step is ${worst.toFixed(2)}x its neighbours, at ${s.toExponential(2)} m; biggest change ${most.toFixed(1)} of 255`); window.steps = step; }
{ let ok = true; for (let i = 0; i <= 3000; i++) { const H = S_MAX * Math.pow(S_MIN / S_MAX, i / 3000); if (Math.max(...LEVELS.map(l => l.alpha(H))) < .8) ok = false; } check('some level is always at least 80% visible', ok); }
// 6. Chlorophyll: formula, and geometry against bond lengths measured in crystals.
{ const { atoms, bonds } = buildChlorophyll(), n = {}; atoms.forEach(a => n[a.el] = (n[a.el] || 0) + 1); check('chlorophyll a is C55H72MgN4O5', n.C === 55 && n.H === 72 && n.Mg === 1 && n.N === 4 && n.O === 5, JSON.stringify(n));
  const d = (a, b) => Math.hypot(...a.p.map((v, i) => v - b.p[i])); const adj = atoms.map(() => new Set()); bonds.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
  let near = 9, pair = ''; atoms.forEach((a, i) => atoms.forEach((b, j) => { if (j <= i || adj[i].has(j) || [...adj[i]].some(k => adj[k].has(j))) return; const hh = (a.el === 'H') + (b.el === 'H'), x = d(a, b) + (hh === 2 ? .45 : hh ? 0 : -.35); if (x < near) { near = x; pair = `${a.name} ${b.name} ${d(a, b).toFixed(2)} Å`; } }));
  const val = {}; bonds.forEach(([a, b]) => { val[a] = (val[a] || 0) + 1; val[b] = (val[b] || 0) + 1; }); check('no carbon has more than four neighbours', atoms.every((a, i) => a.el !== 'C' || (val[i] >= 3 && val[i] <= 4))); check('no two unbonded atoms collide', near > 2.0, `tightest pair ${pair}`);
  const L = bonds.filter(([a, b]) => atoms[a].el === 'C' && atoms[b].el === 'C').map(([a, b]) => d(atoms[a], atoms[b])); check('carbon-carbon bonds are 1.33 to 1.60 Å', Math.min(...L) > 1.32 && Math.max(...L) < 1.61, `${Math.min(...L).toFixed(2)} to ${Math.max(...L).toFixed(2)}`); }
document.getElementById('sum').textContent = bad ? `${bad} of ${results.length} failed` : `All ${results.length} passed`; window.report = { bad, results };
