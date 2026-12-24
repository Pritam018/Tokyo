'use strict';
// World geometry. Each set is built once; story.js moves cameras, water and actors through them.
const G = fn => { const g = new Geo(); fn(g); return g.build(); };
const unitWater = G(g => { g.box(.5, .5, .5, 1, 1, 1, '#2f9fd0', 2); });
const HALL = {}, CUT = {}, RIVER = {}, SHAFT = {}, TUN = {}, PUMP = {}, POOL = {};

// ----- pressure-adjusting tank: 59 pillars, 18 m tall -----
HALL.mesh = G(g => {
  g.plane(-27, 27, -182, 18, 0, 18, 66, '#8d8272', 0); g.plane(-27, 27, -182, 18, 18, 1, 1, '#7a6c58', 0);
  g.box(-27.5, 9, -82, 1, 18, 200, '#9a8b74', 0).box(27.5, 9, -82, 1, 18, 200, '#9a8b74', 0).box(0, 9, -182.5, 56, 18, 1, '#8a7c68', 0).box(0, 9, 18.5, 56, 18, 1, '#8a7c68', 0);
  let n = 0;
  for (let r = 0; r < 15; r++) for (const x of [-18, -6, 6, 18]) { if (++n > 59) break; const z = -r * 12;
    g.pillar(x, z, 0, 17.2, '#b9ab92'); g.box(x, 17.5, z, 3, 1, 8, '#a89a82', 0); g.box(x, .25, z, 2.7, .5, 7.6, '#8f8371', 0);
    g.box(x + (x < 0 ? 1.15 : -1.15), 3.4, z, .12, .35, .8, '#ffd27a', 1); }
  for (let r = 0; r < 16; r++) g.box(0, 17.6, 6 - r * 12, 54, .8, 1.4, '#857762', 0);
  for (const z of [-30, -78, -126]) { g.box(0, 17.95, z, 5, .08, 5, '#fff1c4', 1); }
  // walkway, stairs and railing by the wall
  for (let i = 0; i < 40; i++) g.box(-26, i * .42 + .2, -10 - i * .55, 2, .4, .6, '#6f6556', 0);
  for (let i = 0; i < 40; i++) g.box(-24.9, i * .42 + .9, -10 - i * .55, .08, 1.1, .08, '#d8a23c');
});
HALL.water = G(g => g.plane(-27, 27, -182, 18, 0, 46, 170, '#4f8c93', 2));
HALL.lights = [];
for (let z = 6; z > -180; z -= 18) { HALL.lights.push([0, 7, z - 4, 17, 1.0, .68, .36]); HALL.lights.push([z % 36 ? -13 : 13, 4, z, 13, .75, .48, .25]); }
for (const z of [-30, -78, -126]) HALL.lights.push([0, 13, z, 22, .8, .72, .52]);

// ----- cross-section of the whole system -----
CUT.cav = [[-38.5, -33.5, -30, 0], [-26.5, -21.5, -30, 0], [-14.5, -9.5, -30, 0], [-2.5, 2.5, -30, 0], [9.5, 14.5, -30, 0],
  [-38.5, 20, -30, -25], [15, 20, -26, -20], [15, 36, -23, -9], [36, 39, -23, -2], [39, 46, -4, -2], [46, 62, -7, 0]];
CUT.mesh = G(g => {
  const bands = [[-48, -33, '#5b3d33'], [-33, -20, '#7a5136'], [-20, -9, '#9a6a3e'], [-9, -2, '#b98a50'], [-2, 0, '#5f9e3f']];
  const ys = [...new Set(bands.flatMap(b => [b[0], b[1]]).concat(CUT.cav.flatMap(c => [c[2], c[3]])))].filter(y => y >= -48 && y <= 0).sort((a, b) => a - b);
  for (let i = 0; i < ys.length - 1; i++) { const y0 = ys[i], y1 = ys[i + 1], m = (y0 + y1) / 2, col = bands.find(b => m > b[0] && m < b[1])[2];
    const holes = CUT.cav.filter(c => m > c[2] && m < c[3]).map(c => [c[0], c[1]]).sort((a, b) => a[0] - b[0]);
    let x = -75; for (const [a, b] of holes.concat([[90, 90]])) { if (a > x) g.box((x + a) / 2, m, -4, a - x, y1 - y0, 8, col, 4); x = Math.max(x, b); } }
  for (const c of CUT.cav) { g.box((c[0] + c[1]) / 2, (c[2] + c[3]) / 2, -6.8, c[1] - c[0], c[3] - c[2], .3, c[1] > 45 && c[3] === 0 ? '#3d7d8f' : '#6d665e', 0); }
  // concrete linings
  for (const x of [-36, -24, -12, 0, 12]) { for (const s of [-2.7, 2.7]) g.box(x + s, -12.5, -3, .4, 25, 6.4, '#c4bcae', 0); g.cyl(x, 0, -4, 3, 3, .9, 18, '#c9c3b6', 0); g.cyl(x, .91, -4, 2.3, 2.3, .05, 18, '#1c1a24', 1); }
  g.box(-9, -30.3, -3, 59, .6, 6.4, '#c4bcae', 0); g.box(25.5, -23.3, -3, 21, .6, 6.4, '#c4bcae', 0); g.box(25.5, -8.8, -3, 21.6, .5, 6.4, '#c4bcae', 0);
  for (let x = 18; x <= 34; x += 4) g.box(x, -16, -3.5, 1, 14, 2.4, '#d2c4a6', 0);
  g.box(37.5, -12, -5, 2.2, 21, 1.6, '#8ea0ad');
  // pump house
  g.box(37.5, 2.2, -4, 7, 4.4, 5, '#e3ded0', 6).box(37.5, 4.7, -4, 7.6, .6, 5.6, '#4a6f96');
  // surface: land behind, road, soccer pitch above the tank
  g.plane(-75, 46, -130, -8, 0, 12, 12, '#73b04c', 4); g.plane(62, 90, -130, -8, 0, 4, 12, '#73b04c', 4); g.plane(46, 62, -130, -8, -.4, 4, 24, '#2f9fd0', 2);
  g.box(-18, .03, -10, 58, .06, 4, '#5a5d66');
  for (let x = -45; x < 10; x += 4) g.box(x, .08, -10, 1.8, .02, .25, '#f4f1e6');
  g.box(25.5, .04, -5, 19, .06, 8.6, '#3fae55'); g.box(25.5, .09, -5, .18, .02, 8, '#ffffff'); for (const s of [-4, 4]) g.box(25.5, .09, -5 + s, 18, .02, .18, '#ffffff'); for (const s of [-9, 9]) { g.box(25.5 + s, .09, -5, .18, .02, 8, '#ffffff'); g.box(25.5 + s, 1.6, -5, .15, .15, 3, '#ffffff'); for (const q of [-1.5, 1.5]) g.box(25.5 + s, .8, -5 + q, .15, 1.6, .15, '#ffffff'); }
  // houses and city
  const walls = ['#f1d9a7', '#d98a6a', '#e9e4d6', '#8fb9c9', '#c9a0c0', '#f0b45c'], roofs = ['#a4433a', '#3d5a80', '#5a4a58', '#2f6b5e'];
  for (let i = 0; i < 46; i++) { const x = -52 + (i % 23) * 4.3 + hash(i) * 1.5, z = -15 - (i >= 23 ? 8 : 0) - hash(i + 3) * 3, h = 2.2 + hash(i + 7) * 2; if (x > 14 && x < 36 && z > -20) continue; if (x > 43) continue;
    g.box(x, h / 2, z, 3, h, 3, walls[i % 6], 6); g.cyl(x, h, z, 2.4, 0, 1.6, 4, roofs[i % 4]); g.box(x, .6, z + 1.52, .7, 1.2, .08, '#6b4228'); }
  for (let i = 0; i < 70; i++) { const x = -70 + hash(i + 50) * 112, z = -34 - hash(i + 90) * 42, h = 6 + hash(i + 130) * 15;
    g.box(x, h / 2, z, 4 + hash(i) * 3, h, 4, ['#c6ced8', '#9fb2c8', '#d9d0c2', '#b9a7b5'][i % 4], 6); g.box(x, h + .3, z, 2, .6, 2, '#7a8292'); }
  g.cyl(-14, 0, -48, 2.6, .7, 34, 10, '#dfe8f2'); g.cyl(-14, 25, -48, 3, 3, 2.2, 14, '#8fa8c4'); g.cyl(-14, 34, -48, 1.5, 1.5, 1.4, 12, '#8fa8c4'); g.cyl(-14, 35.4, -48, .35, .1, 9, 6, '#e2453c');
  g.cyl(10, 0, -44, 5, .5, 22, 4, '#e2452c'); g.cyl(10, 11, -44, 3, 3, 1, 4, '#f4f1ea'); g.cyl(10, 22, -44, .3, .1, 6, 4, '#f4f1ea');
  for (let i = 0; i < 40; i++) { const x = -55 + i * 2.7 + hash(i + 8), z = i % 3 ? -13 : -28; if (x > 14 && x < 36 && z > -12) continue; if (x > 44 || Math.abs(x + 17) < 5) continue;
    g.cyl(x, 0, z, .2, .15, 1.2, 6, '#6b4228'); g.ball(x, 2, z, 1, 1.15, 1, i % 4 ? '#3f8f46' : '#f2a7bd'); }
  // Japan flag
  g.cyl(-20.5, 0, -7, .09, .07, 7, 8, '#d8d8e0'); g.box(-19, 6.2, -7, 3, 2, .08, '#ffffff'); g.cyl(-19, 6.2, -6.95, .6, .6, .03, 20, '#d52b3f', 1, false, true, 'z');
});
CUT.lights = [[19, -12, -1, 11, 1, .7, .35], [27, -12, -1, 11, 1, .7, .35], [34, -12, -1, 11, 1, .7, .35], [-24, -27, 0, 9, .3, .6, .8], [0, -27, 0, 9, .3, .6, .8]];

// ----- river in a storm -----
const house = (g, x, z, i) => { const h = 3 + hash(i) * 1.5; g.box(x, h / 2, z, 3.6, h, 3.6, ['#f1d9a7', '#d98a6a', '#e9e4d6', '#8fb9c9'][i % 4], 6); g.cyl(x, h, z, 3, 0, 2, 4, ['#a4433a', '#3d5a80'][i % 2]); };
const tree = (g, x, z, s = 1) => { g.cyl(x, 0, z, .25 * s, .18 * s, 1.6 * s, 7, '#6b4228'); g.ball(x, 2.6 * s, z, 1.3 * s, 1.5 * s, 1.3 * s, '#3f8f46'); };
RIVER.mesh = G(g => {
  g.box(-37, -2.5, -40, 60, 5, 130, '#6fa548', 4); // left bank
  g.box(37, -2.5, -57, 60, 5, 96, '#6fa548', 4); g.box(37, -2.5, 16, 60, 5, 18, '#6fa548', 4);
  g.box(25, -2.5, -1, 36, 5, 16, '#6fa548', 4);
  g.box(0, -5.5, -40, 14, 1, 130, '#4d4436', 4);
  // weir lip and concrete spillway to the intake
  g.box(7.2, -3, -1, 1, 4.2, 16, '#c4bcae', 0); for (const z of [-9.3, 7.3]) g.box(11, -.1, z, 8, 1, .8, '#c4bcae', 0);
  g.box(10, -.1, -1, 6, .24, 16, '#b4ac9e', 0); g.cyl(15.5, 0, -1, 4.6, 4.6, .9, 24, '#c9c3b6', 0); g.cyl(15.5, .91, -1, 3.8, 3.8, .04, 24, '#14131d', 1);
  for (let i = 0; i < 7; i++) house(g, -11 - (i % 2) * 6, 2 - i * 8, i);
  for (let i = 0; i < 6; i++) house(g, 24 + (i % 2) * 5, -16 - i * 9, i + 2);
  for (let i = 0; i < 22; i++) tree(g, (i % 2 ? -1 : 1) * (22 + hash(i) * 14), 4 - i * 4.4);
  g.box(0, .8, -34, 18, .7, 3, '#a9664a'); for (const x of [-4, 4]) g.box(x, -2, -34, 1, 5, 2, '#8d8578', 0); for (let x = -8; x <= 8; x += 2) g.box(x, 1.7, -32.6, .15, 1.2, .15, '#e2453c');
});
RIVER.water = G(g => g.plane(-7, 6.8, -105, 25, 0, 14, 110, '#5d8a86', 2));
RIVER.spill = G(g => { g.plane(6.6, 12.5, -8.6, 6.6, .06, 12, 26, '#6d9c98', 2); });

RIVER.pour = G(g => { for (let i = 0; i < 16; i++) { const a = 2.1 + i * .13, b = a + .13, P = (q, y, r) => [15.5 + Math.cos(q) * r, y, -1 + Math.sin(q) * r];
  g.quad(P(a, 1, 4.5), P(b, 1, 4.5), P(b, .94, .9), P(a, .94, .9), '#4f9fb6', 5); } g.plane(11.4, 11.9, -3.6, 1.6, .96, 2, 8, '#6fb6c4', 2); });

// ----- entry shaft -----
SHAFT.mesh = G(g => {
  g.cyl(0, -64, 0, 14, 14, 64, 48, '#a49a88', 0, true, false);
  for (let y = -60; y < 0; y += 6) g.cyl(0, y, 0, 13.6, 13.6, .7, 48, '#847a6a', 0, true, false);
  for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, b = (i + 1) / 48 * 6.283, P = (q, r) => [Math.cos(q) * r, 0, Math.sin(q) * r];
    g.quad(P(a, 14), P(b, 14), P(b, 40), P(a, 40), '#6fa548', 4); g.cyl(Math.cos(a) * 14.4, 0, Math.sin(a) * 14.4, .08, .08, 1.1, 5, '#ffcf33'); }
  g.plane(-14, 14, -14, 14, -63.5, 1, 1, '#4a463f', 0);
  for (let i = 0; i < 30; i++) { const a = i * 2.4, y = -4 - i * 1.9; g.ball(Math.cos(a) * 13.3, y, Math.sin(a) * 13.3, .28, .42, .28, '#ffd98a', 1, 8); }
});
SHAFT.falls = G(g => { for (let i = 0; i < 10; i++) { const a = 4.0 + i * .085, b = a + .085, P = (q, y, r) => [Math.cos(q) * r, y, Math.sin(q) * r];
  g.quad(P(a, -60, 12.8), P(b, -60, 12.8), P(b, -.2, 13.7), P(a, -.2, 13.7), '#57b4dc', 5); } });
SHAFT.water = G(g => g.plane(-14, 14, -14, 14, 0, 28, 28, '#3f93b4', 2));
SHAFT.lights = [[0, -12, 0, 26, .45, .5, .6], [0, -34, 0, 26, .7, .55, .35], [0, -52, 0, 24, .3, .6, .7]];

// ----- 6 km tunnel -----
TUN.mesh = G(g => { g.cyl(0, 0, -300, 5, 5, 320, 36, '#8f8a82', 0, true, false, 'z');
  for (let z = -296; z < 20; z += 4) g.cyl(0, 0, z, 4.82, 4.82, .45, 36, '#625e59', 0, true, false, 'z');
  for (let z = -290; z < 16; z += 12) { g.box(0, 4.55, z, .7, .2, 1.6, '#ffe2a0', 1); g.box(-4.6, .4, z + 6, .12, .25, .9, '#ffb04a', 1); } });
TUN.water = G(g => g.plane(-4.7, 4.7, -300, 20, 0, 16, 420, '#3f9ab8', 2));
TUN.lights = []; for (let z = 14; z > -290; z -= 12) TUN.lights.push([0, 3.6, z, 13, .95, .72, .42]);
TUN.duck = G(g => { g.ball(0, .3, 0, .65, .45, .8, '#ffd52e'); g.ball(0, .95, -.45, .38, .38, .38, '#ffd52e'); g.ball(0, .88, -.86, .17, .09, .22, '#f5842a'); g.ball(-.2, 1.05, -.77, .06, .06, .05, '#241726', 1, 8); g.ball(.2, 1.05, -.77, .06, .06, .05, '#241726', 1, 8); });

// ----- pump station and the Edogawa -----
PUMP.mesh = G(g => {
  g.box(0, -3, 27, 90, 4, 30, '#77ad4d', 4); g.box(0, -1.6, 12, 90, 1.4, 1, '#c4bcae', 0);
  g.box(0, 3.6, -1, 17, 9.2, 2, '#d8d2c4', 0); g.box(0, 8.6, -1, 18, .9, 3, '#4a6f96');
  for (let i = 0; i < 4; i++) { const x = -6 + i * 4; g.cyl(x, 4.2, 0, 1.75, 1.75, .25, 28, '#5b6472', 3, false, true, 'z'); g.cyl(x, 4.2, .26, 1.5, 1.5, .02, 28, '#1f2130', 1, false, true, 'z');
    g.cyl(x, .7, -.2, .95, .95, 2.4, 20, '#8ea0ad', 3, false, true, 'z'); g.cyl(x, .7, 2.21, .72, .72, .03, 20, '#14131d', 1, false, true, 'z'); g.box(x, 7.1, .05, 2.2, 1, .1, '#ffe9a8', 1); }
  g.plane(-120, 120, -130, -75, -.6, 4, 2, '#6fa548', 4);
  for (let i = 0; i < 40; i++) tree(g, -80 + i * 4.1, -80 - hash(i) * 14, 1.5);
  g.cyl(-22, -1, -240, 80, 14, 62, 28, '#6f86b8'); g.cyl(-22, 44, -240, 33.2, 14.3, 17.4, 28, '#f4f6ff');
});
PUMP.rotor = G(g => { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, c = Math.cos(a), s = Math.sin(a), R = (r, o) => [c * r - s * o, s * r + c * o, 0];
  g.quad(R(.2, -.15), R(1.35, -.1), R(1.3, .55), R(.2, .2), '#ffb13d'); } g.cyl(0, 0, 0, .35, .25, .25, 14, '#e8e4da', 3, false, true, 'z'); });
PUMP.water = G(g => g.plane(-120, 120, -80, 24, 0, 120, 80, '#3f9fc4', 2));

// ----- swimming pool: the everyday measure of 200 m3 per second -----
POOL.mesh = G(g => {
  g.box(-26, -2, -10, 36, 4, 70, '#77ad4d', 4); g.box(26, -2, -10, 36, 4, 70, '#77ad4d', 4); g.box(0, -2, 20, 16, 4, 28, '#77ad4d', 4); g.box(0, -2, -30, 16, 4, 28, '#77ad4d', 4);
  g.plane(-8, 8, -16, 6, -3.2, 16, 22, '#9fd8ea', 3);
  for (const x of [-7, 7]) g.box(x, -1.55, -5, 2, 3.3, 22, '#c8ecf4', 0); for (const z of [-15, 5]) g.box(0, -1.55, z, 12, 3.3, 2, '#c8ecf4', 0);
  for (const x of [-4, -1.35, 1.35, 4]) g.box(x, -3.17, -5, .28, .04, 15, '#1f5f9e');
  for (let x = -7.6; x < 8; x += .8) for (const z of [-15, 5]) g.box(x, .12, z, .7, .06, 1.9, '#e9e2d0'); for (const x of [-4, -1.35, 1.35, 4]) g.box(x, .4, -14.4, .9, .5, .9, '#e2453c');
  g.cyl(0, -2.5, -14.2, .8, .8, .3, 20, '#8ea0ad', 3, false, true, 'z'); g.cyl(0, -2.5, -13.89, .6, .6, .02, 20, '#14131d', 1, false, true, 'z');
  g.box(0, 3.5, -27, 26, 7, 5, '#f1d9a7', 6).box(0, 7.3, -27, 27, .6, 6, '#a4433a'); for (let i = 0; i < 14; i++) tree(g, (i % 2 ? -1 : 1) * (11 + hash(i) * 5), 2 - i * 2.2);
});
POOL.water = G(g => g.plane(-6, 6, -14, 4, 0, 30, 44, '#35b3dc', 2));
