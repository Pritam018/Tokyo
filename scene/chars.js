'use strict';
// Flat bean-head cartoon cast drawn on canvas: plum ink outline, stick limbs, no blush (skill: characters).
const INK = '#241726', SKIN = '#ffe2c2';
const CAST = {
  explorer: { coat: '#f08a2c', pants: '#3b5b9a', hat: 'cap', hc: '#e2453c' },
  engineer: { coat: '#3f6fb5', pants: '#3b3f52', hat: 'hard', hc: '#ffcf33' },
  engineer2: { coat: '#5d7a3a', pants: '#4a3b2a', hat: 'hard', hc: '#ffffff' },
  monk: { coat: '#c9772f', pants: '#c9772f', hat: null },
  neighbor: { coat: '#7b5ac9', pants: '#3b3f52', hat: 'hair', hc: '#4a3020' },
  kid: { coat: '#e2453c', pants: '#2f5f6a', hat: 'hair', hc: '#241726' },
  swimmer: { coat: '#ffe2c2', pants: '#2f7fd0', hat: 'swim', hc: '#ffcf33' },
};
const spriteCache = new Map();
function makeTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; draw(g);
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
const cached = (key, w, h, draw) => { if (!spriteCache.has(key)) spriteCache.set(key, makeTex(w, h, draw)); return spriteCache.get(key); };
const shape = (g, fill, path, lw = 13) => { g.beginPath(); path(); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
const line = (g, pts, lw = 17) => { g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
const dot = (g, x, y, r, c = INK) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); };

// pose: idle | walk | up | point | pray | hold | umbrella | sit     face: calm | wow | happy | worry
function drawPerson(g, who, pose, face, step, blink) {
  const k = CAST[who], cx = 300, sit = pose === 'sit', drop = sit ? 140 : 0, bob = pose === 'walk' ? Math.abs(Math.sin(step)) * 22 : 0;
  g.translate(0, drop - bob);
  const sw = pose === 'walk' ? Math.sin(step) * 70 : 0;
  for (const s of [-1, 1]) { const foot = sit ? [cx + s * 150, 835] : [cx + s * 55 + s * sw, 960 + bob - (pose === 'walk' ? Math.max(0, s * Math.cos(step)) * 45 : 0)];
    line(g, [[cx + s * 40, 740], [cx + s * 62, sit ? 760 : 860], foot], 30);
    shape(g, '#4a3426', () => g.ellipse(foot[0] + s * 18, foot[1], 40, 22, 0, 0, 7), 11); }
  const arm = s => ({ up: [[cx + s * 150, 540], [cx + s * 195, 380]], pray: [[cx + s * 150, 690], [cx + s * 16, 590]],
    point: s > 0 ? [[cx + 170, 560], [cx + 255, 470]] : [[cx - 130, 690], [cx - 120, 760]],
    hold: s > 0 ? [[cx + 170, 660], [cx + 190, 540]] : [[cx - 130, 690], [cx - 120, 760]],
    umbrella: s > 0 ? [[cx + 150, 640], [cx + 75, 560]] : [[cx - 130, 690], [cx - 130, 750]],
  }[pose] || [[cx + s * 130, 660], [cx + s * 125 - s * sw * .6, 750]]);
  const drawArm = s => { const [e, h] = arm(s); line(g, [[cx + s * 72, 565], e, h], 22); dot(g, h[0], h[1], 24); };
  drawArm(-1);
  shape(g, k.coat, () => { g.moveTo(cx - 82, 540); g.bezierCurveTo(cx - 128, 620, cx - 120, 760, cx - 70, 762); g.lineTo(cx + 70, 762); g.bezierCurveTo(cx + 120, 760, cx + 128, 620, cx + 82, 540); });
  g.fillStyle = 'rgba(70,40,110,.22)'; g.beginPath(); g.ellipse(cx + 55, 660, 45, 92, -.15, 0, 7); g.fill();
  shape(g, k.pants, () => { g.moveTo(cx - 100, 700); g.lineTo(cx + 100, 700); g.quadraticCurveTo(cx + 100, 768, cx + 66, 764); g.lineTo(cx - 66, 764); g.quadraticCurveTo(cx - 100, 768, cx - 100, 700); }, 11);
  if (pose === 'umbrella') { line(g, [[cx + 75, 600], [cx + 40, 90]], 12);
    shape(g, '#e2453c', () => { g.moveTo(cx - 240, 190); g.quadraticCurveTo(cx + 20, -120, cx + 300, 190); g.quadraticCurveTo(cx + 210, 140, cx + 120, 190); g.quadraticCurveTo(cx + 30, 140, cx - 60, 190); g.quadraticCurveTo(cx - 150, 140, cx - 240, 190); }); }
  // head
  const hy = 370;
  shape(g, SKIN, () => { g.moveTo(cx, hy - 182); g.bezierCurveTo(cx + 140, hy - 190, cx + 200, hy - 40, cx + 178, hy + 60); g.bezierCurveTo(cx + 155, hy + 180, cx - 150, hy + 185, cx - 176, hy + 62); g.bezierCurveTo(cx - 198, hy - 45, cx - 135, hy - 190, cx, hy - 182); }, 14);
  g.fillStyle = 'rgba(190,100,90,.17)'; g.beginPath(); g.ellipse(cx + 118, hy + 30, 46, 110, .2, 0, 7); g.fill();
  const ey = hy + 6;
  for (const s of [-1, 1]) { const x = cx + s * 66 - 10;
    if (blink || face === 'happy') line(g, [[x - 26, ey + 6], [x, ey - (face === 'happy' ? 24 : -4)], [x + 26, ey + 6]], 12);
    else if (face === 'wow') { shape(g, '#fff', () => g.ellipse(x, ey - 6, 34, 42, 0, 0, 7), 9); dot(g, x, ey - 4, 12); }
    else { dot(g, x, ey, 20); line(g, [[x - 26, ey - 18], [x + 26, ey - 18 - (face === 'worry' ? s * 14 : 0)]], 11); }
    if (face === 'wow' || face === 'worry') line(g, [[x - 30, ey - 75 + s * 8], [x + 30, ey - 75 - s * 8]], 12); }
  if (face === 'wow') shape(g, '#5a1e28', () => g.ellipse(cx - 10, hy + 92, 34, 44, 0, 0, 7), 10);
  else if (face === 'happy') shape(g, '#5a1e28', () => { g.moveTo(cx - 62, hy + 70); g.quadraticCurveTo(cx - 10, hy + 165, cx + 42, hy + 70); }, 10);
  else line(g, [[cx - 42, hy + 92], [cx - 10, hy + (face === 'worry' ? 66 : 100)], [cx + 24, hy + 90]], 11);
  if (k.hat === 'cap') { shape(g, k.hc, () => { g.moveTo(cx - 168, hy - 78); g.bezierCurveTo(cx - 140, hy - 235, cx + 140, hy - 235, cx + 168, hy - 78); }); shape(g, k.hc, () => g.ellipse(cx - 120, hy - 82, 110, 24, -.08, 0, 7)); }
  if (k.hat === 'hard') { shape(g, k.hc, () => { g.moveTo(cx - 180, hy - 88); g.bezierCurveTo(cx - 170, hy - 275, cx + 170, hy - 275, cx + 180, hy - 88); }); shape(g, k.hc, () => g.rect(cx - 208, hy - 108, 416, 32)); line(g, [[cx, hy - 225], [cx, hy - 108]], 10); }
  if (k.hat === 'swim') shape(g, k.hc, () => { g.moveTo(cx - 172, hy - 70); g.bezierCurveTo(cx - 160, hy - 245, cx + 160, hy - 245, cx + 172, hy - 70); g.quadraticCurveTo(cx, hy - 120, cx - 172, hy - 70); });
  if (k.hat === 'hair') shape(g, k.hc, () => { g.moveTo(cx - 180, hy + 5); g.bezierCurveTo(cx - 215, hy - 240, cx + 210, hy - 245, cx + 182, hy + 5); g.quadraticCurveTo(cx + 120, hy - 105, cx + 30, hy - 120); g.quadraticCurveTo(cx - 90, hy - 75, cx - 150, hy - 80); g.quadraticCurveTo(cx - 172, hy - 40, cx - 180, hy + 5); });
  drawArm(1);
  if (pose === 'hold') { const h = [cx + 190, 540]; line(g, [h, [h[0], h[1] + 45]], 8); shape(g, '#fff0a8', () => g.ellipse(h[0], h[1] + 90, 42, 52, 0, 0, 7), 11); }
}
// a person sprite; feet on pos, height in metres
function person(who, pos, height, t, o = {}) {
  const pose = o.pose || 'idle', face = o.face || 'calm', step = pose === 'walk' ? Math.floor(((t * 9 + (o.seed || 0)) % 6.283) * 2) / 2 : 0;
  const blink = ((t + (o.seed || 0) * .7) % 2.3) < .09;
  const tx = cached([who, pose, face, step, blink].join(), 600, 1024, g => drawPerson(g, who, pose, face, step, blink));
  return { tex: tx, pos, w: height * .75, h: height * 1.28, rot: (o.rot || 0) + Math.sin(t * 2.1 + (o.seed || 0)) * .012, tint: o.tint };
}
const fxTex = kind => cached('fx' + kind, 512, 512, g => {
  if (kind === 'bang') { shape(g, '#ffd93a', () => { for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, r = i % 2 ? 150 : 245; g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } }, 14);
    shape(g, '#e2453c', () => { g.moveTo(222, 120); g.lineTo(290, 120); g.lineTo(272, 310); g.lineTo(240, 310); }, 12); shape(g, '#e2453c', () => g.arc(256, 372, 36, 0, 7), 12); }
  if (kind === 'splash') { shape(g, '#cdeeff', () => { g.moveTo(10, 500); [[60, 300], [105, 390], [140, 130], [205, 330], [256, 40], [300, 330], [375, 140], [405, 390], [460, 270], [502, 500]].forEach(p => g.lineTo(...p)); }, 14);
    for (const [x, y, r] of [[70, 200, 24], [200, 80, 18], [350, 60, 22], [450, 160, 16]]) shape(g, '#cdeeff', () => g.arc(x, y, r, 0, 7), 10); }
  if (kind === 'blob') { g.fillStyle = 'rgba(20,10,35,1)'; g.beginPath(); g.ellipse(256, 500, 190, 12, 0, 0, 7); g.fill(); }
});
