'use strict';
// Timeline: every beat is timed to the narration's word timings (seconds).
const ENV = {
  hall: { top: [.1, .08, .08], hor: [.2, .15, .1], fog: [.42, .31, .2], fogR: [18, 190], sunDir: [.45, .7, .55], sun: [.78, .66, .5], shade: [.33, .29, .4], sat: 1.12, char: [1, .92, .82] },
  day: { top: [.24, .5, .84], hor: [.76, .86, .96], clouds: .42, fog: [.72, .83, .95], fogR: [60, 420], sunDir: [-.45, .7, .6], sun: [1.12, 1.06, .94], shade: [.52, .52, .68], shadow: 45, sat: 1.13 },
  golden: { top: [.36, .36, .66], hor: [1, .74, .45], cloud: [1, .84, .74], clouds: .45, fog: [.9, .68, .52], fogR: [60, 420], sunDir: [-.7, .42, .55], sun: [1.3, .96, .62], shade: [.45, .41, .66], shadow: 45, sat: 1.14, night: .55, char: [1, .9, .8] },
  storm: { top: [.13, .16, .25], hor: [.4, .45, .56], cloud: [.24, .27, .37], clouds: .7, fog: [.38, .43, .53], fogR: [25, 170], sunDir: [-.3, .8, .5], sun: [.72, .76, .88], shade: [.4, .42, .58], shadow: 35, sat: 1.04, night: .8, char: [.82, .86, .98] },
  shaft: { top: [.5, .56, .68], hor: [.3, .34, .44], fog: [.08, .11, .18], fogR: [25, 100], sunDir: [.3, .85, .4], sun: [.75, .75, .82], shade: [.3, .32, .48], sat: 1.1 },
  tunnel: { top: [0, 0, 0], hor: [0, 0, 0], fog: [.1, .09, .13], fogR: [30, 150], sunDir: [.2, .9, .4], sun: [.6, .54, .48], shade: [.3, .29, .4], sat: 1.15 },
};
// camera keys: [time, pos, look, fov]
function cam(t, keys, o = {}) { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], k = ramp(t, a[0], b[0]);
  return Object.assign({ pos: V.mix(a[1], b[1], k), look: V.mix(a[2], b[2], k), fov: lerp(a[3], b[3], k) }, o); }
const shake = (C, t, at, amp) => { const d = t - at; if (d > 0 && d < .25) { const s = (Math.floor(d * 40) % 2 ? 1 : -1) * amp * (1 - d / .25); C.pos = V.add(C.pos, [s, s * .6, 0]); C.look = V.add(C.look, [s, s * .6, 0]); } return C; };

function rain(C, t, n, out) { for (let i = 0; i < n; i++) { const x = C.pos[0] + (hash(i) - .5) * 34, z = C.pos[2] - 2 - hash(i + 1) * 40, y = 18 - ((t * (19 + hash(i + 2) * 8) + hash(i + 3) * 20) % 22);
  const c = [.82, .88, 1, .4], w = .018; const a = [x, y, z], b = [x + w, y, z], d = [x + .16, y + .8, z], e = [x + .16 + w, y + .8, z]; for (const p of [a, b, e, a, e, d]) out.push(...p, ...c); } return out; }
// soft-edged light shaft (additive)
function beam(out, x, z, top, bot, r0, r1, alpha, col = [1, .86, .55]) { const P = (u, y, r) => [x + u * r, y, z];
  for (const [u0, u1, a0, a1] of [[-1, 0, 0, alpha], [0, 1, alpha, 0]]) { const q = [[P(u0, top, r0), a0], [P(u1, top, r0), a1], [P(u1, bot, r1), a1 * .15], [P(u0, bot, r1), a0 * .15]];
    for (const j of [0, 1, 2, 0, 2, 3]) out.push(...q[j][0], ...col, q[j][1]); } return out; }
function spray(out, x, y, z, t, n, spread, up, seed = 0) { for (let i = 0; i < n; i++) { const k = i + seed, p = (t * (1.2 + hash(k) * .8) + hash(k + 5)) % 1, a = hash(k + 9) * 6.283, s = .05 + .09 * hash(k + 2);
  const px = x + Math.cos(a) * spread * p, py = y + up * 4 * p * (1 - p) * (.4 + hash(k + 4)), pz = z + Math.sin(a) * spread * p * .5 + .1, c = [.93, .98, 1, .85 * (1 - p)];
  for (const q of [[-s, 0], [0, -s], [s, 0], [-s, 0], [s, 0], [0, s]]) out.push(px + q[0], py + q[1], pz, ...c); } return out; }
const blob = (pos, s) => ({ tex: fxTex('blob'), pos: [pos[0], pos[1] - .02, pos[2] + .05], w: s, h: s, tint: [0, 0, 0] });
const fx = (kind, pos, s, rot = 0) => ({ tex: fxTex(kind), pos, w: s, h: s, rot, tint: [1, 1, 1] });

// ---------- shots ----------
function hallBase(t, level, flow, C, o = {}) { const F = { env: ENV.hall, cam: C, lights: HALL.lights, draws: [{ mesh: HALL.mesh, wet: .8 }], sprites: [], add: [], fx: [] };
  if (level > 0) F.draws.push({ mesh: HALL.water, m: xform(0, level, 0), wave: o.wave ?? .09, flow: [0, flow] });
  for (const z of [-30, -78, -126]) { beam(F.add, -.8, z, 18, 0, 1.6, 4.2, .17); beam(F.add, 1.4, z - 2, 18, 0, .7, 2.2, .12); }
  for (let i = 0; i < 130; i++) { const x = (hash(i) - .5) * 14, y = .5 + ((hash(i + 1) * 12 + t * .25) % 12), z = C.pos[2] - 3 - hash(i + 2) * 32, s = .018;
    for (const q of [[-s, 0], [0, -s], [s, 0], [-s, 0], [s, 0], [0, s]]) F.add.push(x + q[0] + Math.sin(t + i) * .2, y + q[1], z, 1, .85, .55, .5); }
  return F; }
function cutBase(t, env, C, fill) { const F = { env, cam: C, lights: CUT.lights, draws: [{ mesh: CUT.mesh }], sprites: [], add: [], fx: [] };
  const water = (x0, x1, y0, y1, flow) => { if (y1 - y0 > .05) F.draws.push({ mesh: unitWater, m: boxM(x0, x1, y0, y1, -6.5, -1.2), flow: [flow, 0], wave: .05, noShadow: true }); };
  // water advances left to right with fill (0..1)
  const front = lerp(-38.4, 20, clamp(fill * 1.4));
  water(-38.4, front, -30, -26.2, t * 2.4);
  for (const x of [-36, -24, -12, 0, 12]) if (x < front) { water(x - 2.4, x + 2.4, -26.3, lerp(-26, -16, clamp(fill * 1.6)), 0);
    F.draws.push({ mesh: unitWater, m: boxM(x - .7, x + .7, -26, -.1, -2.4, -2.2), flow: [0, -t * 6], noShadow: true }); }
  const tank = clamp(fill * 2 - .9); water(15.1, 35.9, -23, -23 + 5.5 * tank, t * .9); water(36.2, 38.8, -23, -3 * tank - 2 * (1 - tank) - 20 * (1 - tank), 0);
  water(39, 46, -4, -4 + 1.8 * tank, t * 3); water(46.1, 61.9, -7, -1.2, t * .6);
  for (let x = 18; x <= 34; x += 4) F.add.push(); return F; }
const people = (F, t, list) => { for (const [who, pos, h, o] of list) { F.sprites.push(blob(pos, h * .9), person(who, pos, h, t, o)); } };

const SHOTS = [
  { a: 0, b: 3.75, f: t => { const C = cam(t, [[0, [1.6, 1.3, 13], [-.6, 7.5, -20], 62], [2, [.6, 2.2, 4], [0, 5.4, -30], 60], [3.75, [-.4, 2.5, -3], [-.2, 3.4, -30], 56]], { dof: 3.5, focus: [0, 2, -14] });
      const F = hallBase(t, 0, 0, C); people(F, t, [['explorer', [-1.2 + .1 * t, 0, -13], 2.1, { pose: 'hold', face: t > 2.1 ? 'wow' : 'calm' }]]); F.lights = F.lights.concat([[-.4, 2, -12.4, 7, 1, .7, .3]]); return F; } },
  { a: 3.75, b: 7.8, tr: 'flash', f: t => { const C = cam(t, [[3.75, [26, -15, 24], [26, -15.5, 0], 52], [5.2, [25, -12, 38], [25, -12, 0], 52], [6.6, [22, -6, 62], [22, -8, 0], 54], [7.8, [20, -5, 66], [20, -8, 0], 54]]);
      const F = cutBase(t, ENV.storm, C, ramp(t, 4.4, 8)); if (t > 4.9) rain({ pos: [22, 0, 30] }, t, 500, F.fx);
      people(F, t, [['neighbor', [27, .1, -1], 3.4, { pose: 'umbrella', face: t > 7.1 ? 'happy' : 'worry' }]]); return F; } },
  { a: 7.8, b: 12.25, tr: 'fade', f: t => { const C = cam(t, [[7.8, [-6, 16, 26], [-12, 10, -40], 62], [9.3, [-17.9, 4, 13], [-17.9, 3.6, -6], 54], [10.9, [-17.9, 3.4, 11.5], [-17.9, 2.8, -6], 52], [12.25, [-18, -2, 34], [-18, -12, 0], 56]], { dof: t < 11 ? 5 : 0 });
      const F = cutBase(t, ENV.day, C, 0), pop = a => Math.max(.001, ramp(t, a, a + .25) * (1 + .15 * Math.sin(clamp((t - a) * 5, 0, 3.14))));
      people(F, t, [['engineer', [-19.2, 0, -1], 3 * pop(9.45), { pose: t > 10.2 ? 'point' : 'idle', face: 'happy' }], ['engineer2', [-16.6, 0, -1.4], 2.9 * pop(9.75), { pose: 'up', face: 'happy', seed: 2 }]]); return F; } },
  { a: 12.25, b: 17.7, f: t => { const C = cam(t, [[12.25, [-18, -2, 34], [-18, -12, 0], 56], [13.3, [-30, -13, 40], [-30, -15, 0], 56], [15.6, [-6, -13, 42], [-6, -15, 0], 56], [17.7, [25, -10, 48], [25, -12, 0], 58]]);
      const F = cutBase(t, ENV.day, C, ramp(t, 12, 17.2) * .9); F.env = Object.assign({}, ENV.day, { shadow: 60, shadowAt: [C.look[0], 0, -15] }); return F; } },
  { a: 17.7, b: 21.75, tr: 'fade', f: t => { const lv = lerp(-3.4, -.35, ramp(t, 18.6, 20.6)) + .65 * ramp(t, 20.9, 21.6);
      const C = shake(cam(t, [[17.7, [-2, 8, 22], [1, 0, -12], 60], [19.4, [4, 4.2, 17], [4, -.4, -5], 56], [20.6, [7, 5, 15], [6, -.3, -3], 56], [21.75, [12, 9.5, 17], [11, -.8, 0], 56]], { dof: 4 }), t, 21.15, .12);
      const F = { env: ENV.storm, cam: C, draws: [{ mesh: RIVER.mesh }, { mesh: RIVER.water, m: xform(0, lv, 0), wave: .22, flow: [0, t * 2.2], noShadow: true }], sprites: [], fx: [], add: [] };
      const s = ramp(t, 21.05, 21.6); if (s > 0) { F.draws.push({ mesh: RIVER.spill, m: xform(lerp(-4, 0, s), lerp(-.2, .06, s), 0), wave: .06, flow: [-t * 3, 0], noShadow: true }); F.draws.push({ mesh: RIVER.pour, noShadow: true }); spray(F.fx, 12.4, .9, -1, t, 90, 2.4, 1.2); }
      rain(C, t, 1100, F.fx); people(F, t, [['neighbor', [9.4, 0, 8], 2.1, { pose: 'umbrella', face: t > 19.9 ? 'wow' : 'worry' }]]); if (t > 20 && t < 21.2) F.sprites.push(fx('bang', [10.3, 2.7, 8], .9 * ramp(t, 20, 20.2))); return F; } },
  { a: 21.75, b: 23.4, f: t => { const C = shake(cam(t, [[21.75, [2, 13, 15], [-3, -20, -4], 66], [22.5, [1, 4, 9], [-4, -34, -5], 68], [23.4, [0, -24, 4], [-3, -52, -5], 72]], { roll: .08 * ramp(t, 21.75, 23.4) }), t, 22.45, .15);
      const F = { env: ENV.shaft, cam: C, lights: SHAFT.lights, draws: [{ mesh: SHAFT.mesh }, { mesh: SHAFT.falls }, { mesh: SHAFT.water, m: xform(0, lerp(-58, -48, ramp(t, 21.7, 23.6)), 0), wave: .5, flow: [t, t * 1.6] }], sprites: [], fx: [], add: [] };
      spray(F.fx, -8, lerp(-57, -47, ramp(t, 21.7, 23.6)), -8, t, 140, 7, 4); return F; } },
  { a: 23.4, b: 26.95, tr: 'flash', f: t => { const d = t - 23.4, z = -d * 30 - d * d * 4;
      const C = shake({ pos: [Math.sin(d * 1.7) * .9, .7 + Math.sin(d * 3) * .15, z], look: [0, -.6, z - 14], fov: 74, roll: Math.sin(d * 1.9) * .08 }, t, 23.5, .15);
      const F = { env: ENV.tunnel, cam: C, lights: TUN.lights, draws: [{ mesh: TUN.mesh }, { mesh: TUN.water, m: xform(0, -2.1, 0), wave: .2, flow: [0, t * 9] }], sprites: [], fx: [], add: [] };
      const dz = z - 10 + Math.sin(d * 1.4) * 2; F.draws.push({ mesh: TUN.duck, m: xform(Math.sin(d * 2.3) * 1.3, -2.05 + Math.sin(t * 8) * .15, dz, 1.0 + Math.sin(t * 3) * .4, 1.1, Math.sin(t * 6) * .15) });
      spray(F.fx, Math.sin(d * 2.3) * 1.3, -1.9, dz + .6, t, 40, 1.6, .7); return F; } },
  { a: 26.95, b: 31.2, tr: 'fade', f: t => { const C = cam(t, [[26.95, [.5, 4.5, 6], [0, 2.5, -20], 70], [28.9, [-1, 7, -14], [1, 2.5, -48], 62], [31.2, [1.5, 9.5, -30], [-2, 4, -66], 60]]);
      const F = hallBase(t, lerp(.4, 1.3, ramp(t, 26.9, 31.4)), t * 5.5, C, { wave: .18 }); spray(F.fx, 0, 1, -44, t, 90, 9, 1.6); return F; } },
  { a: 31.2, b: 35.7, f: t => { const C = cam(t, [[31.2, [1.2, 2.6, -14], [-5.5, 3, -30], 62], [32.6, [.8, 2.4, -16], [-5.5, 5.5, -30], 64], [34.6, [.2, 2.4, -17.5], [-5.6, 10, -31], 70], [35.7, [0, 2.4, -18], [-5.6, 10.6, -31], 70]], { dof: 3, focus: [-6, 5, -26] });
      const F = hallBase(t, .5, t * .8, C); people(F, t, [['engineer', [-3.7, .5, -29.5], 2.1, { pose: t > 33 ? 'up' : 'idle', face: t > 33 ? 'wow' : 'calm' }]]); beam(F.add, -5, -29, 18, 0, .8, 3, .2); return F; } },
  { a: 35.7, b: 38.35, tr: 'flash', f: t => { const hit = t > 36.85;
      const C = shake(cam(t, [[35.7, [.4, 2.2, -3.6], [0, 1.6, -12], 48], [36.8, [.3, 2, -5], [0, 1.6, -12], 46], [37.3, [.2, 1.9, -6], [0, 1.7, -12], 43], [38.35, [0, 1.9, -5.6], [0, 1.8, -12], 44]], { dof: 12, focus: [0, 1.5, -12] }), t, 36.9, .12);
      const F = hallBase(t, .25, t * .6, C); people(F, t, [['monk', [0, .1, -12], 2.3, { pose: hit ? 'up' : 'pray', face: hit ? 'wow' : 'happy', rot: hit ? -.14 * (1 - ramp(t, 37.2, 38)) : 0 }]]);
      if (hit && t < 37.6) F.sprites.push(fx('splash', [-.3, .1, -11.6], 2.3 * ramp(t, 36.85, 37.02) * (1 - .5 * ramp(t, 37.2, 37.6)))); if (hit) spray(F.fx, 0, .4, -11.5, t, 120, 2.6, 2.2);
      if (t > 37.1) F.sprites.push(fx('bang', [1.25, 3, -12], .9 * ramp(t, 37.1, 37.3))); return F; } },
  { a: 38.35, b: 42.55, tr: 'fade', f: t => { const slow = ramp(t, 40.6, 42), flow = t < 40.6 ? (t - 38) * 8 : 2.6 * 8 + (t - 40.6) * 2.5 - 1.2 * slow;
      const C = cam(t, [[38.35, [-2, 13.5, -6], [0, 1, -42], 62], [40.4, [0, 12, -12], [0, 1.5, -46], 60], [42.55, [2, 6, -20], [-1, 2, -46], 58]]);
      const F = hallBase(t, 1.6, flow, C, { wave: lerp(.42, .06, slow) }); for (const z of [-33.5, -45.5, -57.5]) for (const x of [-6, 6]) spray(F.fx, x, 1.7, z + 4, t, Math.round(34 * (1 - slow)) + 3, 2.4, 1.5, z + x); return F; } },
  { a: 42.55, b: 45.7, tr: 'flash', f: t => { const go = ramp(t, 42.6, 43.6);
      const C = cam(t, [[42.55, [-4, 6, 22], [-2, 3.2, 0], 56], [43.9, [1, 6.5, 27], [0, 2.6, 0], 58], [45.7, [18, 11, 36], [-2, 0, -22], 62]]);
      const F = { env: Object.assign({}, ENV.day, { shadow: 40, shadowAt: [0, 0, 0] }), cam: C, draws: [{ mesh: PUMP.mesh }, { mesh: PUMP.water, m: xform(0, -1.4, 0), wave: .14, flow: [t * 1.6, t * .4], noShadow: true }], sprites: [], fx: [], add: [] };
      for (let i = 0; i < 4; i++) { const x = -6 + i * 4; F.draws.push({ mesh: PUMP.rotor, m: xform(x, 4.2, .4, 0, 1, -t * 9 * go - i), noShadow: true });
        const w = .55 * ramp(t, 43 + i * .12, 43.5 + i * .12); if (w > .02) { F.draws.push({ mesh: unitWater, m: boxM(x - w, x + w, -1.4, .9, 2.1, 3), flow: [0, -t * 8], noShadow: true }); spray(F.fx, x, -1.1, 3.2, t, 45, 1.8, 1.3, i * 50); } }
      people(F, t, [['engineer', [-3.6, -1, 13], 2.6, { pose: 'point', face: 'happy' }]]); return F; } },
  { a: 45.7, b: 49.45, tr: 'fade', f: t => { const k = clamp((t - 46.9) / 1.7), lv = lerp(-.3, -3.15, k * k * (3 - 2 * k)), done = t > 48.6;
      const C = shake(cam(t, [[45.7, [4, 8, 17], [0, -1, -5], 56], [46.9, [2, 6, 11], [0, -1.2, -4], 54], [48.4, [1, 6.5, 8], [0, -2.4, -4], 52], [49.45, [.4, 4.4, 4.6], [0, -2.4, -4], 50]], { dof: 3 }), t, 48.62, .1);
      const F = { env: Object.assign({}, ENV.day, { shadow: 30, shadowAt: [0, 0, -5] }), cam: C, draws: [{ mesh: POOL.mesh }], sprites: [], fx: [], add: [] };
      if (!done) F.draws.push({ mesh: POOL.water, m: xform(0, lv, 0), wave: .06 + .12 * Math.sin(k * 3.14), flow: [0, t * (1 + 5 * Math.sin(k * 3.14))], noShadow: true });
      F.sprites.push(person('swimmer', [Math.sin(t * 4 * (1 - k)) * .2, done ? -3.55 : Math.max(-3.2, lv - .75), -4], 2.4, t, { pose: done ? 'sit' : t > 47 ? 'up' : 'idle', face: t > 47 ? 'wow' : 'happy', rot: Math.sin(k * 12) * .2 * (done ? 0 : 1) }));
      if (done) F.sprites.push(fx('bang', [1.1, -1.3, -4], .8 * ramp(t, 48.7, 48.9))); else if (k > .05) spray(F.fx, 0, lv + .05, -11, t, 70, 2.4, .7);
      people(F, t, [['kid', [-5.6, .1, 5], 1.7, { pose: t > 47.5 ? 'up' : 'idle', face: t > 47.5 ? 'wow' : 'happy' }]]); return F; } },
  { a: 49.45, b: 52.5, tr: 'flash', f: t => { const C = cam(t, [[49.45, [24, 6, 27], [25, 1, -8], 60], [50.4, [25, -4, 33], [25.5, -9, 0], 56], [51.3, [25.5, -14, 28], [25.5, -15, 0], 52], [52.5, [25.5, -5, 55], [25.5, -7.5, 0], 52]]);
      const F = cutBase(t, ENV.golden, C, 1); F.env = Object.assign({}, ENV.golden, { shadow: 45, shadowAt: [25, 0, -12] });
      people(F, t, [['kid', [20 + (t - 49.45) * 1.6, .1, -2], 2.2, { pose: 'walk', face: 'happy' }], ['neighbor', [30 - (t - 49.45) * 1.1, .1, -3], 2.9, { pose: 'walk', face: 'happy', seed: 3 }], ['explorer', [23.5, -18.1, -1.2], 2.4, { pose: 'hold', face: 'happy' }]]);
      F.draws.push({ mesh: unitWater, m: boxM(15.1, 35.9, -23, -17.6, -1.1, -.9), flow: [t * .5, 0], noShadow: true });
      const g = ramp(t, 50.6, 51.4); for (const x of [20, 26, 32]) beam(F.add, x, -.8, -9.2, -18, .5, 2.2, .4 * g); return F; } },
];
const DURATION = 52.5;
window.DURATION = DURATION;
// The shots above are written on a storyboard clock; TIMING maps real narration seconds onto it
// (measured from the pauses in the voice recording, same table as timing.json).
const TIMING = [[0,0],[4.5,3.75],[7.6,7.8],[10.3,9.5],[12.65,12.25],[17.15,17.7],[19.2,19.6],[20.6,21.05],[21.5,21.75],[23.5,23.4],[27.1,26.95],[29.3,31.2],[31.9,35.7],[33.0,36.85],[34.2,38.35],[37.2,40.8],[38.7,42.55],[42.1,45.7],[43.8,46.9],[45.7,48.65],[46.4,49.45],[49.9,51.2],[52.5,52.5]];
const storyTime = r => { let i = 0; while (i < TIMING.length - 2 && r > TIMING[i + 1][0]) i++; const [a, b] = [TIMING[i], TIMING[i + 1]]; return a[1] + (r - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); };
window.renderFrame = real => {
  const t = storyTime(real);
  let i = SHOTS.findIndex(s => t < s.b); if (i < 0) i = SHOTS.length - 1; const s = SHOTS[i], d = t - s.a;
  const dark = i === SHOTS.length - 1 ? ramp(t, 52.2, 52.5) * .5 : 0;
  if (s.tr === 'fade' && d < .24) { renderScene(SHOTS[i - 1].f(t), t, 1, 0); renderScene(s.f(t), t, smooth(d / .24), 0); }
  else renderScene(s.f(t), t, 1, s.tr === 'flash' ? Math.max(0, 1 - d / .22) * .85 : 0, dark);
};
window.ready = true;
