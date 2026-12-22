// Draws the README animation frame by frame: (await import('/dev/film.js')).film()  then  python dev/make_gif.py
import { STOPS } from '../js/stops.js';
import { S_MAX, S_MIN, scaleBar, formatLength, subjectHeight } from '../js/scale.js';
export async function film({ n = 130, w = 960, h = 540 } = {}) {
  const j = window.journey, W = j.world; j.freeze(true); W.resize(w, h, 1); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  for (let i = 0; i < n; i++) { const t = Math.min(1, i / (n - 12)), s = S_MAX * Math.pow(S_MIN / S_MAX, t); W.render(s, 0); x.drawImage(W.renderer.domElement, 0, 0); const g = x.createLinearGradient(0, h, 0, h - 170); g.addColorStop(0, 'rgba(7,14,10,.85)'); g.addColorStop(1, 'rgba(7,14,10,0)'); x.fillStyle = g; x.fillRect(0, h - 170, w, 170);
    const b = scaleBar(subjectHeight(W.H), h, 200), stop = STOPS.reduce((a, q) => Math.abs(Math.log(q.s / s)) < Math.abs(Math.log(a.s / s)) ? q : a); x.strokeStyle = x.fillStyle = '#f3f6ec'; x.lineWidth = 3; x.beginPath(); x.moveTo(30, h - 46); x.lineTo(30, h - 32); x.lineTo(30 + b.px, h - 32); x.lineTo(30 + b.px, h - 46); x.stroke(); x.font = '600 26px "Segoe UI",sans-serif'; x.fillText(formatLength(b.metres), 44 + b.px, h - 30); x.font = '36px "Palatino Linotype",Georgia,serif'; x.fillText(stop.title, 28, h - 66);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); await fetch(`/shot?name=film-${String(i).padStart(3, '0')}.jpg`, { method: 'POST', body: blob }); }
  W.resize(innerWidth, innerHeight, 1); j.freeze(false); return n;
}
