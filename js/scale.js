// Pure helpers: no DOM, no WebGL. The tests import this file directly.
export const FOV = 35;                                   // vertical field of view, degrees
export const CAM = 1 / (2 * Math.tan(FOV * Math.PI / 360)); // camera distance when the view is 1 unit high
export const S_MAX = 150, S_MIN = 4.6e-10;               // metres across the short side of the screen

/** Height of the view, in metres at the focus plane, for a "short side" size s. */
export const viewHeight = (s, aspect) => aspect >= 1 ? s : s * Math.min(1.35, 1 / aspect);

/** The needle's skin lies this far in front of the target (metres), so it is nearer the camera than the target is. */
export const SKIN = 84e-6;
/** View height at the surface you are looking at: the skin until you reach the pore, then the things behind it. */
export const subjectHeight = H => H - SKIN / CAM * logFade(46e-6, 160e-6, H);

/** The scale bar: the longest 1-2-5 length that fits in maxPx. */
export function scaleBar(H, viewPx, maxPx) {
  const metresPerPx = H / viewPx, max = maxPx * metresPerPx;
  const p = Math.pow(10, Math.floor(Math.log10(max) + 1e-9));
  const m = [5, 2, 1].find(k => k * p <= max * (1 + 1e-9)) || 1;
  return { metres: m * p, px: m * p / metresPerPx };
}
export function formatLength(m) {
  const units = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']];
  for (const [u, n] of units) if (m >= u * 0.9999) return trim(m / u) + ' ' + n;
  return trim(m / 1e-9) + ' nm';
}
const trim = v => String(+v.toPrecision(3));
/** On-screen size divided by real size, taking a CSS pixel as 1/96 inch. */
export const magnification = (H, viewPx) => viewPx * 0.0254 / 96 / H;
export function formatMagnification(x) {
  if (x < 0.95) return '1/' + group(1 / x) + ' of life size';
  if (x < 1.5) return 'about life size';
  const names = [[1e9, ' billion'], [1e6, ' million']];
  for (const [n, w] of names) if (x >= n) return '×' + +(x / n).toPrecision(2) + w;
  return '×' + group(x);
}
const group = v => Number((+v.toPrecision(2)).toFixed(v < 10 ? 1 : 0)).toLocaleString('en-US');

const LIKE = [
  [50, 'the length of an Olympic pool'], [20, 'two city buses, end to end'], [10, 'the length of a city bus'],
  [5, 'the height of a giraffe'], [2, 'the height of a doorway'], [1, 'a long stride'], [.5, 'your elbow to your fingertips'],
  [.2, 'the length of a pencil'], [.1, 'the width of a hand'], [.05, 'the length of a thumb'], [.02, 'the width of a thumb'],
  [.01, 'the width of a fingernail'], [5e-3, 'a grain of rice, end to end'], [2e-3, 'the thickness of a coin'], [1e-3, 'a pinhead'],
  [5e-4, 'a fine pencil line'], [2e-4, 'two sheets of paper, stacked'], [1e-4, 'the thickness of a sheet of paper'],
  [5e-5, 'the width of a fine human hair'], [2e-5, 'a large pollen grain'], [1e-5, 'a little more than a red blood cell'],
  [5e-6, 'a strand of spider silk'], [2e-6, 'the length of a typical bacterium'], [1e-6, 'the width of a typical bacterium'],
  [5e-7, 'one wavelength of green light'], [2e-7, 'the smallest thing a light microscope can separate'], [1e-7, 'a flu virus'],
  [5e-8, 'a small virus'], [2e-8, 'a ribosome'], [1e-8, 'a large protein'], [5e-9, 'the thickness of a cell membrane'],
  [2e-9, 'the width of a DNA double helix'], [1e-9, 'one sugar molecule'], [5e-10, 'two water molecules, side by side'],
  [2e-10, 'the bond from magnesium to nitrogen'], [1e-10, 'the diameter of a hydrogen atom'], [5e-11, 'the radius of a hydrogen atom']];
export const comparison = m => LIKE.reduce((a, b) => Math.abs(Math.log(b[0] / m)) < Math.abs(Math.log(a[0] / m)) ? b : a)[1];

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Fade that is even in log scale: 0 at size `from`, 1 at size `to`. Works in either direction. */
export const logFade = (from, to, H) => smooth(Math.log(from), Math.log(to), Math.log(H));
/** Smooth curve through [size, ...values] keys, eased in log scale. */
export function track(keys, s) {
  const l = Math.log(s);
  if (s >= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (s >= keys[i][0]) {
    const a = keys[i - 1], b = keys[i], t = smooth(Math.log(a[0]), Math.log(b[0]), l);
    return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
  }
  return keys[keys.length - 1].slice(1);
}
export function rng(seed) { // mulberry32: every tree, cell and lipid comes from a fixed seed
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
