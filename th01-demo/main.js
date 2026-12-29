/* TH-01 in a mountain meadow. Everything stands still, so all light is baked: the page only draws when the view changes. */
import * as THREE from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';

const $ = i => document.getElementById(i), R = Math.PI / 180, V3 = THREE.Vector3, canvas = $('view');
const fail = t => { $('loadT').textContent = t; $('bar').hidden = true; };
let gl; try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail('This page needs WebGL, which this browser has turned off.'); throw e; }

/* Tone: AgX with a little more contrast, like the pictures on the home page */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = pow( AgXToneMapping( color ), vec3( 1. / 2.2 ) ); c = mix( c, c * c * ( 3. - 2. * c ), CONTRAST ); c = pow( c, vec3( 2.2 ) ); float l = dot( c, vec3( .2126, .7152, .0722 ) ); return max( vec3( 0. ), mix( vec3( l ), c, SATURATION ) ); }'
    .replace('CONTRAST', '.42').replace('SATURATION', '1.0'));
gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = 1.05;
const small = Math.min(innerWidth, innerHeight) < 600 || gl.capabilities.maxTextureSize < 8192;
gl.setPixelRatio(Math.min(devicePixelRatio, 2));

/* The model's axes: x along the house, y across it, z up. The group `world` turns them into three.js axes. */
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .05, 3000), world = new THREE.Group(); world.rotation.x = -Math.PI / 2; scene.add(world);
const toWorld = (x, y, z) => new V3(x, z, -y), SUN = new V3(.42, -.72, .50).normalize(), MID = [3.7, .2];
const OPEN = 'vec3(0.8749,0.9404,1.1415)';                      // sun and sky on open ground, set by the bake
const eye = { value: new V3() }, glsl = { frag: '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n' };

/* ---------------------------------------------------------------- loading */
let got = 0; const JOBS = 11, tick = () => { got++; $('bar').firstChild.style.width = 100 * got / JOBS + '%'; };
const s = small ? '-s' : '', loader = new THREE.TextureLoader();
async function tex(name, o = {}) {
  const t = await loader.loadAsync('data/' + name + '.webp'); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = o.an || 1; if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.wrapX) t.wrapS = THREE.RepeatWrapping;
  if (o.flat) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } tick(); return t;
}
async function model(name) {
  const r = await fetch('data/' + name + '.bin.gz'); if (!r.ok) throw Error(name + ' ' + r.status);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); await MeshoptDecoder.ready;
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = ([o, l]) => new Uint8Array(b, 4 + n + o, l), P = {};
  for (const [k, p] of Object.entries(H.parts)) {
    const v = new Uint8Array(p.nv * p.stride), i = new Uint8Array(p.ni * 4); MeshoptDecoder.decodeVertexBuffer(v, p.nv, p.stride, at(p.v)); MeshoptDecoder.decodeIndexBuffer(i, p.ni, 4, at(p.i));
    const g = new THREE.BufferGeometry(), u16 = new THREE.InterleavedBuffer(new Uint16Array(v.buffer), p.stride / 2), u8 = new THREE.InterleavedBuffer(v, p.stride), i8 = new THREE.InterleavedBuffer(new Int8Array(v.buffer), p.stride);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(u16, 3, 0, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(i.buffer), 1));
    if (k !== 'plant') g.setAttribute('normal', new THREE.InterleavedBufferAttribute(i8, 3, 8, true));
    if (p.stride === 28) { g.setAttribute('uv', new THREE.InterleavedBufferAttribute(u16, 2, 6, true)); g.setAttribute('paint', new THREE.InterleavedBufferAttribute(u8, 3, 16, true)); g.setAttribute('kind', new THREE.InterleavedBufferAttribute(u8, 4, 20, true)); g.setAttribute('calm', new THREE.InterleavedBufferAttribute(u8, 4, 24, true)); }
    if (k === 'plant') g.setAttribute('paint', new THREE.InterleavedBufferAttribute(u8, 3, 8, true));
    P[k] = { g, lo: p.lo, size: p.size };
  }
  const f = q => new Float32Array(at(q).slice().buffer); tick(); if (!H.ground) return { P }; return { P, walk: { ...H.walk, d: at(H.walk.d).slice() }, ground: { ...H.ground, h: f(H.ground.h) }, trees: { ...H.trees, d: f(H.trees.d) } };
}
const put = (p, m) => { const q = new THREE.Mesh(p.g, m); q.position.set(...p.lo); q.scale.setScalar(p.size); world.add(q); return q; };

/* ---------------------------------------------------------------- ground, grass and trees */
let height = () => 0;
function groundMesh(G, U) {
  const N = G.nr * G.na + G.na, P = new Float32Array(N * 3), I = [], rad = i => G.r * (i / G.nr) ** G.p;
  for (let i = 0; i <= G.nr; i++) for (let k = 0; k < G.na; k++) { const a = k * 2 * Math.PI / G.na, j = i * G.na + k; P.set([MID[0] + rad(i) * Math.cos(a), MID[1] + rad(i) * Math.sin(a), G.h[j]], j * 3); if (i < G.nr) { const b = i * G.na + (k + 1) % G.na; I.push(j, j + G.na, b, b, j + G.na, b + G.na); } }
  height = (x, y) => { const dx = x - MID[0], dy = y - MID[1], i = Math.min(G.nr - 1.001, G.nr * (Math.hypot(dx, dy) / G.r) ** (1 / G.p)), a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1 * G.na, i0 = i | 0, k0 = (a | 0) % G.na, k1 = (k0 + 1) % G.na, u = i - i0, v = a - (a | 0), h = (p, q) => G.h[p * G.na + q]; return (h(i0, k0) * (1 - v) + h(i0, k1) * v) * (1 - u) + (h(i0 + 1, k0) * (1 - v) + h(i0 + 1, k1) * v) * u; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
  world.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: LIGHT + `
uniform sampler2D grass,gravel;uniform vec3 eye;varying vec3 p;
void main(){vec3 l=light(p.xy);vec3 m=mask(p.xy);float d=distance(p,eye);
 vec3 g=mix(texture2D(grass,p.xy/3.).rgb,texture2D(grass,p.xy/7.3+.31).rgb,smoothstep(6.,30.,d)*.6);
 vec3 s=mix(texture2D(gravel,p.xy/2.).rgb,texture2D(gravel,p.xy/2.9+.43).rgb,.5*smoothstep(.35,.65,m.z));
 g*=tint(m.z)*vec3(1.75,1.55,1.7);vec3 c=mix(g,s,m.x)*l;
 gl_FragColor=vec4(c,1.);${glsl.frag}}` })));
}
let LIGHT = '';
function grassMesh(U, M) {
  const B = 9, P = [], I = []; for (let b = 0; b < B; b++) { const k = P.length / 3; for (const [x, z] of [[-1, 0], [1, 0], [-.8, .55], [.8, .55], [0, 1]]) P.push(x, b, z); I.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const n = small ? 9000 : 30000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, A = new Float32Array(n * 4); let k = 0, tries = 0;
  while (k < n && tries++ < n * 6) { const d = 3 + 25 * Math.sqrt(r()) , a = r() * 6.283, x = MID[0] + d * 1.1 * Math.cos(a), y = MID[1] + d * Math.sin(a); if (M(x, y) > .35 + .3 * r() || r() < (d - 14) / 26) continue; A.set([x, y, height(x, y), r()], k++ * 4); }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = k;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: LIGHT + `
attribute vec4 at;uniform vec3 eye;varying vec3 c;float h1(float n){return fract(sin(n)*43758.5453);}
void main(){float b=position.y+at.w*917.;vec3 o=at.xyz;vec2 j=vec2(h1(b*1.7),h1(b*2.9))-.5;o.xy+=j*.42;float t=h1(b*3.7)*6.283,h=mix(.05,.17,h1(b*5.3))*(1.-.6*smoothstep(18.,29.,distance(o.xy,vec2(${MID}))));
 float d=distance(o,eye),w=max(.0032*mix(.6,1.3,h1(b*7.1)),d*.00055);vec2 e=vec2(cos(t),sin(t));float z=position.z,l=h*mix(.15,.8,h1(b*8.3));
 vec3 v=o+vec3(vec2(-e.y,e.x)*position.x*w+e*l*z*z,h*z-.012);
 vec3 a=mix(GRASSLO,GRASSHI,h1(b*11.));c=a*mix(.35,1.35,z)*tint(mask(o.xy).z)*light(o.xy);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`.replace('GRASSLO', 'vec3(.050,.082,.020)').replace('GRASSHI', 'vec3(.165,.185,.062)'), fragmentShader: `varying vec3 c;void main(){gl_FragColor=vec4(c,1.);${glsl.frag}}` }));
  m.frustumCulled = false; world.add(m);
}
function treeMesh(T, map) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 0, 1, .5, 0, 1], 3)); g.setIndex([0, 1, 3, 0, 3, 2]);
  const L = []; for (let i = 0; i < T.n; i++) L.push([...T.d.subarray(i * 5, i * 5 + 5)]); const A = new Float32Array(T.n * 4), B = new Float32Array(T.n * 2); L.forEach(([x, y, v, k, z], i) => { A.set([x, y, z - .1, k * T.H[v] * 1.03], i * 4); B.set([v, k], i * 2); });
  g.setAttribute('at', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('vk', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = T.n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: map }, eye }, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: `
attribute vec4 at;attribute vec2 vk;uniform vec3 eye;varying vec2 a,b;varying float f;
void main(){vec2 d=normalize(eye.xy-at.xy);float k=mod(atan(d.y,d.x)/6.2831853*12.+12.,12.),i=floor(k);f=smoothstep(.25,.75,k-i);
 vec2 u=vec2(position.x+.5,position.z);float r=(3.-vk.x+u.y)/4.;a=vec2((mod(i,12.)+u.x)/12.,r);b=vec2((mod(i+1.,12.)+u.x)/12.,r);
 vec3 p=at.xyz+vec3(vec2(-d.y,d.x)*position.x*at.w*.5625,position.z*at.w);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: `
uniform sampler2D map;varying vec2 a,b;varying float f;
void main(){vec4 c=mix(texture2D(map,a),texture2D(map,b),f);float w=max(fwidth(c.a),.05);c.a=clamp((c.a-.36)/w+.5,0.,1.);if(c.a<.02)discard;gl_FragColor=vec4(c.rgb*.6,c.a);${glsl.frag}}` }));
  m.frustumCulled = false; world.add(m);
}

/* ---------------------------------------------------------------- sky, mountains and reflections */
const SKY = `uniform sampler2D full,band;uniform float has;
vec3 skyAt(vec3 d){float u=atan(d.x,d.y)/6.2831853+.5,e=asin(clamp(d.z,-1.,1.))/.017453293;vec3 a=textureLod(full,vec2(u,(e+90.)/180.),0.).rgb;if(has>.5){float k=smoothstep(-11.5,-9.,e)*(1.-smoothstep(40.,47.,e));if(k>0.)a=mix(a,textureLod(band,vec2(u,(e+12.)/60.),0.).rgb,k);}return a*1.8;}`;
function sky(full, band) {
  const mk = has => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { full: { value: full }, band: { value: band }, has: { value: has } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY + `varying vec3 p;void main(){gl_FragColor=vec4(skyAt(normalize(p)),1.);${glsl.frag}}` });
  const g = new THREE.SphereGeometry(1500, 48, 32), q = new THREE.Mesh(g, mk(1)); q.renderOrder = -10; q.frustumCulled = false; world.add(q);
  const e = new THREE.Scene(), w = new THREE.Group(); w.rotation.x = -Math.PI / 2; e.add(w); w.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), mk(0)));
  const d = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .9, .76).multiplyScalar(90), side: THREE.DoubleSide })); d.position.copy(SUN).multiplyScalar(45); w.add(d); e.updateMatrixWorld(true); d.lookAt(0, 0, 0);
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(e, 0, .1, 100).texture; pm.dispose(); return q;
}

/* ---------------------------------------------------------------- the house */
function houseMaterial(light) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, lightMap: light, lightMapIntensity: 3 * Math.PI, envMapIntensity: 1, side: THREE.DoubleSide }); light.channel = 0;
  m.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 paint;attribute vec4 kind,calm;varying vec3 vPaint,vAt;varying vec4 vKind,vCalm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint=paint*paint;vKind=kind;vCalm=vec4(calm.rgb*calm.rgb*3.*PI,calm.a);vAt=(modelMatrix*vec4(position,1.)).xyz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPaint,vAt;varying vec4 vKind,vCalm;
float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb=vPaint;
if(vKind.w>.2&&vKind.w<.5){float a=n3(vAt*vec3(1.6,55.,55.)+n3(vAt*vec3(1.2,4.,4.))*3.);diffuseColor.rgb*=.90+.18*a;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.04,vKind.x);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vKind.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vPaint*vec3(1.,.88,.72)*vKind.z*6.;')
      // the baked light holds all diffuse light; reflections fade where little daylight arrives
      .replace('#include <lights_fragment_maps>', `vec3 baked=mix(texture2D(lightMap,vLightMapUv).rgb*lightMapIntensity,vCalm.rgb,vCalm.a);irradiance+=baked;
vec3 at=vec3(vAt.x,-vAt.z,vAt.y);float room=step(.05,at.x)*step(at.x,7.42)*step(abs(at.y),1.17)*step(at.x>2.4?.86:1.86,at.z)*step(at.z,3.42);
float day=smoothstep(.0,.55,dot(vCalm.rgb,vec3(.2126,.7152,.0722))/PI)*(1.-room);vec3 rd=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
radiance+=min(getIBLRadiance(geometryViewDir,geometryNormal,material.roughness),vec3(9.))*day;
radiance+=vCalm.rgb/PI*(.55+.45*rd.y+.25*sin(rd.x*5.+rd.z*3.))*(1.-day);`);
  };
  return m;
}
const paneMaterial = (full, band, part, tint = 0) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { full: { value: full }, band: { value: band }, has: { value: 1 }, eye, inside: IN }, vertexShader: 'varying vec3 p,n;void main(){vec4 w=vec4(position*scaleOf+moveOf,1.);p=w.xyz;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'.replace('scaleOf', part.size.toFixed(6)).replace('moveOf', `vec3(${part.lo.map(v => v.toFixed(6))})`), fragmentShader: SKY + `uniform vec3 eye;uniform float inside;varying vec3 p,n;
void main(){vec3 v=normalize(p-eye),m=normalize(n);float c=abs(dot(v,m)),f=.045+.80*pow(1.-c,5.);vec3 r=reflect(v,m);f*=1.-.85*inside;f*=1.15;float a=1.-(1.-TINT)*(1.-f);gl_FragColor=vec4(skyAt(r)*f/a,a);${glsl.frag}}`.replace('TINT', tint.toFixed(2)) });
const IN = { value: 0 };

/* ---------------------------------------------------------------- start */
const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.dampingFactor = .07; orbit.minDistance = 7.5; orbit.maxDistance = 24; orbit.maxPolarAngle = Math.PI * .52; orbit.enablePan = false;
const HOME = { p: [-7.4, -12.6, 3.7], t: [1.9, 0, 1.6] };
let dirty = 3; const wake = (n = 3) => { dirty = Math.max(dirty, n); };
orbit.addEventListener('change', () => wake());

async function start() {
  const [M, L, near, far, mask, grass, gravel, trees, full, band, T] = await Promise.all([model('model'), tex('light' + s, { an: 4 }), tex('ground-near' + s), tex('ground-far'), tex('mask', { data: true }), tex('grass' + s, { wrap: true, an: 8 }), tex('gravel' + s, { wrap: true, an: 8 }), tex('trees' + s), tex('sky', { flat: true, wrapX: true }), tex('view' + s, { flat: true, wrapX: true }), model('truck')]);
  LIGHT = `uniform sampler2D lnear,lfar,msk;
float nearK(vec2 p){vec2 d=abs(p-vec2(${MID}));return 1.-smoothstep(15.5,17.5,max(d.x,d.y));}
vec2 un(vec2 p){return (p-vec2(${MID}))/36.+.5;}vec2 uf(vec2 p){return (p-vec2(${MID}))/200.+.5;}
vec3 light(vec2 p){float k=nearK(p);return mix(texture2D(lfar,uf(p)).rgb,texture2D(lnear,un(p)).rgb,k)*3./${OPEN};}
vec3 mask(vec2 p){float k=nearK(p);vec3 f=texture2D(msk,uf(p)).rgb;return vec3(mix(f.g,texture2D(msk,un(p)).r,k),0.,f.b);}
vec3 tint(float m){return mix(vec3(.80,.86,.78),vec3(1.24,1.12,1.0),smoothstep(.15,.85,m));}
`;
  const U = { lnear: { value: near }, lfar: { value: far }, msk: { value: mask }, grass: { value: grass }, gravel: { value: gravel }, eye };
  groundMesh(M.ground, U);
  const mc = document.createElement('canvas'), mw = mask.image.width; mc.width = mc.height = mw; const mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(mask.image, 0, 0); const md = mx.getImageData(0, 0, mw, mw).data;
  grassMesh(U, (x, y) => { const a = Math.max(Math.abs(x - MID[0]), Math.abs(y - MID[1])) < 17, r = a ? 36 : 200, u = Math.min(mw - 1, ((x - MID[0]) / r + .5) * mw | 0), v = Math.min(mw - 1, (.5 - (y - MID[1]) / r) * mw | 0); return md[(v * mw + u) * 4 + (a ? 0 : 1)] / 255; });
  treeMesh(M.trees, trees); const dome = sky(full, band); dome.onBeforeRender = () => {};
  const hm = houseMaterial(L), house = put(M.P.house, hm);
  // the two doors turn on their hinges: hinge place, how far they open, the middle of the doorway
  for (const [k, x, y, a, c] of [['door1', 3.503, 1.182, 1.75, [3.93, 1.14]], ['door2', 7.232, -.338, -1.75, [7.19, 0]]]) { const g = new THREE.Group(); g.position.set(x, y, 0); world.add(g); for (const q of k === 'door2' ? [put(M.P[k], hm), 0] : [put(M.P[k], hm)]) if (q) { q.position.x -= x; q.position.y -= y; g.add(q); } doors.push({ g, a, c, u: 0 }); }
  walk = M.walk;
  put(M.P.plant, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute vec3 paint;varying vec3 c;void main(){c=paint*paint*1.1;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 c;void main(){gl_FragColor=vec4(c,1.);${glsl.frag}}` }));
  const pp = M.P.pane, pm = paneMaterial(full, band, pp); const pane = put(pp, pm); pane.renderOrder = 5;
  { const p2 = M.P.glass2, g2 = put(p2, paneMaterial(full, band, p2)), d = doors[1].g; g2.position.x -= d.position.x; g2.position.y -= d.position.y; g2.renderOrder = 5; d.add(g2); }
  // the concept truck: its light is baked into its points; tinted glass goes over what lies behind it
  const truck = put(T.P.truck, hm); for (const [k, a] of [['glass', .42], ['glassdark', .8]]) { const z = paneMaterial(full, band, T.P[k], a); z.colorWrite = false; z.depthWrite = true; put(T.P[k], z).renderOrder = 3; put(T.P[k], paneMaterial(full, band, T.P[k], a)).renderOrder = 4; }        // depth first, so only the nearest pane shows
  parts = [house, doors[0].g, doors[1].g, truck, pane]; window.TH = { look: (x, y, z) => { const d = toWorld(x, y, z ?? cam.position.y).sub(cam.position).normalize(); roam.yaw = Math.atan2(-d.x, -d.z); roam.pitch = Math.asin(d.y); }, cam, orbit, gl, scene, world, wake, frame, house };
  cam.position.copy(toWorld(...HOME.p)); orbit.target.copy(toWorld(...HOME.t)); fit(); orbit.update(); resize();
  $('load').classList.add('off'); setTimeout(() => $('load').hidden = true, 700); wake(); requestAnimationFrame(loop);
}
let parts = [], walk = null; const doors = [];
const fit = () => { if (innerWidth < innerHeight) { const t = orbit.target, d = cam.position.clone().sub(t); cam.position.copy(t).addScaledVector(d, Math.min(1.5, 23 / d.length())); } };
function resize() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = (roam ? roam.wide ? 68 : roam.walk ? 62 : 50 : 42) * (w < h ? 1.3 : 1); cam.updateProjectionMatrix(); wake(); }
addEventListener('resize', resize);

/* ---------------------------------------------------------------- drawing: only when something changed */
const last = { p: new V3(), q: new THREE.Quaternion() }; let t0 = 0, glow = 0;
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - t0) / 1000); t0 = t; frame(dt); }
function frame(dt, force) {
  doorStep(dt);
  if (roam) roamStep(dt); else { if (fly) flyStep(); orbit.update(); const h = height(cam.position.x, -cam.position.z) + .3; if (cam.position.y < h) cam.position.y = h; }
  const p = cam.position; eye.value.set(p.x, -p.z, p.y);
  const inn = eye.value.x > .05 && eye.value.x < 7.35 && Math.abs(eye.value.y) < 1.15 && eye.value.z > (eye.value.x > 2.4 ? .9 : 1.9) && eye.value.z < 3.4 ? 1 : 0; glow += (inn - glow) * (force ? 1 : 1 - Math.exp(-dt * 4)); if (Math.abs(inn - glow) > .004) wake(1); else glow = inn;
  gl.toneMappingExposure = 1.05 + .55 * glow; IN.value = glow;
  if (last.p.distanceToSquared(p) > 1e-9 || last.q.angleTo(cam.quaternion) > 1e-5) wake(1);
  if (dirty <= 0 && !force) return; dirty--; last.p.copy(p); last.q.copy(cam.quaternion); gl.render(scene, cam);
}

/* ---------------------------------------------------------------- Explore: a free camera. Drag looks round, the wheel flies towards the pointer, W A S D and Q E fly, a double click goes to that spot */
let fly = null, roam = null; const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function flyStep() { const u = ease((performance.now() - fly.t0) / fly.ms); cam.position.lerpVectors(fly.p0, fly.p1, u); orbit.target.lerpVectors(fly.a0, fly.a1, u); wake(); if (u >= 1) { fly = null; orbit.enabled = true; } }
const ray = new THREE.Raycaster(), ndc = e => { const b = canvas.getBoundingClientRect(); return new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
function sight(p) {                                    // the first thing along this line of sight: point and distance
  ray.setFromCamera(p, cam); ray.near = 0; ray.far = 24; const h = ray.intersectObjects(parts.slice(0, 4), true)[0]; if (h) return { d: h.distance, p: h.point };
  const r = ray.ray, t = r.direction.y < -.01 ? Math.min(24, (r.origin.y - height(r.origin.x, -r.origin.z)) / -r.direction.y) : 8; return { d: Math.max(.05, t), p: r.at(t, new V3()), far: true };
}
const roamDir = () => new V3(-Math.sin(roam.yaw) * Math.cos(roam.pitch), Math.sin(roam.pitch), -Math.cos(roam.yaw) * Math.cos(roam.pitch)), roamSide = () => new V3(Math.cos(roam.yaw), 0, -Math.sin(roam.yaw)), turnTo = (a, b) => ((b - a) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
const press = i => ['vOrbit', 'vWalk', 'vRoam', 'vIn'].forEach(k => $(k).setAttribute('aria-pressed', k === i));
const coarse = matchMedia('(pointer:coarse)').matches;
function roamStart(wide, walking) {
  fly = null; orbit.enabled = false; const d = cam.getWorldDirection(new V3());
  roam = { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(Math.max(-1, Math.min(1, d.y))), v: new V3(), keys: new Set(), d: 3, at: 0, pts: new Map(), go: null, wide, walk: walking };
  press(wide ? 'vIn' : walking ? 'vWalk' : 'vRoam'); for (const b of $('fly').children) { const [t, l] = FLY[b.dataset.f][walking ? 1 : 0]; b.textContent = t; b.setAttribute('aria-label', l); } $('tip').hidden = false; $('rooms').hidden = !wide; $('fly').hidden = wide; cam.near = .02;
  $('tipT').textContent = wide ? 'Drag to look round.' : walking ? coarse ? 'Drag to look round, hold the buttons to walk. The doors open as you come near.' : 'Walk with W A S D or the arrow keys, drag to look round. Hold Shift to go faster. The doors open as you come near.' : coarse ? 'Drag to look round. Pinch to fly in or out, drag with two fingers to slide. Double tap a part to go to it.' : 'Drag to look round. Scroll to fly to the pointer, or use W A S D, and Q and E for down and up. Hold Shift to go faster. Double-click a part to go to it.';
  $('tipT').hidden = false; clearTimeout(tipOff); tipOff = setTimeout(() => $('tipT').hidden = true, 9000); resize(); canvas.focus({ preventScroll: true });
}
let tipOff = 0;
const FLY = { in: [['+', 'Fly forward'], ['▲', 'Walk forward']], out: [['−', 'Fly back'], ['▼', 'Walk back']], up: [['Up', 'Fly up'], ['◀', 'Turn left']], down: [['Down', 'Fly down'], ['▶', 'Turn right']] };
const ROOMS = { Kitchen: [[4.35, .1, 2.42], [7.3, .35, 1.9]], Garden: [[5.55, .3, 2.45], [4.35, -1, 2.1]], Table: [[6.75, .02, 2.42], [2.6, .1, 1.85]], Bath: [[3.62, .28, 2.45], [2.6, -.75, 1.85]], Bed: [[1.75, .1, 3.0], [-.2, 0, 2.6]] };
function room(n) { const [p, t] = ROOMS[n], a = toWorld(...p), d = toWorld(...t).sub(a).normalize(); cam.position.copy(a); roam.yaw = Math.atan2(-d.x, -d.z); roam.pitch = Math.asin(d.y); roam.go = null; roam.v.set(0, 0, 0); for (const b of $('rooms').children) b.setAttribute('aria-pressed', b.textContent === n); wake(); }
for (const n of Object.keys(ROOMS)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => room(n); $('rooms').append(b); }
$('vRoam').onclick = () => { if (roam?.wide || roam?.walk) { roam = null; cam.position.copy(toWorld(9.6, -6.2, 2.6)); cam.lookAt(toWorld(4.6, 0, 1.8)); } if (!roam) roamStart(false); };
$('vWalk').onclick = () => { if (roam?.walk) return; roam = null; feet = { x: 10.6, y: -1.7, h: 0, z: 0, e: EYE, s: EYE }; cam.position.copy(toWorld(feet.x, feet.y, EYE)); cam.lookAt(toWorld(7.3, 0, 1.7)); roamStart(false, true); };
$('vIn').onclick = () => { if (!roam?.wide) { roamStart(true); room('Kitchen'); glow = 1; } };
$('vOrbit').onclick = () => { const was = roam; roam = null; cam.near = .05; press('vOrbit'); $('tip').hidden = true; cam.up.set(0, 1, 0); orbit.target.copy(toWorld(...HOME.t)); const d = cam.position.clone().sub(orbit.target);
  if (!was || was.wide || was.walk || d.length() < 8) { cam.position.copy(toWorld(...HOME.p)); fit(); } orbit.enabled = true; glow = 0; resize(); };
/* ---------------------------------------------------------------- Walk: a person 1.75 m tall. The model brings a grid of 5 cm cells with the height a foot finds there and the free room above it */
const EYE = 1.62; let feet = null;
function ground(x, y, h) {                             // [height, free room] a step of at most 30 cm away from h, or null where a body does not fit
  const W = walk, i = Math.floor((x - W.x) / W.c), j = Math.floor((y - W.y) / W.c), g = height(x, y); if (Math.hypot(x - MID[0], y - MID[1]) > 17) return null;
  if (i < 0 || j < 0 || i >= W.nx || j >= W.ny) return h < .34 ? [g, 9] : null; const n = W.nx * W.ny, k = i * W.ny + j, z = W.d[n + k] / 100;
  if (z && Math.abs(z - h) <= .32) return [z, W.d[2 * n + k] / 50]; return W.d[k] && h < .34 ? [g, W.d[k] / 50] : null;
}
function walkStep(dt) {
  const r = roam, k = r.keys, a = (...q) => q.some(i => k.has(i)) ? 1 : 0; r.yaw += (a('ArrowLeft', 'up') - a('ArrowRight', 'down')) * 1.7 * dt;
  const f = a('KeyW', 'ArrowUp', 'in') - a('KeyS', 'ArrowDown', 'out'), s = a('KeyD') - a('KeyA'), L = Math.hypot(f, s) || 1, v = 1.35 * (a('ShiftLeft', 'ShiftRight') ? 2 : 1), sn = Math.sin(r.yaw), cs = Math.cos(r.yaw);
  const want = new V3((-sn * f + cs * s) / L * v, (cs * f + sn * s) / L * v, 0); r.v.lerp(want, 1 - Math.exp(-dt * 10)); if (r.v.lengthSq() < 1e-4) r.v.set(0, 0, 0);
  let left = r.v.length() * dt; const dir = Math.atan2(r.v.y, r.v.x), p = feet;
  while (left > 1e-5) { const l = Math.min(.03, left); left -= l; let ok = false;     // blocked: slide along whatever is in the way
    for (const t of [0, .4, -.4, .8, -.8, 1.2, -1.2]) { const d = l * Math.cos(t), x = p.x + Math.cos(dir + t) * d, y = p.y + Math.sin(dir + t) * d, g = ground(x, y, p.h); if (g) { p.x = x; p.y = y; p.h = g[0]; p.e = Math.max(.75, Math.min(EYE, g[1] - .14)); ok = true; break; } }
    if (!ok) { r.v.multiplyScalar(.5); break; } }
  const q = 1 - Math.exp(-dt * 9); p.z += (p.h - p.z) * q; p.s += (p.e - p.s) * q;
  if (Math.abs(p.h - p.z) > .001 || Math.abs(p.e - p.s) > .001 || r.v.lengthSq()) wake(2); cam.position.copy(toWorld(p.x, p.y, p.z + p.s)); cam.up.set(0, 1, 0); cam.lookAt(roamDir().add(cam.position));
}
function doorStep(dt) {                                // a door opens for a walker within 1.6 m and shuts behind them
  for (const d of doors) { const on = roam?.walk && Math.hypot(feet.x - d.c[0], feet.y - d.c[1]) < 1.6 && Math.abs(feet.h - .8) < .95 ? 1 : 0; if (d.u === on) continue; d.u = Math.abs(on - d.u) < .002 ? on : d.u + (on - d.u) * (1 - Math.exp(-dt * 4)); d.g.rotation.z = d.a * d.u; wake(2); }
}
function roamStep(dt) {
  if (roam.walk) return walkStep(dt);
  const r = roam, k = r.keys, f = roamDir(), s = roamSide(), a = i => k.has(i) ? 1 : 0; if (performance.now() - r.at > 260 && k.size) { r.d = sight(new THREE.Vector2(0, 0)).d; r.at = performance.now(); }
  const sp = Math.max(.25, Math.min(5, r.d * .7)) * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.6 : 1), want = new V3().addScaledVector(f, a('KeyW') + a('ArrowUp') + a('in') - a('KeyS') - a('ArrowDown') - a('out')).addScaledVector(s, a('KeyD') + a('ArrowRight') - a('KeyA') - a('ArrowLeft')); want.y += a('KeyE') + a('up') - a('KeyQ') - a('down');
  if (want.lengthSq()) { want.normalize().multiplyScalar(sp); r.go = null; } r.v.lerp(want, 1 - Math.exp(-dt * 9)); if (r.v.lengthSq() < 1e-6) r.v.set(0, 0, 0); cam.position.addScaledVector(r.v, dt);
  if (r.go) { const q = 1 - Math.exp(-dt * 5.5); cam.position.lerp(r.go.p, q); if (r.go.y !== undefined) { r.yaw += turnTo(r.yaw, r.go.y) * q; r.pitch += (r.go.t - r.pitch) * q; } if (cam.position.distanceTo(r.go.p) < .0015) r.go = null; }
  const p = cam.position, x = p.x - MID[0], z = p.z + MID[1], R0 = Math.hypot(x, z); if (R0 > 19) { p.x = MID[0] + x * 19 / R0; p.z = z * 19 / R0 - MID[1]; } p.y = Math.min(11, Math.max(height(p.x, -p.z) + .12, p.y)); cam.up.set(0, 1, 0); cam.lookAt(f.add(p));
}
{ const own = e => roam && e.target === canvas; let was = null, tap = 0, tapAt = [0, 0];
  const goToSpot = e => { if (roam.wide || roam.walk) return; const h = sight(ndc(e)); if (h.far && h.d > 23) return; const d = h.p.clone().sub(cam.position), L = d.length(), n = d.normalize(); roam.go = { p: h.p.clone().addScaledVector(n, -Math.min(L, Math.max(.3, Math.min(1.2, L * .3)))), y: Math.atan2(-n.x, -n.z), t: Math.asin(n.y) }; };
  canvas.addEventListener('pointerdown', e => { fly = null; if (!own(e)) return; canvas.setPointerCapture(e.pointerId); roam.go = null; roam.pts.set(e.pointerId, [e.clientX, e.clientY, !roam.wide && !roam.walk && (e.button === 2 || e.shiftKey)]); was = null; roam.d = sight(ndc(e)).d; if (e.pointerType === 'touch' && roam.pts.size === 1) { const t = performance.now(); if (t - tap < 320 && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 30) goToSpot(e); tap = t; tapAt = [e.clientX, e.clientY]; } });
  canvas.addEventListener('pointermove', e => { const q = roam?.pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1], w = 2 * Math.tan(cam.fov * R / 2) / innerHeight; q[0] = e.clientX; q[1] = e.clientY;
    const slide = (x, y) => { const u = new V3(0, 1, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(roamSide(), -x * w * roam.d).addScaledVector(u, y * w * roam.d); };
    if (roam.pts.size === 1 || roam.wide || roam.walk) { if (q[2]) slide(dx, dy); else { roam.yaw += dx * w * .95; roam.pitch = Math.max(-1.5, Math.min(1.5, roam.pitch + dy * w * .95)); } return; }
    const P = [...roam.pts.values()], c = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], L = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]); if (was) { slide(c[0] - was.c[0], c[1] - was.c[1]); const m1 = Math.log(L / was.L) * roam.d; cam.position.addScaledVector(roamDir(), m1); roam.d = Math.max(.05, roam.d - m1); } was = { c, L }; });
  const up = e => { roam?.pts.delete(e.pointerId); was = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => { if (roam) e.preventDefault(); }); canvas.addEventListener('dblclick', e => { if (own(e) && !coarse) goToSpot(e); });
  let seen = null, when = 0; canvas.addEventListener('wheel', e => { if (!roam) return; e.preventDefault(); if (roam.wide || roam.walk) return; const p = ndc(e), t = performance.now(); if (!seen || t - when > 160) seen = sight(p); when = t; const n = new V3(p.x, p.y, .5).unproject(cam).sub(cam.position).normalize(), k = Math.max(-1.2, Math.min(1.2, -(e.deltaMode ? e.deltaY * 30 : e.deltaY) / 100)); const from = roam.go && roam.go.y === undefined ? roam.go.p : cam.position, d = seen.d, s = k > 0 ? Math.min(d - .06, d * .22 * k) : Math.max(.08, d * .22) * k; roam.go = { p: from.clone().addScaledVector(n, s) }; seen.d = Math.max(.06, d - s); }, { passive: false });
  addEventListener('keydown', e => { if (!roam || roam.wide || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Key[WASDQE]|Arrow|Shift)/.test(e.code)) { roam.keys.add(e.code); if (/^Arrow/.test(e.code)) e.preventDefault(); } });
  addEventListener('keyup', e => roam?.keys.delete(e.code)); addEventListener('blur', () => roam?.keys.clear());
  document.querySelectorAll('#fly button').forEach(b => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); roam?.keys.add(b.dataset.f); b.classList.add('on'); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { roam?.keys.delete(b.dataset.f); b.classList.remove('on'); }; b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); roam?.keys.add(b.dataset.f); } }; b.onkeyup = () => roam?.keys.delete(b.dataset.f); });
}
// arrow keys turn the house in Orbit
addEventListener('keydown', e => { if (roam || !/^Arrow(Left|Right|Up|Down)$/.test(e.code) || e.target.tagName === 'BUTTON') return; e.preventDefault(); const o = cam.position.clone().sub(orbit.target), q = new THREE.Spherical().setFromVector3(o); q.theta += e.code === 'ArrowLeft' ? -.12 : e.code === 'ArrowRight' ? .12 : 0; q.phi = Math.max(.15, Math.min(orbit.maxPolarAngle, q.phi + (e.code === 'ArrowUp' ? -.08 : e.code === 'ArrowDown' ? .08 : 0))); cam.position.copy(orbit.target).add(new V3().setFromSpherical(q)); wake(); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').hidden = false; $('load').classList.remove('off'); fail('The 3D view stopped. Reload the page to start it again.'); });
start().catch(e => { console.error(e); fail('The 3D view could not load. Reload the page to try again.'); });
