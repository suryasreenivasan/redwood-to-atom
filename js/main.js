import { World } from './world.js';
import { settled } from './gfx.js';
import { STOPS } from './stops.js';
import { S_MAX, S_MIN, subjectHeight, scaleBar, formatLength, magnification, formatMagnification, comparison, clamp, smooth } from './scale.js';

const $ = id => document.getElementById(id), { loading } = window, canvas = $('view'), params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)'), small = Math.min(screen.width, screen.height) < 600;
const T0 = Math.log(S_MAX), T1 = Math.log(S_MIN), depthOf = s => (T0 - Math.log(s)) / (T0 - T1), sizeOf = d => Math.exp(T0 + (T1 - T0) * d);
const quality = +params.get('q') || (small ? .55 : 1);
/** Kept once the page has been painted. */
const paint = () => new Promise(r => { const t = setTimeout(r, 80); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); });
if (!document.hidden) await paint(); // the loading screen comes first: starting the graphics card can take a while
let world;
try { world = new World(canvas, { quality }); } catch (e) { loading.fail('webgl'); throw e; }
const gl = world.renderer.getContext();
canvas.addEventListener('webglcontextlost', () => { frozen = true; loading.fail('lost'); });

const view = { d: 0, target: 0, ox: 0, oy: 0, tx: 0, ty: 0 };   // d runs from 0 (forest) to 1 (atom), evenly in powers of ten
let playing = null, dirty = true, shown = -1, frozen = params.has('still');
// Quality levels: how many pixels to draw for each point of the screen, and which effects (2: all, 1: no depth of field, 0: no contact shade or shafts).
// The page starts at the level this device can manage and steps up or down as it goes. The sharpest levels are for fast computers with fine screens.
const SHARP = [...new Set((small ? [1.6, 1.3, 1.05, .9, .75] : [2, 1.6, 1.25, 1, .85, .72, .6]).map(r => Math.min(devicePixelRatio || 1, quality < .5 ? 1 : 9, r)))], FULL = SHARP.length - 1;
const LEVELS = SHARP.map(r => [r, 2]).concat([[small ? .75 : .6, 1], [small ? .65 : .5, 0]]), REST = Math.max(0, SHARP.findIndex(r => r <= (small ? 1.6 : 1.25)));
// Whenever the view comes to rest, the page draws the same picture again and again with slightly different light, eye and pixels, and shows the average.
const PASSES = small ? 40 : 64, FADE = .24;
let level = frozen ? 0 : FULL, at_rest = false, pass = 0, since = 0, ghost = 0, from = 1;
const stopD = STOPS.map(s => clamp(depthOf(s.s)));

const ratioOf = l => LEVELS[l][0];
function resize() { const l = at_rest ? Math.min(level, REST) : level; world.fx = LEVELS[l][1]; world.resize(innerWidth, innerHeight, ratioOf(l)); dirty = true; }
function setLevel(l) { level = Math.max(0, Math.min(LEVELS.length - 1, l)); resize(); }
const wake = () => { dirty = true; };
function go(d, { instant = still.matches, keep } = {}) { view.target = clamp(d); if (instant) view.d = view.target; if (!keep) stop(); wake(); }
function stop() { if (!playing) return; playing = null; label(); }
function label() { $('play').firstChild.textContent = playing ? 'Pause' : view.d > .985 ? 'Play it again' : view.d > .02 ? 'Keep going' : 'Play the whole journey'; }
function play() { if (playing) return stop(); if (view.d > .985) go(0, { instant: true }); playing = { hold: 1.4 }; view.target = view.d; label(); wake(); }

// text, scale bar and slider
STOPS.forEach((s, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = s.name; b.setAttribute('aria-label', s.name); b.onclick = () => go(stopD[i]); li.append(b); $('stops').append(li); });
const phone = matchMedia('(max-width:720px),(max-height:480px)');
function layoutStops() { // evenly in depth, but never closer than one line of text or, on a phone, than a finger needs
  const h = $('stops').clientHeight, gap = Math.min(phone.matches ? 44 : 23, h / (STOPS.length - 1)), y = stopD.map(d => d * h); for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + gap); let over = y[y.length - 1] - h; for (let i = y.length - 1; i >= 0 && over > 0; i--) { y[i] = Math.min(y[i], h - (y.length - 1 - i) * gap); }
  $('stops').style.setProperty('--row', gap + 'px'); [...$('stops').children].forEach((li, i) => { li.style.top = y[i] + 'px'; }); }
$('more').onclick = () => { const open = document.body.classList.toggle('reading'); $('more').setAttribute('aria-expanded', open); };
let swapTimer;
function hud() {
  const s = sizeOf(view.d), H = subjectHeight(world.H), max = Math.min(190, innerWidth * (phone.matches && innerWidth > innerHeight ? .16 : .4)), bar = scaleBar(H, world.h, max);
  $('bar').firstElementChild.style.width = bar.px + 'px'; $('barLabel').textContent = formatLength(bar.metres);
  $('like').textContent = comparison(bar.metres).replace(/^./, c => c.toUpperCase()); $('mag').textContent = formatMagnification(magnification(H, world.h));
  if (document.activeElement !== $('zoom') || !dragging) $('zoom').value = Math.round(view.d * 1000); $('zoom').setAttribute('aria-valuetext', `${formatLength(s)} across`);
  let best = 0; stopD.forEach((d, i) => { if (Math.abs(d - view.d) < Math.abs(stopD[best] - view.d)) best = i; });
  if (best !== shown) { const first = shown < 0; shown = best; const put = () => { const q = STOPS[shown]; $('title').textContent = q.title; $('text').textContent = q.text; $('note').textContent = q.note; $('card').classList.remove('swap'); };
    [...$('stops').querySelectorAll('button')].forEach((b, i) => i === best ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); clearTimeout(swapTimer); if (first || still.matches || frozen) put(); else { $('card').classList.add('swap'); swapTimer = setTimeout(put, 260); } }
}

// input: wheel, drag, pinch, slider, keys
let dragging = false; const fingers = new Map(); let pinch = 0;
canvas.addEventListener('wheel', e => { e.preventDefault(); const px = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY; go(view.target - clamp(px, -240, 240) * (e.ctrlKey ? .0009 : .00011), { instant: false }); }, { passive: false });
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
canvas.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) go(view.target + Math.log(l / pinch) / (T0 - T1) * 1.6, { instant: false }); pinch = l; }
  else if (fingers.size === 1) { view.ty = clamp(view.ty + dx * .0022, -.6, .6); view.tx = clamp(view.tx + dy * .0018, -.3, .4); wake(); } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('dblclick', () => { view.tx = view.ty = 0; wake(); });
$('zoom').addEventListener('input', e => { dragging = true; go(e.target.value / 1000); }); $('zoom').addEventListener('change', () => { dragging = false; });
const step = k => { const at = view.target, eps = .004; go(k > 0 ? stopD.find(d => d > at + eps) ?? 1 : [...stopD].reverse().find(d => d < at - eps) ?? 0); };
addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey) return; const onButton = e.target.closest?.('button'); const k = e.key; let used = true;
  if (k === 'ArrowDown' || k === '+' || k === '=') go(view.target + .012); else if (k === 'ArrowUp' || k === '-' || k === '_') go(view.target - .012);
  else if (k === 'ArrowRight' || k === 'PageDown') step(1); else if (k === 'ArrowLeft' || k === 'PageUp') step(-1); else if (k === 'Home') go(0); else if (k === 'End') go(1);
  else if (k === ' ' && !onButton) play(); else if (k === 'Escape') { stop(); view.tx = view.ty = 0; wake(); } else used = false; if (used) e.preventDefault(); });
$('play').onclick = play; $('in').onclick = () => step(1); $('out').onclick = () => step(-1);
addEventListener('resize', () => { resize(); layoutStops(); }); still.addEventListener('change', wake);

// one frame: ease towards the target, or follow the journey
let last = 0, slow = 0, n = 0, clock = 0, idle = 0, calm = 0, climbs = 0, climbed = 0, dropped = 0, floor = LEVELS.length - 1;
function advance(dt) {
  if (playing) {
    if (playing.hold > 0) playing.hold -= dt;
    else if (still.matches) { const next = stopD.find(d => d > view.d + .004); if (next === undefined) stop(); else { view.d = view.target = next; playing.hold = 6; } }
    else { let near = 1; for (const d of stopD) near = Math.min(near, Math.abs(d - view.d)); view.d = clamp(view.d + dt * .0165 * (.34 + .9 * smooth(0, .026, near))); view.target = view.d; if (view.d >= 1) stop(); }
  } else { const k = 1 - Math.exp(-dt * 5.5); view.d += (view.target - view.d) * k; if (Math.abs(view.target - view.d) < 1e-5) view.d = view.target; }
  const k = 1 - Math.exp(-dt * 9); view.ox += (view.tx - view.ox) * k; view.oy += (view.ty - view.oy) * k;
}
const time = () => still.matches || frozen ? 0 : clock, turn = () => { world.orbit.x = view.ox; world.orbit.y = view.oy; };
function draw() { turn(); world.render(sizeOf(view.d), time()); hud(); }
/** One more pass over a still picture, until there are enough of them or, on a slow device, until several seconds have gone by. */
function refine(t) { if (dirty) { pass = 0; since = t; dirty = false; } if (pass > PASSES || (pass > 24 && t - since > 7000) || (pass && !document.body.dataset.ready)) return; turn(); world.refine(sizeOf(view.d), time(), pass++); if (pass === 1) hud(); }
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000, dt = Math.min(.12, raw); last = t; if (frozen) return;
  const before = view.d, ox = view.ox, oy = view.oy; advance(dt);
  const moving = view.d !== before || Math.abs(view.ox - ox) + Math.abs(view.oy - oy) > 1e-5 || playing || fingers.size; calm = moving ? 0 : calm + dt;
  const wind = still.matches ? 0 : 1 - smooth(1, 2.2, calm); clock += dt * wind; // the wind drops when nobody moves, so that the picture can be refined
  const busy = moving || (wind > 0 && sizeOf(view.d) > 6);
  if (busy) { idle = 0; if (at_rest) { at_rest = false; if (pass > 4) { ghost = FADE; from = sizeOf(before); } resize(); } }
  else { n = slow = 0; idle += dt; if (!at_rest && idle > .12) { at_rest = true; ghost = 0; resize(); } if (at_rest) return refine(t); if (!dirty && !ghost) return; }
  dirty = false; draw(); if (ghost > 0) { ghost = Math.max(0, ghost - dt); world.linger(smooth(0, FADE, ghost), from); } if (playing) label(); if (busy) adapt(raw);
}
/** Too slow for a while: a level down. Room to spare for a good while: a level up, but give up on that after a few failures. */
const cost = l => .12 + .88 * (ratioOf(l) / ratioOf(0)) ** 2; // how long a picture takes at a level, compared with the best one; measured
function adapt(raw) {
  if (raw > .25 || document.hidden || !document.body.dataset.ready) return; n++; slow += raw; if (n < 24) return; const avg = slow / n;
  if (dropped && level > FULL && avg > dropped * .93) { floor = level - 1; dropped = n = slow = 0; setLevel(floor); } // fewer effects did not help here, so have them back
  else if (avg > 1 / 32) { if (climbed) { climbs++; climbed = 0; } n = slow = 0; if (level < floor) { dropped = avg; setLevel(Math.min(floor, level + (avg > 1 / 26 && level < FULL - 1 ? 2 : 1))); } }
  else if (n >= 72) { climbed = dropped = 0; if (level > 0 && climbs < 4 && avg * cost(level - 1) / cost(level) < .0225) { climbed = 1; setLevel(level - 1); } n = slow = 0; }
}
// Loading. Everything is made here, in the page, so it is done in steps and the page is painted in between.
let painted = performance.now(), steps = 0;
/** Let the page be painted, unless it just was. A hidden page is not painted, so there is nothing to wait for. */
async function breathe() {
  if (!document.hidden && performance.now() - painted > 40) { await paint(); painted = performance.now(); }
  if (gl.isContextLost()) throw new Error('The graphics context was lost.');
}
const part = next => { if (next) loading.step(steps++, next); return breathe(); };
/** Time some pictures of the forest and start at the level that should reach about 40 a second. The first ones are small, and a device that is slow even at those is not asked for more. */
async function startLevel() {
  let t; for (const name of ['The first picture', 'Finding the right sharpness']) { await part(name); const from = performance.now(); draw(); await settled(world.renderer); t = performance.now() - from; }
  if (t > 45) return; setLevel(0); const px = new Uint8Array(4), best = [];
  for (let i = 0; i < 4; i++) { await breathe(); const from = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) best.push(performance.now() - from); }
  t = Math.min(...best); let l = 0; while (l < FULL && t * cost(l) > 28) l++; setLevel(l);
}
async function start() {
  resize(); layoutStops(); const at = parseFloat(params.get('at')); if (at >= 0) view.d = view.target = clamp(at);
  await world.ahead(world.levels[0], part); if (frozen) draw(); else await startLevel();
  draw(); label(); loading.finish(); requestAnimationFrame(frame);
  window.journey = { world, LEVELS, get level() { return level; }, setLevel, view, stopD, STOPS, sizeOf, depthOf, go, advance, draw, hud, freeze: v => { frozen = v; }, get steps() { return steps; } };
}
start().then(async () => { // the deeper levels follow in the background, nearest first
  for (const l of world.levels) { if (l.ready) continue; await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 900 })); await world.ahead(l, breathe); }
  dirty = true; document.body.dataset.ready = '1';
}).catch(e => { if (gl.isContextLost()) return loading.fail('lost'); if (!window.journey) loading.fail('broke'); throw e; });
