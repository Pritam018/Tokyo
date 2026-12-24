'use strict';
// Tiny deterministic toon renderer: G-buffer -> ink outlines -> transparents -> lens blur -> grade.
const Q = new URLSearchParams(location.search);
const W = +(Q.get('w') || 1440), H = +(Q.get('h') || 2560), PX = H / 1920;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 float targets unavailable');

// ---------- math ----------
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)] };
const mmul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov * Math.PI / 360); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
const lookAt = (e, c, roll = 0) => { const z = V.norm(V.sub(e, c)); let up = [Math.sin(roll), Math.cos(roll), 0]; if (Math.abs(V.dot(up, z)) > .99) up = [0, 0, -1];
  const x = V.norm(V.cross(up, z)), y = V.cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); };
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const xform = (x = 0, y = 0, z = 0, ry = 0, s = 1, rz = 0) => { const c = Math.cos(ry), n = Math.sin(ry), a = Math.cos(rz), b = Math.sin(rz);
  const R = new Float32Array([c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, x, y, z, 1]);
  return mmul(R, new Float32Array([a * s, b * s, 0, 0, -b * s, a * s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1])); };
const boxM = (x0, x1, y0, y1, z0, z1) => new Float32Array([x1 - x0, 0, 0, 0, 0, y1 - y0, 0, 0, 0, 0, z1 - z0, 0, x0, y0, z0, 1]);
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

// ---------- geometry ----------  material: 0 concrete, 1 self-lit, 2 water, 3 paint, 4 earth, 5 falling water, 6 building
class Geo {
  constructor() { this.d = []; }
  tri(a, b, c, col, m, na, nb, nc) { const n = na || V.norm(V.cross(V.sub(b, a), V.sub(c, a))), k = typeof col === 'string' ? hex(col) : col;
    this.d.push(...a, ...n, ...k, m, ...b, ...(nb || n), ...k, m, ...c, ...(nc || n), ...k, m); }
  quad(a, b, c, d, col, m = 3) { this.tri(a, b, c, col, m); this.tri(a, c, d, col, m); }
  box(x, y, z, sx, sy, sz, col, m = 3) { const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2;
    this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f], col, m); this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e], col, m);
    this.quad([b, c, f], [b, c, e], [b, d, e], [b, d, f], col, m); this.quad([a, c, e], [a, c, f], [a, d, f], [a, d, e], col, m);
    this.quad([a, d, f], [b, d, f], [b, d, e], [a, d, e], col, m); this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f], col, m); return this; }
  // tapered cylinder along +y from (x,y,z); inward flips normals (shafts, tunnels)
  cyl(x, y, z, r0, r1, h, seg, col, m = 3, inward = false, caps = true, axis = 'y') {
    const P = (a, r, t) => axis === 'y' ? [x + Math.cos(a) * r, y + t, z - Math.sin(a) * r] : axis === 'z' ? [x + Math.cos(a) * r, y + Math.sin(a) * r, z + t] : [x + t, y + Math.sin(a) * r, z + Math.cos(a) * r];
    const N = a => { const s = inward ? -1 : 1; return axis === 'y' ? [s * Math.cos(a), 0, -s * Math.sin(a)] : axis === 'z' ? [s * Math.cos(a), s * Math.sin(a), 0] : [0, s * Math.sin(a), s * Math.cos(a)]; };
    for (let i = 0; i < seg; i++) { const a = i / seg * 6.28318, b = (i + 1) / seg * 6.28318;
      const p = P(a, r0, 0), q = P(b, r0, 0), r = P(b, r1, h), s = P(a, r1, h);
      this.tri(p, q, r, col, m, N(a), N(b), N(b)); this.tri(p, r, s, col, m, N(a), N(b), N(a));
      if (caps && !inward) { if (r1 > 0) this.tri(P(0, 0, h), s, r, col, m); if (r0 > 0) this.tri(P(0, 0, 0), q, p, col, m); } }
    return this; }
  ball(x, y, z, rx, ry, rz, col, m = 3, seg = 14) {
    const P = (i, j) => { const a = i / seg * 6.28318, b = (j / (seg / 2) - .5) * 3.14159; return [Math.cos(a) * Math.cos(b), Math.sin(b), -Math.sin(a) * Math.cos(b)]; };
    const T = n => [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz];
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg / 2; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      this.tri(T(a), T(b), T(c), col, m, a, b, c); this.tri(T(a), T(c), T(d), col, m, a, c, d); }
    return this; }
  // the tank pillar: 2 m wide x 7 m deep with rounded ends
  pillar(x, z, y0, h, col) { const pts = []; const r = 1.1;
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push([x + Math.cos(a) * r, z + 2.4 + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; pts.push([x + Math.cos(a) * r, z - 2.4 + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length];
      const A = [p[0], y0, p[1]], B = [q[0], y0, q[1]], C = [q[0], y0 + h, q[1]], D = [p[0], y0 + h, p[1]], na = [p[2], 0, p[3]], nb = [q[2], 0, q[3]];
      this.tri(A, C, B, col, 0, na, nb, nb); this.tri(A, D, C, col, 0, na, na, nb); }
    return this; }
  plane(x0, x1, z0, z1, y, nx, nz, col, m) { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), c = lerp(z0, z1, j / nz), d = lerp(z0, z1, (j + 1) / nz);
    this.quad([a, y, d], [b, y, d], [b, y, c], [a, y, c], col, m); } return this; }
  build() { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.d), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 40, o); });
    const n = this.d.length / 10; this.d = null; return { vao, n }; }
}

// ---------- programs ----------
function program(vs, fs) { const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + s); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const loc = {}; const u = n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n));
  return { p, u, use() { gl.useProgram(p); return this; },
    f(n, ...v) { if (u(n)) gl['uniform' + v.length + 'f'](u(n), ...v); }, i(n, v) { gl.uniform1i(u(n), v); }, m(n, v) { gl.uniformMatrix4fv(u(n), false, v); }, v3(n, v) { gl.uniform3fv(u(n), v); } }; }

const NOISE = `
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

const world = program(`
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aM;
uniform mat4 uVP,uM; uniform float uTime,uWave; out vec3 vW,vN,vC; flat out int vM;
void main(){ vec4 w=uM*vec4(aP,1.); vM=int(aM+.5);
 if(vM==2) w.y+=uWave*(sin(w.x*.9+uTime*3.1)*.5+sin(w.z*1.3-uTime*4.2)*.35+sin((w.x+w.z)*2.1+uTime*5.)*.15);
 vW=w.xyz; vN=mat3(uM)*aN; vC=aC; gl_Position=uVP*w; }`, `
in vec3 vW,vN,vC; flat in int vM;
uniform vec3 uCam,uSunDir,uSun,uShade,uFog; uniform vec2 uFogR,uFlow; uniform float uTime,uNight,uShadowOn,uWet;
uniform mat4 uSVP; uniform highp sampler2D uShadow; uniform vec4 uLP[10]; uniform vec3 uLC[10];
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
${NOISE}
void main(){
 vec3 n=normalize(vN); if(!gl_FrontFacing && vM!=0) n=-n; vec3 base=vC; vec3 an=abs(n);
 vec2 uv = an.y>.6 ? vW.xz : (an.x>an.z ? vW.zy : vW.xy);
 float flag=1.;
 if(vM==0){ float st=vn(uv*vec2(.35,.22))*.6+vn(uv*1.7)*.4; base*=.86+.26*st;
   if(an.y<.6){ base*=1.-.16*smoothstep(.55,.9,vn(vec2(uv.x*2.3,uv.y*.12)));
     float seam=step(fract(vW.y/2.4),.018); base*=1.-.28*seam;
     vec2 t=fract(vec2(uv.x/1.2,vW.y/1.2))-.5; base*=1.-.35*step(length(t),.045);
     base=mix(base,base*vec3(.62,.6,.55),uWet*smoothstep(3.6,2.6,vW.y+vn(uv)*.8)); } }
 if(vM==4){ base*=.82+.3*vn(uv*.8)+.12*step(.86,vn(uv*3.1)); }
 if(vM==3){ base*=.93+.12*vn(uv*1.3); }
 float lit=0.;
 if(vM==6 && an.y<.6){ vec2 c=vec2((an.x>an.z?vW.z:vW.x)/1.5,vW.y/1.7); vec2 f=fract(c);
   if(f.x>.2&&f.x<.8&&f.y>.25&&f.y<.78){ float on=step(.55,h21(floor(c))); base=mix(vec3(.22,.34,.5),vec3(1.,.86,.5),on*uNight); lit=on*uNight; } }
 if(vM==2){ vec2 p=vec2(vW.x,vW.z+vW.y*1.3)*.42-uFlow; float a=vn(p*vec2(1.7,.55)+vn(p*1.7+uTime*.3)); float b=vn(p*2.3+7.);
   base*=.86+.22*step(.48,a)+.12*step(.66,a*b+.2*b);
   base=mix(base,vec3(.93,.98,1.),step(.77,vn(p*vec2(4.2,.9)+vn(p*3.)))*.7); flag=0.; }
 if(vM==5){ float a=atan(vW.z,vW.x)*14.+vW.x*1.3; float s=vn(vec2(a*1.6,vW.y*.22+uTime*5.)); float s2=vn(vec2(a*4.,vW.y*.6+uTime*11.));
   base=mix(base,vec3(.95,.99,1.),step(.56,s)*.75+step(.72,s2)*.5); flag=0.; }
 vec3 col;
 if(vM==1){ col=base; flag=0.; }
 else{
  float vis=1.;
  if(uShadowOn>.5){ vec4 s=uSVP*vec4(vW+n*.12,1.); vec3 q=s.xyz/s.w*.5+.5;
    if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){ vis=0.; vec2 tx=vec2(1./2048.);
      for(int i=0;i<4;i++){ vec2 o=vec2(float(i%2),float(i/2))-.5; vis+=step(q.z-.0015,texture(uShadow,q.xy+o*tx*1.6).r)*.25; } } }
  float s=smoothstep(0.,.22,dot(n,uSunDir))*vis;
  col=base*mix(uShade,uSun,s)*(.9+.1*n.y);
  for(int i=0;i<10;i++){ if(uLP[i].w<=0.) continue; vec3 L=uLP[i].xyz-vW; float d=length(L); float k=clamp(1.-d*d/(uLP[i].w*uLP[i].w),0.,1.);
    col+=base*uLC[i]*k*k*(.3+.7*smoothstep(-.1,.4,dot(n,L/d))); }
  col=mix(col,base,lit);
 }
 float dist=length(vW-uCam); col=mix(col,uFog,smoothstep(uFogR.x,uFogR.y,dist)*.92);
 oC=vec4(col,1.); oN=vec4(n*flag,dist); }`);

const depthProg = program(`layout(location=0) in vec3 aP; uniform mat4 uVP,uM; void main(){gl_Position=uVP*uM*vec4(aP,1.);}`, `void main(){}`);

const QUAD = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0,1); }`;
const sky = program(QUAD, `in vec2 vUv; uniform vec3 uTop,uHor,uFog,uCloud; uniform vec3 uF,uR,uU; uniform vec3 uCam; uniform float uTime,uAmt;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; ${NOISE}
void main(){ vec2 p=vUv*2.-1.; vec3 d=normalize(uF+uR*p.x+uU*p.y); float y=clamp(d.y,0.,1.);
 vec3 c=mix(uHor,uTop,pow(y,.6));
 vec2 q=d.xz/(d.y+.18)*1.6+vec2(uTime*.04,0.); float n=vn(q)*.55+vn(q*2.3)*.3+vn(q*5.1)*.15;
 c=mix(c,uCloud,smoothstep(1.-uAmt,1.-uAmt+.07,n)*smoothstep(0.,.12,d.y));
 oC=vec4(c,1.); oN=vec4(0.,0.,0.,900.); }`);

// flat cartoon sprites (characters and effects): own ink, never outlined by the world ink
const sprite = program(`uniform mat4 uVP; uniform vec3 uPos,uRight,uUp; uniform vec2 uSize; uniform float uRot; out vec2 vUv; out vec3 vW;
void main(){ vec2 p=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1)); vUv=vec2(p.x,1.-p.y);
 vec2 o=(p-vec2(.5,.025))*uSize; o=mat2(cos(uRot),sin(uRot),-sin(uRot),cos(uRot))*o; vW=uPos+uRight*o.x+uUp*o.y; gl_Position=uVP*vec4(vW,1.); }`,
`in vec2 vUv; in vec3 vW; uniform sampler2D uTex; uniform vec3 uTint,uCam;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
void main(){ vec4 t=texture(uTex,vUv); if(t.a<.5) discard; oC=vec4(t.rgb/t.a*uTint,1.); oN=vec4(0.,0.,0.,length(vW-uCam)); }`);

const inkP = program(QUAD, `in vec2 vUv; uniform sampler2D uC,uN; uniform vec2 uTx; uniform float uPx; out vec4 o;
void main(){ vec4 c=texture(uC,vUv), n=texture(uN,vUv); float e=0.;
 if(n.a<400.){ float t=uPx*clamp(16./n.a,.55,1.5);
  vec4 l=texture(uN,vUv-vec2(uTx.x*t,0)), r=texture(uN,vUv+vec2(uTx.x*t,0)), u=texture(uN,vUv+vec2(0,uTx.y*t)), d=texture(uN,vUv-vec2(0,uTx.y*t));
  float lap=max(l.a+r.a-2.*n.a, u.a+d.a-2.*n.a)/n.a; e=smoothstep(.012,.03,lap);
  if(dot(n.xyz,n.xyz)>.5){ float m=1.; if(dot(r.xyz,r.xyz)>.5) m=min(m,dot(n.xyz,r.xyz)); if(dot(u.xyz,u.xyz)>.5) m=min(m,dot(n.xyz,u.xyz)); e=max(e,smoothstep(.75,.55,m)); }
  e*=1.-smoothstep(60.,220.,n.a)*.7; }
 o=vec4(mix(c.rgb,vec3(.045,.03,.06),e),n.a); }`);

const flatP = program(`layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; out vec4 vC; void main(){vC=aC; gl_Position=uVP*vec4(aP,1.);}`,
  `in vec4 vC; out vec4 o; void main(){o=vC;}`);

const blurP = program(QUAD, `in vec2 vUv; uniform sampler2D uS; uniform vec2 uTx; uniform float uFocus,uAmt; out vec4 o;
float coc(float d){ return clamp(abs(d-uFocus)/uFocus-.18,0.,1.)*uAmt; }
void main(){ vec4 c=texture(uS,vUv); float r=coc(c.a); vec3 s=c.rgb; float w=1.;
 for(int i=1;i<22;i++){ float a=float(i)*2.39996, k=sqrt(float(i)/22.); vec4 t=texture(uS,vUv+vec2(cos(a),sin(a))*k*max(r,1.)*uTx);
  float wt=clamp(coc(t.a)/max(r,.01),.05,1.); s+=t.rgb*wt; w+=wt; }
 o=vec4(s/w, clamp(r/3.,0.,1.)); }`);

const finalP = program(QUAD, `in vec2 vUv; uniform sampler2D uS,uB; uniform vec2 uTx; uniform float uFlash,uAlpha,uSat,uDark; out vec4 o;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){ vec3 c=texture(uS,vUv).rgb;
 vec3 a=texture(uS,vUv+uTx*vec2(.7,.35)).rgb, b=texture(uS,vUv-uTx*vec2(.7,.35)).rgb, d=texture(uS,vUv+uTx*vec2(-.35,.7)).rgb, e=texture(uS,vUv-uTx*vec2(-.35,.7)).rgb;
 float edge=abs(lum(a)-lum(b))+abs(lum(d)-lum(e)); c=mix(c,(a+b+d+e)*.25,clamp(edge*1.4,0.,.6));
 vec4 bl=texture(uB,vUv); c=mix(c,bl.rgb,bl.a);
 vec3 glow=max(bl.rgb-.82,0.); c+=glow*.35;
 c=mix(vec3(lum(c)),c,uSat); c=c/(1.+max(c-.8,0.)*.55); c=(c-.5)*1.06+.5;
 vec2 p=vUv-.5; c*=1.-dot(p,p)*.32; c*=1.-uDark; c=mix(c,vec3(1.),uFlash);
 o=vec4(c,uAlpha); }`);

// ---------- targets ----------
function tex(w, h, internal, format, type, filter = gl.LINEAR) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
function fbo(colors, depthTex, depthRb) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (depthTex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  if (depthRb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  if (colors.length) gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); else gl.drawBuffers([gl.NONE]);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer'); return f; }
const gC = tex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), gN = tex(W, H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST);
const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
const gF = fbo([gC, gN], null, rb);
const sT = tex(W, H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT), sF = fbo([sT], null, rb);
const bT = tex(W >> 1, H >> 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), bF = fbo([bT]);
const shT = tex(2048, 2048, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST), shF = fbo([], shT);
const emptyVao = gl.createVertexArray();
const dynVao = gl.createVertexArray(), dynBuf = gl.createBuffer(); gl.bindVertexArray(dynVao); gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

// ---------- one frame of one shot ----------
// F = { cam:{pos,look,fov,roll}, env, draws:[{mesh,m}], sprites:[...], fx:[floats], add:[floats], lights:[[x,y,z,r,cr,cg,cb]] }
function renderScene(F, t, alpha, flash, dark) {
  const E = F.env, C = F.cam, view = lookAt(C.pos, C.look, C.roll || 0), VP = mmul(persp(C.fov, W / H, .2, 1200), view);
  const sunDir = V.norm(E.sunDir);
  let SVP = IDENT;
  if (E.shadow) { const c = E.shadowAt || C.look; SVP = mmul(ortho(E.shadow, 1, 300), lookAt(V.add(c, V.mul(sunDir, 120)), c));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, 2048, 2048); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    depthProg.use().m('uVP', SVP); for (const d of F.draws) if (!d.noShadow) { depthProg.m('uM', d.m || IDENT); gl.bindVertexArray(d.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, d.mesh.n); } }
  gl.bindFramebuffer(gl.FRAMEBUFFER, gF); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
  const f = V.norm(V.sub(C.look, C.pos)), tn = Math.tan(C.fov * Math.PI / 360);
  sky.use(); sky.v3('uTop', E.top); sky.v3('uHor', E.hor); sky.v3('uCloud', E.cloud || [1, 1, 1]); sky.f('uAmt', E.clouds || 0); sky.f('uTime', t);
  sky.v3('uF', f); sky.v3('uR', V.mul([view[0], view[4], view[8]], tn * W / H)); sky.v3('uU', V.mul([view[1], view[5], view[9]], tn));
  gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  world.use(); world.m('uVP', VP); world.f('uTime', t); world.v3('uCam', C.pos); world.v3('uSunDir', sunDir); world.v3('uSun', E.sun); world.v3('uShade', E.shade);
  world.v3('uFog', E.fog); world.f('uFogR', ...E.fogR); world.f('uNight', E.night || 0); world.f('uShadowOn', E.shadow ? 1 : 0); world.m('uSVP', SVP); world.i('uShadow', 2); bind(2, shT);
  const near = (F.lights || []).slice().sort((a, b) => Math.hypot(a[0] - C.look[0], a[2] - C.look[2]) + Math.hypot(a[0] - C.pos[0], a[2] - C.pos[2]) - Math.hypot(b[0] - C.look[0], b[2] - C.look[2]) - Math.hypot(b[0] - C.pos[0], b[2] - C.pos[2]));
  const lp = new Float32Array(40), lc = new Float32Array(30); near.slice(0, 10).forEach((l, i) => { lp.set(l.slice(0, 4), i * 4); lc.set(l.slice(4, 7), i * 3); });
  gl.uniform4fv(world.u('uLP'), lp); gl.uniform3fv(world.u('uLC'), lc);
  for (const d of F.draws) { world.m('uM', d.m || IDENT); world.f('uWave', d.wave || 0); world.f('uFlow', ...(d.flow || [0, 0])); world.f('uWet', d.wet || 0); gl.bindVertexArray(d.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, d.mesh.n); }
  // sprites
  sprite.use(); sprite.m('uVP', VP); sprite.v3('uCam', C.pos); sprite.i('uTex', 0); gl.bindVertexArray(emptyVao);
  const right = V.norm([view[0], 0, view[8]]);
  for (const s of F.sprites || []) { bind(0, s.tex); sprite.v3('uPos', s.pos); sprite.v3('uRight', right); sprite.v3('uUp', [0, 1, 0]); sprite.f('uSize', s.w, s.h); sprite.f('uRot', s.rot || 0); sprite.v3('uTint', s.tint || E.char || [1, 1, 1]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  // ink
  gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, sF); inkP.use(); inkP.i('uC', 0); inkP.i('uN', 1); inkP.f('uTx', 1 / W, 1 / H); inkP.f('uPx', 1.9 * PX);
  bind(0, gC); bind(1, gN); gl.drawArrays(gl.TRIANGLES, 0, 3);
  // transparent effects (rain, spray) and additive light shafts
  gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); flatP.use(); flatP.m('uVP', VP); gl.bindVertexArray(dynVao); gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
  for (const [arr, mode] of [[F.fx, 0], [F.add, 1]]) { if (!arr || !arr.length) continue; gl.blendFuncSeparate(gl.SRC_ALPHA, mode ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, arr.length / 7); }
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindVertexArray(emptyVao);
  // lens blur (half res) and grade
  gl.bindFramebuffer(gl.FRAMEBUFFER, bF); gl.viewport(0, 0, W >> 1, H >> 1); blurP.use(); blurP.i('uS', 0); blurP.f('uTx', 1 / W, 1 / H);
  blurP.f('uFocus', Math.hypot(...V.sub(C.focus || C.look, C.pos))); blurP.f('uAmt', (C.dof || 0) * PX); bind(0, sT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); finalP.use(); finalP.i('uS', 0); finalP.i('uB', 1); finalP.f('uTx', 1 / W, 1 / H);
  finalP.f('uFlash', flash); finalP.f('uAlpha', alpha); finalP.f('uSat', E.sat || 1.1); finalP.f('uDark', dark || 0); bind(0, sT); bind(1, bT);
  if (alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
}
