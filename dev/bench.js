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
/** What each part of a frame costs at one view size: with and without it, in turn. Milliseconds, and the share of the whole. */
export async function parts(s, { w = 1366, h = 768, reps = 7, kids = true } = {}) {
  const j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4), mid = a => a.sort((x, y) => x - y)[a.length >> 1]; j.freeze(true); W.resize(w, h, 1); const out = {};
  const one = k => { const a = performance.now(); W.render(s, k * .1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; }; for (let k = 0; k < 4; k++) one(k);
  const cost = (off, on) => { const d = [], a = []; for (let k = 0; k < reps; k++) { const x = one(k); off(); const y = one(k); on(); d.push(x - y); a.push(x); } out.all = +mid(a).toFixed(1); return +mid(d).toFixed(1); };
  out.dof = cost(() => { W.fx = 1; }, () => { W.fx = 2; }); out.dofAoShafts = cost(() => { W.fx = 0; }, () => { W.fx = 2; });
  for (const l of W.levels) if (l.group && l.alpha(s) > .004) { const f = l.alpha; out['level ' + l.id] = cost(() => { l.alpha = () => 0; }, () => { l.alpha = f; }); if (kids) for (const [i, c] of l.group.children.entries()) { if (!c.visible) continue; const v = cost(() => { c.visible = false; }, () => { c.visible = true; }); if (Math.abs(v) > 1) out[`  ${l.id}[${i}]`] = v; } }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false); return out;
}
/** Two versions on one page, frame by frame in turn, so that whatever else the computer is doing slows both alike. */
export async function versus(url, { w = 1366, h = 768, n = 60, stops = true, fx, only } = {}) {
  let f = document.getElementById('other'); if (!f) { f = document.createElement('iframe'); f.id = 'other'; f.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:300px;opacity:.01;pointer-events:none'; f.src = url; document.body.append(f); await new Promise(r => { f.onload = r; }); while (!f.contentDocument.body.dataset.ready) await new Promise(r => setTimeout(r, 300)); }
  const both = [f.contentWindow.journey, window.journey], px = new Uint8Array(4), r1 = x => +x.toFixed(1); both.forEach(j => { j.freeze(true); j.world.resize(w, h, 1); }); if (fx !== undefined) window.journey.world.fx = fx;
  const draw = (j, d) => { const gl = j.world.renderer.getContext(), t = performance.now(); j.world.render(j.sizeOf(d), d * 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  const names = window.journey.STOPS.map(s => s.name).filter((_, i) => !only || only.includes(i)), list = stops ? window.journey.stopD.filter((_, i) => !only || only.includes(i)) : Array.from({ length: n }, (_, i) => i / (n - 1)), out = [];
  for (const d of list) { const t = [[], []]; for (let k = 0; k < (stops ? 9 : 4); k++) both.forEach((j, i) => { const x = draw(j, d); if (k) t[i].push(x); }); out.push(t.map(a => a.sort((x, y) => x - y)[a.length >> 1])); await new Promise(r => setTimeout(r)); }
  both.forEach(j => j.world.resize(innerWidth, innerHeight, 1)); const mean = i => r1(out.reduce((a, b) => a + b[i], 0) / out.length); return { old: mean(0), now: mean(1), each: stops ? Object.fromEntries(out.map((o, i) => [names[i], o.map(r1)])) : undefined };
}
/** Where the time goes at each stop: everything; no effects; no lighting (flat colour only); a tiny picture (geometry and calls only). */
export async function split(sizes, { w = 1366, h = 768, reps = 5 } = {}) {
  const { G } = await import('/js/gfx.js'), j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4), out = {}; j.freeze(true);
  const one = s => { const a = performance.now(); W.render(s, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; }, best = a => +a.sort((x, y) => x - y)[Math.floor(a.length / 3)].toFixed(1);
  for (const s of sizes) { const t = [[], [], [], []]; W.resize(w, h, 1); one(s); for (let k = 0; k < reps; k++) { t[0].push(one(s)); W.fx = 0; t[1].push(one(s)); G.uBake.value = 1; t[2].push(one(s)); G.uBake.value = 0; W.fx = 2; } W.resize(64, 36, 1); one(s); for (let k = 0; k < reps; k++) t[3].push(one(s)); W.renderer.info.autoReset = false; W.renderer.info.reset(); W.render(s, 0); out[+s.toPrecision(3)] = [...t.map(best), Math.round(W.renderer.info.render.triangles / 1e3) + 'k', W.renderer.info.render.calls]; W.renderer.info.autoReset = true; await new Promise(r => setTimeout(r)); }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false); return out;
}
/** Every quality level the page can pick, at every stop, in turn: { '1/2': { mean, each: [ms, ...] }, ... } (sharpness / effects). */
export async function ladder({ w = 1366, h = 768, reps = 5, levels } = {}) {
  const j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4), r1 = x => +x.toFixed(1), out = {}; j.freeze(true);
  const one = d => { const a = performance.now(); W.render(j.sizeOf(d), d * 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
  for (const [ratio, fx] of levels || j.LEVELS) { W.fx = fx; W.resize(w, h, ratio); const each = []; for (const d of j.stopD) { one(d); const t = []; for (let k = 0; k < reps; k++) t.push(one(d)); each.push(r1(t.sort((a, b) => a - b)[reps >> 1])); await new Promise(r => setTimeout(r)); } out[`${ratio}/${fx}`] = { mean: r1(each.reduce((a, b) => a + b) / each.length), each }; }
  W.fx = 2; W.resize(innerWidth, innerHeight, 1); j.freeze(false); return out;
}
