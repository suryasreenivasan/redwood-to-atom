// Frame times, honestly: every frame ends with a one-pixel read, so the GPU has really finished.
// (await import('/dev/bench.js')).bench()  draws the whole journey at a fixed picture size.
export async function bench({ w = 1536, h = 864, ratio = 1, n = 240, from = 0, to = 1 } = {}) {
  const j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4); j.freeze(true); W.resize(w, h, ratio);
  const draw = d => { W.render(j.sizeOf(d), d * 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (let i = 0; i <= 40; i++) draw(from + (to - from) * i / 40);                 // warm up: build and compile everything first
  const all = []; for (let i = 0; i < n; i++) { const d = from + (to - from) * i / (n - 1), t = performance.now(); draw(d); all.push(performance.now() - t); if (i % 30 === 29) await new Promise(r => setTimeout(r)); }
  const s = [...all].sort((a, b) => a - b), r1 = x => +x.toFixed(1);
  const stops = j.stopD.map((d, i) => { const t = []; for (let k = 0; k < 5; k++) { const a = performance.now(); draw(d); t.push(performance.now() - a); } return [j.STOPS[i].name, r1(t.sort((a, b) => a - b)[2])]; });
  W.resize(innerWidth, innerHeight, 1); j.freeze(false);
  return { size: `${w * ratio}x${h * ratio}`, average: r1(all.reduce((a, b) => a + b) / n), median: r1(s[n >> 1]), p95: r1(s[Math.floor(n * .95)]), worst: r1(s[n - 1]), stops: Object.fromEntries(stops) };
}
/** What each part of a frame costs at given view sizes: everything on, then with parts switched off. */
export async function parts(sizes = [150, 42, 2.6, .35, .05], { w = 1366, h = 768, reps = 9 } = {}) {
  const j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4); j.freeze(true); W.resize(w, h, 1); const out = {};
  const time = s => { const t = []; for (let k = 0; k < reps; k++) { const a = performance.now(); W.render(s, k * .1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } return +t.sort((a, b) => a - b)[reps >> 1].toFixed(1); };
  for (const s of sizes) { time(s); const o = out[s] = { all: time(s) }; W.fx = 1; o.noDof = time(s); W.fx = 0; o.noPost = time(s); W.fx = 2;
    for (const l of W.levels) if (l.group && l.alpha(s) > .004) { const kids = l.group.children.filter(c => c.visible); kids.forEach((c, i) => { c.visible = false; const t = time(s); c.visible = true; const cost = +(o.all - t).toFixed(1); if (cost > 1) o[`${l.id}[${l.group.children.indexOf(c)}] x${c.count ?? 1} tri${Math.round((c.geometry.index?.count ?? 0) / 3) * (c.count ?? 1)}`] = cost; }); }
    await new Promise(r => setTimeout(r)); }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false); return out;
}
