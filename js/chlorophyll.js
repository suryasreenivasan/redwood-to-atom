// Chlorophyll a, C55H72MgN4O5, built from bond lengths and angles. Unit: angstrom (0.1 nm). Magnesium is at the origin.
// The flat ring is laid out from standard porphyrin geometry; side chains and the phytol tail are then grown atom by atom.
// dev/test.html checks the result against the Protein Data Bank's chlorophyll a (component CLA).
const rad = Math.PI / 180, sub = (a, b) => a.map((v, i) => v - b[i]), plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const len = a => Math.hypot(...a), unit = a => a.map(v => v / len(a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function buildChlorophyll(T = {}) {
  const { a = 290, b = 240, c = 65, m = -66, e = 185, p3 = 232, p5 = 108 } = T; // side-chain twists, chosen so that nothing collides
  const atoms = [], bonds = [], id = {};
  const put = (name, el, p) => { id[name] = atoms.length; atoms.push({ name, el, p }); return name; };
  const P = n => atoms[id[n]].p, bond = (a, b, order = 1) => bonds.push([id[a], id[b], order]);
  put('MG', 'Mg', [0, 0, 0]);
  const turn = (x, y, k) => [[x, y, 0], [y, -x, 0], [-x, -y, 0], [-y, x, 0]][k]; // k quarter turns clockwise
  const num = [[1, 2, 3, 4], [6, 7, 8, 9], [11, 12, 13, 14], [16, 17, 18, 19]], meso = [5, 10, 15, 20];
  for (let k = 0; k < 4; k++) { const [a, b, c, d] = num[k].map(n => 'C' + n), wide = k === 3 ? .77 : .68, N = 'N' + 'ABCD'[k];
    put(N, 'N', turn(0, 2.06, k)); put(a, 'C', turn(-1.10, 2.86, k)); put(b, 'C', turn(-wide, 4.25, k)); put(c, 'C', turn(wide, 4.25, k)); put(d, 'C', turn(1.10, 2.86, k));
    put('C' + meso[k], 'C', turn(2.42, 2.42, k)); bond('MG', N); bond(N, a, k % 2 ? 1 : 1.5); bond(N, d, 1.5); bond(a, b, k === 3 ? 1 : 1.5); bond(b, c, k === 3 ? 1 : 1.5); bond(c, d, k === 3 ? 1 : 1.5); bond(d, 'C' + meso[k], 1.5); }
  bond('C5', 'C6', 1.5); bond('C10', 'C11', 1.5); bond('C15', 'C16', 1.5); bond('C20', 'C1', 1.5);
  const nb = n => bonds.filter(b => b[0] === id[n] || b[1] === id[n]).map(b => atoms[b[0] === id[n] ? b[1] : b[0]].p);
  const out = n => unit(nb(n).reduce((s, q) => plus(s, unit(sub(P(n), q))), [0, 0, 0]));
  const grow = (name, el, from, dir, l, order = 1) => { put(name, el, plus(P(from), unit(dir), l)); bond(from, name, order); return name; };
  // bond length l, bond angle and dihedral (degrees) relative to three placed atoms a-b-c
  const chain = (name, el, a, b, c, l, ang, dih, order = 1) => { const bc = unit(sub(P(c), P(b))), n = unit(cross(sub(P(b), P(a)), bc)), m = cross(n, bc), t = ang * rad, f = dih * rad;
    const p = plus(plus(plus(P(c), bc, -l * Math.cos(t)), m, l * Math.sin(t) * Math.cos(f)), n, l * Math.sin(t) * Math.sin(f)); put(name, el, p); bond(c, name, order); return name; };
  // fifth ring, fused between C13 and the meso carbon C15
  { const a = P('C13'), b = P('C15'), ab = unit(sub(b, a)), d = len(sub(b, a)); let nrm = [-ab[1], ab[0], 0]; if (nrm[0] * a[0] + nrm[1] * a[1] < 0) nrm = nrm.map(v => -v); const s = (d - 1.56) / 2, h = Math.sqrt(1.5 ** 2 - s * s);
    put('C131', 'C', plus(plus(a, ab, s), nrm, h)); put('C132', 'C', plus(plus(b, ab, -s), nrm, h)); bond('C13', 'C131'); bond('C131', 'C132'); bond('C132', 'C15'); }
  grow('O131', 'O', 'C131', out('C131'), 1.22, 2);
  for (const n of [2, 7, 12]) grow('C' + n + '1', 'C', 'C' + n, out('C' + n), 1.50);
  grow('C31', 'C', 'C3', out('C3'), 1.46); chain('C32', 'C', 'C2', 'C3', 'C31', 1.33, 126, 155, 2);
  grow('C81', 'C', 'C8', out('C8'), 1.50); chain('C82', 'C', 'C7', 'C8', 'C81', 1.53, 113, 95);
  const up = (n, z) => plus(out(n).map(v => v * .58), [0, 0, z * .815]);
  grow('C181', 'C', 'C18', up('C18', 1), 1.53); grow('C171', 'C', 'C17', up('C17', -1), 1.54);
  grow('C133', 'C', 'C132', up('C132', 1), 1.52); chain('O133', 'O', 'C131', 'C132', 'C133', 1.21, 124, e, 2); chain('O134', 'O', 'C131', 'C132', 'C133', 1.34, 111, e - 180); chain('C134', 'C', 'C132', 'C133', 'O134', 1.45, 116, 180);
  chain('C172', 'C', 'C18', 'C17', 'C171', 1.53, 113, a); chain('C173', 'C', 'C17', 'C171', 'C172', 1.51, 112, b); chain('O173', 'O', 'C171', 'C172', 'C173', 1.21, 125, 12, 2); chain('O174', 'O', 'C171', 'C172', 'C173', 1.34, 111, -168);
  // phytol: a 16-carbon chain with four methyl branches, gently bent
  const t = ['C171', 'C172', 'C173', 'O174'], p = (n, l, a, d, o) => { chain('P' + n, 'C', ...t.slice(-3), l, a, d, o); t.push('P' + n); };
  t.splice(0, 1); p(1, 1.45, 116, 178); p(2, 1.50, 111, 172); p(3, 1.34, 126, p3, 2); p(4, 1.51, 121, 180); p(5, 1.53, 113, p5); p(6, 1.53, 112, 176); p(7, 1.53, 113, 180); p(8, 1.53, 111, 172); p(9, 1.53, 114, 180); p(10, 1.53, 112, c); p(11, 1.53, 113, 178); p(12, 1.53, 111, 174); p(13, 1.53, 114, 180); p(14, 1.53, 112, 184); p(15, 1.53, 113, 176); p(16, 1.53, 111, 172);
  chain('P20', 'C', 'P1', 'P2', 'P3', 1.51, 123, 0); chain('P19', 'C', 'P5', 'P6', 'P7', 1.53, 111, m); chain('P18', 'C', 'P9', 'P10', 'P11', 1.53, 111, -58); chain('P17', 'C', 'P13', 'P14', 'P15', 1.53, 111, 54);
  // hydrogens fill the open bonds
  let h = 0; const H = (c, dir) => { const n = 'H' + ++h; put(n, 'H', plus(P(c), unit(dir), 1.09)); bond(c, n); };
  const heavy = atoms.filter(a => a.el === 'C').map(a => a.name);
  for (const c of heavy) { const bs = bonds.filter(b => b[0] === id[c] || b[1] === id[c]), q = nb(c), here = P(c), flat = bs.some(b => b[2] > 1), dirs = q.map(x => unit(sub(x, here)));
    if (flat) { if (q.length === 2) H(c, plus(dirs[0], dirs[1]).map(v => -v));
      else if (q.length === 1) { const other = atoms[bs[0][0] === id[c] ? bs[0][1] : bs[0][0]], far = nb(other.name).find(x => len(sub(x, here)) > .1), ax = dirs[0], side = unit(sub(sub(far, other.p), ax.map(v => v * sub(far, other.p).reduce((s, w, i) => s + w * ax[i], 0)))); for (const s of [1, -1]) H(c, plus(ax.map(v => v * -.5), side, s * .866)); } }
    else if (q.length === 3) H(c, dirs.reduce((s, d) => plus(s, d), [0, 0, 0]).map(v => -v));
    else if (q.length === 2) { const m = unit(plus(dirs[0], dirs[1]).map(v => -v)), n = unit(cross(dirs[0], dirs[1])); for (const s of [1, -1]) H(c, plus(m.map(v => v * .58), n, s * .816)); }
    else if (q.length === 1) { const ax = dirs[0], a = unit(cross(ax, Math.abs(ax[2]) < .8 ? [0, 0, 1] : [1, 0, 0])), b = cross(ax, a); for (let k = 0; k < 3; k++) { const f = (k * 120 + 60) * rad; H(c, plus(plus(ax.map(v => v * -.333), a, .943 * Math.cos(f)), b, .943 * Math.sin(f))); } } }
  return { atoms, bonds };
}
