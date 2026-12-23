// In the page's console: (await import('/dev/sheet.js')).sheet('name', [150, 42, ...]) draws each view size into one picture.
export async function sheet(name, sizes, { w = 640, h = 360, cols = 2, crop } = {}) {
  const j = window.journey, W = j.world; j.freeze(true); W.resize(w, h, 1); const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(sizes.length / cols); const x = c.getContext('2d'); const times = [];
  sizes.forEach((s, i) => { const t = performance.now(); W.render(s, 0); x.drawImage(W.renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h); times.push([+s.toPrecision(3), Math.round(performance.now() - t), W.drawn.map(d => d[0] + ':' + d[1].toFixed(2)).join(' ')]); x.fillStyle = '#fff'; x.font = '13px sans-serif'; x.fillText(s.toExponential(1) + ' m', (i % cols) * w + 6, Math.floor(i / cols) * h + 16); });
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); await fetch('/shot?name=' + name + '.jpg', { method: 'POST', body: b }); W.resize(innerWidth, innerHeight, 1); j.freeze(false); return times;
}
/** One full-size picture for each size: name-0.jpg, name-1.jpg ... */
export async function each(name, sizes, { w = 1920, h = 1080, time = 0 } = {}) {
  const j = window.journey, W = j.world; j.freeze(true); W.resize(w, h, 1);
  for (const [i, s] of sizes.entries()) { W.render(s, time); const b = await new Promise(r => W.renderer.domElement.toBlob(r, 'image/jpeg', .92)); await fetch(`/shot?name=${name}-${i}.jpg`, { method: 'POST', body: b }); }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false);
}
/** Look at a baked texture: texture(t, 'name'). mode 1 shows colour on grey, 2 raw rgb, 3 alpha only. */
export async function texture(t, name, { w = 1024, h = 1024, mode = 1 } = {}) {
  const { THREE } = await import('/js/gfx.js'), r = window.journey.world.renderer, s = new THREE.Scene(); window.journey.freeze(true); r.setPixelRatio(1); r.setSize(w, h, false);
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: t } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 v; uniform sampler2D t; void main(){ vec4 c=texture2D(t,v); gl_FragColor=vec4(${mode === 1 ? 'mix(vec3(.5),c.rgb,c.a)' : mode === 2 ? 'c.rgb' : 'vec3(c.a)'},1.); }` })));
  r.setRenderTarget(null); r.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); const b = await new Promise(q => r.domElement.toBlob(q, 'image/jpeg', .9)); await fetch('/shot?name=' + name + '.jpg', { method: 'POST', body: b }); window.journey.world.resize(innerWidth, innerHeight, 1); window.journey.freeze(false);
}
/** Start a list of jobs a moment from now, then write name.txt, so that whoever waits for the pictures knows when they are all there. */
export function later(name, job) { setTimeout(async () => { let note; try { note = await job(); } catch (e) { note = 'failed: ' + e.stack; } const gl = window.journey.world.renderer.getContext(); await fetch('/shot?name=' + name + '.txt', { method: 'POST', body: JSON.stringify({ gl: gl.getError(), note }) }); }, 300); }
/** The refined still picture at each size, beside the first one: name-0.jpg ... */
export async function refined(name, sizes, { w = 1366, h = 768, n = 64, scale = 1, crop } = {}) {
  const j = window.journey, W = j.world, gl = W.renderer.getContext(), px = new Uint8Array(4), out = []; j.freeze(true); W.fx = 2; W.resize(w, h, 1); const [x0, y0, cw, ch] = crop || [0, 0, w, h], c = document.createElement('canvas'); c.width = 2 * cw * scale + 6; c.height = ch * scale; const x = c.getContext('2d');
  for (const [i, s] of sizes.entries()) { const t = []; for (let k = 0; k <= n; k++) { const a = performance.now(); W.refine(s, 0, k); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); if (k === 0 || k === n) x.drawImage(W.renderer.domElement, x0, y0, cw, ch, k ? cw * scale + 6 : 0, 0, cw * scale, ch * scale); if (k % 8 === 7) await new Promise(r => setTimeout(r)); }
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)); await fetch(`/shot?name=${name}-${i}.jpg`, { method: 'POST', body: b }); out.push([+s.toPrecision(3), Math.round(t[0]), Math.round(t.slice(2).reduce((a, b) => a + b) / (n - 1))]); }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false); return out;
}
