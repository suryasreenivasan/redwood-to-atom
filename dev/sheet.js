// In the page's console: (await import('/dev/sheet.js')).sheet('name', [150, 42, ...]) draws each view size into one picture.
export async function sheet(name, sizes, { w = 640, h = 360, cols = 2, crop } = {}) {
  const j = window.journey, W = j.world; j.freeze(true); W.resize(w, h, 1); const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(sizes.length / cols); const x = c.getContext('2d'); const times = [];
  sizes.forEach((s, i) => { const t = performance.now(); W.render(s, 0); x.drawImage(W.renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h); times.push([+s.toPrecision(3), Math.round(performance.now() - t), W.drawn.map(d => d[0] + ':' + d[1].toFixed(2)).join(' ')]); x.fillStyle = '#fff'; x.font = '13px sans-serif'; x.fillText(s.toExponential(1) + ' m', (i % cols) * w + 6, Math.floor(i / cols) * h + 16); });
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); await fetch('/shot?name=' + name + '.jpg', { method: 'POST', body: b }); W.resize(innerWidth, innerHeight, 1); j.freeze(false); return times;
}
