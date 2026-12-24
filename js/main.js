import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js';
import { buildModel, COMPS, NC, C, STATOR_R, N_STATORS, GEAR } from './model.js';
import { buildTraceData, TEX_W } from './bvh.js';
import * as S from './shaders.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const canvas = $('view');

function fail(msg) { $('loading').innerHTML = `<p class="err">${msg}</p>`; throw new Error(msg); }

// ---------- renderer ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
} catch (e) { fail('This viewer needs WebGL 2, which this browser did not provide.'); }
const gl = renderer.getContext();
if (!renderer.capabilities.isWebGL2 || !gl.getExtension('EXT_color_buffer_float')) fail('This viewer needs WebGL 2 with floating-point render targets, which this device does not support.');
renderer.setPixelRatio(1);
renderer.autoClear = false;

// Phones and tablets get a lighter default: no ray tracing, a smaller pixel budget and a tighter detail range.
// Everything can still be switched on from Settings.
const MOBILE = matchMedia('(pointer: coarse)').matches;
const state = {
  playing: true, dir: 1, speed: 1, autoSlow: true, cut: 'envelope',
  rt: !MOBILE, rtshadow: false, taa: true, mblur: true, bloom: true, dof: true, ao: true, shadows: true, grain: true,
  exposure: 1.0, quality: 'auto', dyn: 1,
  visible: new Array(NC).fill(true),
};
const ENVELOPE = [C.OM, C.OANT, C.PG, C.LPP, C.IM, C.CYTO];
const LIPID = [C.OM, C.IM];
const OMEGA = 1.6; // rad/s at full display speed

// ---------- textures: detail maps and HDR environment ----------
function makeDetailMap(size = 256) {
  let seed = 1337; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const fbm = (octs) => {
    const h = new Float32Array(size * size);
    let amp = 1, tot = 0;
    for (const cells of octs) {
      const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * cells, fy = y / size * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
        let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
        h[y * size + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
      tot += amp; amp *= 0.55;
    }
    for (let i = 0; i < h.length; i++) h[i] /= tot;
    return h;
  };
  const h = fbm([4, 8, 16, 32, 64]), r = fbm([3, 6, 12, 24]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, xm = y * size + (x + size - 1) % size, xp = y * size + (x + 1) % size;
    const ym = ((y + size - 1) % size) * size + x, yp = ((y + 1) % size) * size + x;
    const dx = (h[xm] - h[xp]) * 7, dy = (h[ym] - h[yp]) * 7, l = Math.hypot(dx, dy, 1);
    data[i * 4] = (dx / l * 0.5 + 0.5) * 255; data[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255;
    data[i * 4 + 2] = clamp((r[i] - 0.5) * 2.2 + 0.5, 0, 1) * 255; data[i * 4 + 3] = clamp((h[i] - 0.5) * 2.4 + 0.5, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const LIGHT_DIR = new THREE.Vector3(-0.5, 0.74, 0.45).normalize();
function makeEnvironment() {
  // Studio-style HDR panorama, generated here because the page cannot load remote image files.
  const W = 1024, H = 512, data = new Uint16Array(W * H * 4), th = THREE.DataUtils.toHalfFloat;
  const lobes = [
    { d: LIGHT_DIR.toArray(), k: 26, c: [7.5, 6.9, 6.0] },                               // key softbox
    { d: new THREE.Vector3(0.75, 0.35, -0.55).normalize().toArray(), k: 14, c: [2.6, 2.3, 2.0] },  // warm rim
    { d: new THREE.Vector3(0.6, -0.1, 0.8).normalize().toArray(), k: 5, c: [0.42, 0.50, 0.62] },   // cool fill
    { d: [0, 1, 0], k: 3.5, c: [0.75, 0.66, 0.52] },                                     // overhead bounce
  ];
  for (let j = 0; j < H; j++) {
    const lat = ((j + 0.5) / H - 0.5) * Math.PI, cy = Math.cos(lat), sy = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI, x = cy * Math.cos(lon), y = sy, z = cy * Math.sin(lon);
      const up = clamp(y * 0.5 + 0.5, 0, 1), hz = Math.exp(-y * y * 9);
      let r = 0.20 + 0.50 * up + 0.16 * hz, g = 0.135 + 0.375 * up + 0.105 * hz, b = 0.085 + 0.245 * up + 0.06 * hz;
      for (const l of lobes) {
        const w = Math.exp(l.k * (x * l.d[0] + y * l.d[1] + z * l.d[2] - 1));
        r += l.c[0] * w; g += l.c[1] * w; b += l.c[2] * w;
      }
      const o = (j * W + i) * 4;
      data[o] = th(r); data[o + 1] = th(g); data[o + 2] = th(b); data[o + 3] = th(1);
    }
  }
  const eq = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromEquirectangular(eq);
  eq.dispose(); pm.dispose();
  return rt.texture;
}

// ---------- geometry layers ----------
const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
function makeLayer(posRad, colComp, spin, dynamic) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new THREE.InstancedBufferAttribute(posRad, 4), b = new THREE.InstancedBufferAttribute(colComp, 4, true), c = new THREE.InstancedBufferAttribute(spin, 3);
  if (dynamic) for (const x of [a, b, c]) x.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aPosRad', a); g.setAttribute('aColComp', b); g.setAttribute('aSpin', c);
  const mesh = new THREE.Mesh(g, null); mesh.frustumCulled = false;
  return { g, mesh, attrs: [a, b, c] };
}
function dynBuffers(cap) { return { cap, n: 0, posRad: new Float32Array(cap * 4), colComp: new Uint8Array(cap * 4), spin: new Float32Array(cap * 3) }; }

// ---------- uniforms ----------
const U = {
  uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() },
  uVPCur: { value: new THREE.Matrix4() }, uVPPrev: { value: new THREE.Matrix4() },
  uAngle: { value: 0 }, uAnglePrev: { value: 0 }, uAngleGen: { value: 0 }, uCutZ: { value: 0 },
  uFocus: { value: new THREE.Vector3() }, uComp: { value: new Float32Array(NC * 4) },
  uViewRot: { value: new THREE.Matrix3() }, uNear: { value: 0.1 }, uDetailMap: { value: null },
};
const UL = { uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() } }; // light
const LAYER_PARAMS = [
  { detail: [0.55, 0.7], rough: 0.04, hide: true },
  { detail: [0.5, 1.3], rough: 0.0, hide: false },
  { detail: [0.22, 2.2], rough: -0.1, hide: false },
];
function sphereMaterials(p, layer) {
  const defs = { NC }; if (p.hide) defs.LODHIDE = '';
  const uDetail = { value: new THREE.Vector4(p.detail[0], p.detail[1], 256, 0.001) };
  const uRoughAdd = { value: p.rough }, uLayer = { value: layer };
  const mk = (frag, extra, shadow) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: S.SPHERE_VERT, fragmentShader: frag,
    defines: shadow ? { ...defs, SHADOW: '' } : defs, uniforms: { ...U, ...extra, uDetail, uRoughAdd, uLayer }, side: THREE.DoubleSide,
  });
  return { g: mk(S.SPHERE_FRAG, {}, false), s: mk(S.SHADOW_FRAG, UL, true), uDetail };
}

// ---------- fullscreen passes ----------
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsMesh = new THREE.Mesh(fsGeo, null); fsMesh.frustumCulled = false;
const fsScene = new THREE.Scene(); fsScene.add(fsMesh);
const dummyCam = new THREE.Camera();
function fsMat(frag, uniforms, defines) {
  return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.FS_VERT, fragmentShader: frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false });
}
function pass(mat, target) { fsMesh.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, dummyCam); }

// ---------- start ----------
const model = buildModel();
const envTex = makeEnvironment();
U.uDetailMap.value = makeDetailMap();

const layers = [
  makeLayer(model.coarse.posRad, model.coarse.colComp, model.coarse.spin, false),
  null, null,
];
const resBuf = dynBuffers(MOBILE ? 320000 : 900000), atomBuf = dynBuffers(MOBILE ? 200000 : 420000);
layers[1] = makeLayer(resBuf.posRad, resBuf.colComp, resBuf.spin, true);
layers[2] = makeLayer(atomBuf.posRad, atomBuf.colComp, atomBuf.spin, true);
layers[0].g.instanceCount = model.coarse.n; layers[1].g.instanceCount = 0; layers[2].g.instanceCount = 0;
const mats = LAYER_PARAMS.map((p, i) => sphereMaterials(p, i));
const scene = new THREE.Scene();
for (const l of layers) scene.add(l.mesh);

const SH = 2048;
const shadowRT = new THREE.WebGLRenderTarget(SH, SH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false });
shadowRT.depthTexture = new THREE.DepthTexture(SH, SH, THREE.FloatType);
shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = THREE.NearestFilter;

const envH = envTex.image.height, envMaxMip = Math.log2(envH) - 2;
const RT_DIV = 4;   // traced terms are computed at a quarter of the render resolution, then upsampled
const envDefs = { RT_DIV, ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(Math.pow(2, envMaxMip), 112)), CUBEUV_TEXEL_HEIGHT: 1 / envH, CUBEUV_MAX_MIP: envMaxMip.toFixed(1) };
const lightMat = fsMat(S.LIGHT_FRAG, {
  tG0: { value: null }, tG1: { value: null }, tG2: { value: null }, tShadow: { value: shadowRT.depthTexture }, envMap: { value: envTex },
  uProj: U.uProj, uViewInv: { value: new THREE.Matrix4() }, uLightVP: { value: new THREE.Matrix4() },
  uLightV: { value: new THREE.Vector3() }, uLightW: { value: LIGHT_DIR.clone() }, uSun: { value: new THREE.Vector3(4.3, 3.95, 3.45) },
  uShadow: { value: new THREE.Vector4() }, uAo: { value: new THREE.Vector4() }, uFog: { value: new THREE.Vector4() },
  uFrame: { value: 0 }, uEnvInt: { value: 0.72 }, uRt: { value: 0 }, tRtA: { value: null }, tRtB: { value: null },
}, envDefs);

// ray tracing: bead BVHs packed into float textures
// Built the first time ray tracing is switched on, so devices that leave it off never pay for it.
let trace = null, rtMat = null;
function ensureRt() {
  if (rtMat) return;
  trace = buildTraceData(model.coarse, model.stators, [C.OANT]);
  const dataTex = (data, rows, type) => {
    const t = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, type);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  };
  rtMat = fsMat(S.RT_FRAG, {
    tNodes: { value: dataTex(trace.nodeTex, trace.nodeRows, THREE.FloatType) }, tSph: { value: dataTex(trace.sph, trace.sphRows, THREE.FloatType) },
    tSphCol: { value: dataTex(trace.col, trace.sphRows, THREE.UnsignedByteType) },
    tG0: { value: null }, tG1: { value: null }, tG2: { value: null }, envMap: { value: envTex },
    uProj: U.uProj, uViewInv: lightMat.uniforms.uViewInv, uLightW: lightMat.uniforms.uLightW, uSun: lightMat.uniforms.uSun,
    uRoots: { value: new THREE.Vector3(...trace.roots) }, uParams: { value: new THREE.Vector4() }, uComp: U.uComp,
    uStators: { value: new Float32Array(model.stators.flat()) }, uGear: { value: -GEAR }, uMode: { value: 0 },
  }, { ...envDefs, NC, NSTAT: N_STATORS, MAXIT: 160, RANGE: '26.0' });
}
const rtAccMat = fsMat(S.RT_ACC_FRAG, { tCurA: { value: null }, tCurB: { value: null }, tHistA: { value: null }, tHistB: { value: null }, tG2: { value: null }, uAcc: { value: new THREE.Vector3() } }, { RT_DIV });
const rtBlurMat = fsMat(S.RT_BLUR_FRAG, { tA: { value: null }, tB: { value: null } });
const texel = () => ({ value: new THREE.Vector2() });
const taaMat = fsMat(S.TAA_FRAG, { tCur: { value: null }, tHist: { value: null }, tG2: { value: null }, uTexel: texel(), uBlend: { value: 0.1 } });
const dofMat = fsMat(S.DOF_FRAG, { tColor: { value: null }, tG2: { value: null }, uTexel: texel(), uDof: { value: new THREE.Vector3() } });
const mbMat = fsMat(S.MB_FRAG, { tColor: { value: null }, tG2: { value: null }, uTexel: texel(), uMb: { value: new THREE.Vector2() } });
const downMat = fsMat(S.DOWN_FRAG, { tColor: { value: null }, uTexel: texel(), uKaris: { value: 0 } });
const upMat = fsMat(S.UP_FRAG, { tColor: { value: null }, tHi: { value: null }, uTexel: texel(), uMix: { value: 0.62 } });
const finalMat = fsMat(S.FINAL_FRAG, { tColor: { value: null }, tBloom: { value: null }, uTexel: texel(), uGrade: { value: new THREE.Vector4() }, uLens: { value: new THREE.Vector3() } });
const pickMat = fsMat(S.PICK_FRAG, { tG2: { value: null }, uUv: { value: new THREE.Vector2() } });
const pickRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
const pickBuf = new Float32Array(4);

// ---------- render targets ----------
let iw = 0, ih = 0, cw = 0, ch = 0, gb, rtLit, rtHist = [], rtA, rtB, bloomDown = [], bloomUp = [], histIdx = 0, historyValid = false;
const hdr = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false });
// Pixel budgets. "auto" and "native" aim for one render pixel per screen pixel; auto backs off if frames run long.
const QUALITY = { auto: MOBILE ? 1.8e6 : 9.0e6, native: 1.7e7, medium: 3.0e6, low: 1.2e6 };
let rtCur, rtAcc = [], rtIdx = 0, rtValid = false, hw = 0, hh = 0;
const rtTarget = (w, h) => new THREE.WebGLMultipleRenderTargets(w, h, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false });
function resize(force) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
  if (w !== cw || h !== ch) { cw = w; ch = h; renderer.setSize(w, h, false); }
  const budget = QUALITY[state.quality];
  let sc = Math.min(1, Math.sqrt(budget / (w * h)));
  if (state.quality === 'auto') sc *= state.dyn;
  const nw = Math.max(2, Math.round(w * sc)), nh = Math.max(2, Math.round(h * sc));
  if (!force && nw === iw && nh === ih) return;
  iw = nw; ih = nh;
  for (const t of [gb, rtLit, rtA, rtB, rtCur, ...rtAcc, ...rtHist, ...bloomDown, ...bloomUp]) if (t) t.dispose();
  hw = Math.ceil(iw / RT_DIV); hh = Math.ceil(ih / RT_DIV);
  rtCur = rtTarget(hw, hh); rtAcc = [rtTarget(hw, hh), rtTarget(hw, hh)]; rtValid = false;
  gb = new THREE.WebGLMultipleRenderTargets(iw, ih, 3, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false });
  gb.texture[0].type = THREE.UnsignedByteType; gb.texture[1].type = THREE.HalfFloatType; gb.texture[2].type = THREE.FloatType;
  rtLit = hdr(iw, ih); rtHist = [hdr(iw, ih), hdr(iw, ih)]; rtA = hdr(iw, ih); rtB = hdr(iw, ih);
  bloomDown = []; bloomUp = [];
  let bw = iw, bh = ih;
  for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bloomDown.push(hdr(bw, bh)); if (i < 5) bloomUp.push(hdr(bw, bh)); }
  historyValid = false;
}

// ---------- camera ----------
const FOV = 32, TAN = Math.tan(FOV * Math.PI / 360);
const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000);
const lightCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
const HOME = { T: [0, 3, 0], d: 132, yaw: 0.3, pitch: 0.05 };
const view = { T: new THREE.Vector3(...HOME.T), d: 420, yaw: HOME.yaw - 0.9, pitch: 0.25 };
const goal = { T: new THREE.Vector3(...HOME.T), d: HOME.d, yaw: HOME.yaw, pitch: HOME.pitch };
const D_MIN = 1.2, D_MAX = 520;
const projNJ = new THREE.Matrix4(), vpCur = new THREE.Matrix4(), vpPrev = new THREE.Matrix4(), tmpM = new THREE.Matrix4();
const camDir = new THREE.Vector3(), v3 = new THREE.Vector3();
// On a portrait screen the view is narrow, so preset views stand further back to keep the subject in frame.
const portraitFit = () => { const a = canvas.clientWidth / Math.max(1, canvas.clientHeight); return a < 1 ? Math.min(1.8, 0.95 / a) : 1; };
function flyTo(p) { goal.T.set(...p.T); goal.d = clamp(p.d * portraitFit(), D_MIN, D_MAX); goal.yaw = p.yaw; goal.pitch = p.pitch; }
const PRESETS = [
  { name: 'Basal body', ...HOME },
  { name: 'Whole model', T: [0, 88, 0], d: 480, yaw: 0.45, pitch: 0.1 },
  { name: 'C ring from below', T: [0, -14, 0], d: 95, yaw: 0.2, pitch: -1.05 },
  { name: 'Stator unit', T: [0, -1.5, STATOR_R + 3.5], d: 30, yaw: 0.25, pitch: 0.1 },
  { name: 'Filament surface', T: [0, 120, 11.6], d: 26, yaw: 0.2, pitch: 0.05 },
  { name: 'Atoms', T: [0, -8.4, STATOR_R + 1.2], d: 4.5, yaw: 0.1, pitch: 0.12 },
];

// ---------- input ----------
const pointers = new Map(); let dragMoved = 0, pinch = null, snapUntil = 0, lastSnap = 0, hoverXY = null, hoverDirty = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey });
  dragMoved = 0; pinch = null; hideTip();
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) { hoverXY = [e.clientX, e.clientY]; hoverDirty = true; return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    if (pinch) { goal.d = clamp(goal.d * pinch.dist / dist, D_MIN, D_MAX); panBy(cx - pinch.cx, cy - pinch.cy); snapUntil = performance.now() + 500; }
    pinch = { dist, cx, cy };
    return;
  }
  if (p.button === 2 || p.button === 1 || p.shift) panBy(dx, dy);
  else { goal.yaw -= dx * 0.006; goal.pitch = clamp(goal.pitch + dy * 0.006, -1.5, 1.5); }
});
const endPointer = (e) => {
  const p = pointers.get(e.pointerId); pointers.delete(e.pointerId); pinch = null;
  if (p && dragMoved < 5 && e.type === 'pointerup' && p.button === 0) clickAt(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { hoverXY = null; hideTip(); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
  goal.d = clamp(goal.d * Math.exp(clamp(dy, -240, 240) * 0.0016), D_MIN, D_MAX);
  snapUntil = performance.now() + 700; hideTip();
}, { passive: false });
canvas.addEventListener('dblclick', (e) => {
  const hit = pickAt(e.clientX, e.clientY);
  if (hit) { goal.T.copy(hit.world); goal.d = clamp(view.d * 0.45, D_MIN, D_MAX); }
});
function panBy(dx, dy) {
  const s = 2 * view.d * TAN / canvas.clientHeight;
  const right = v3.setFromMatrixColumn(cam.matrixWorld, 0).clone(), up = v3.setFromMatrixColumn(cam.matrixWorld, 1).clone();
  goal.T.addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
  view.T.addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
}
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
  if (e.key === 'r' || e.key === 'R') flyTo(PRESETS[0]);
  if (e.key === '+' || e.key === '=') goal.d = clamp(goal.d * 0.8, D_MIN, D_MAX);
  if (e.key === '-') goal.d = clamp(goal.d * 1.25, D_MIN, D_MAX);
});

// ---------- picking ----------
function pickUv(u, v) {
  if (!gb) return null;
  pickMat.uniforms.tG2.value = gb.texture[2]; pickMat.uniforms.uUv.value.set(u, v);
  pass(pickMat, pickRT);
  renderer.readRenderTargetPixels(pickRT, 0, 0, 1, 1, pickBuf);
  renderer.setRenderTarget(null);
  if (!(pickBuf[1] > 0.5)) return null;
  return { depth: pickBuf[0], comp: Math.floor(pickBuf[1] + 0.01) - 1 };
}
function pickAt(cx, cy) {
  const r = canvas.getBoundingClientRect(), u = (cx - r.left) / r.width, v = 1 - (cy - r.top) / r.height;
  const hit = pickUv(u, v); if (!hit) return null;
  const e = projNJ.elements;
  hit.world = new THREE.Vector3((u * 2 - 1) * hit.depth / e[0], (v * 2 - 1) * hit.depth / e[5], -hit.depth).applyMatrix4(cam.matrixWorld);
  return hit;
}

// ---------- interface ----------
const tip = $('tip');
function hideTip() { tip.hidden = true; }
function clickAt(x, y) { const hit = pickAt(x, y); select(hit ? hit.comp : -1); }
let selected = -1;
function select(c) {
  selected = c;
  document.querySelectorAll('.comp').forEach((el) => el.classList.toggle('sel', +el.dataset.c === c));
  const card = $('info');
  if (c < 0) { card.hidden = true; return; }
  card.hidden = false;
  $('info-name').textContent = COMPS[c].name; $('info-protein').textContent = COMPS[c].protein; $('info-desc').textContent = COMPS[c].desc;
  $('info-chip').style.background = cssCol(COMPS[c].color);
}
const cssCol = (c) => `rgb(${c.map((x) => Math.round(Math.pow(x, 1 / 1.1) * 255)).join(',')})`;
function buildComponentList() {
  const host = $('comp-list'); const groups = ['Rotor', 'Stator', 'Bushing', 'Envelope'];
  for (const g of groups) {
    const h = document.createElement('h3'); h.textContent = g; host.appendChild(h);
    COMPS.forEach((c, i) => {
      if (c.group !== g) return;
      const row = document.createElement('div'); row.className = 'comp'; row.dataset.c = i;
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.id = 'vis-' + i; cb.style.setProperty('--chip', cssCol(c.color));
      cb.setAttribute('aria-label', 'Show ' + c.name);
      cb.addEventListener('change', () => { state.visible[i] = cb.checked; lodDirty = true; });
      const b = document.createElement('button'); b.type = 'button'; b.textContent = c.name;
      b.addEventListener('click', () => select(selected === i ? -1 : i));
      row.append(cb, b); host.appendChild(row);
    });
  }
}
function setPlaying(p) { state.playing = p; $('play').textContent = p ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', String(p)); }
function bindUi() {
  buildComponentList();
  $('play').addEventListener('click', () => setPlaying(!state.playing));
  const narrow = matchMedia('(max-width: 720px)');
  const dirLabel = () => {
    $('dir').textContent = narrow.matches ? (state.dir > 0 ? 'CCW' : 'CW') : (state.dir > 0 ? 'Counter-clockwise' : 'Clockwise');
    $('dir').setAttribute('aria-label', state.dir > 0 ? 'Rotating counter-clockwise. Reverse.' : 'Rotating clockwise. Reverse.');
  };
  dirLabel(); narrow.addEventListener('change', dirLabel);
  $('dir').addEventListener('click', () => { state.dir = -state.dir; dirLabel(); });
  if (MOBILE) $('help').textContent = 'Drag to orbit, pinch to zoom, two fingers to pan, double-tap to focus.';
  $('fx-rt').checked = state.rt;
  // phone sheets: one open at a time, closed again by touching the 3D view
  const sheet = (name) => {
    const open = name && !document.body.classList.contains('sheet-' + name) ? name : null;
    document.body.classList.toggle('sheet-parts', open === 'parts');
    document.body.classList.toggle('sheet-settings', open === 'settings');
    $('m-parts').setAttribute('aria-expanded', String(open === 'parts'));
    $('m-settings').setAttribute('aria-expanded', String(open === 'settings'));
    if (open === 'settings') $('right').querySelector('details').open = true;
  };
  $('m-parts').addEventListener('click', () => sheet('parts'));
  $('m-settings').addEventListener('click', () => sheet('settings'));
  canvas.addEventListener('pointerdown', () => sheet(null));
  $('more').addEventListener('click', () => {
    const on = document.body.classList.toggle('more');
    $('more').setAttribute('aria-expanded', String(on)); $('more').textContent = on ? 'Less' : 'More';
  });
  $('speed').addEventListener('input', (e) => { state.speed = +e.target.value; });
  $('autoslow').addEventListener('change', (e) => { state.autoSlow = e.target.checked; });
  $('cut').addEventListener('change', (e) => { state.cut = e.target.value; lodDirty = true; });
  $('quality').addEventListener('change', (e) => { state.quality = e.target.value; state.dyn = 1; resize(true); });
  $('exposure').addEventListener('input', (e) => { state.exposure = +e.target.value; });
  for (const k of ['rt', 'rtshadow', 'taa', 'mblur', 'bloom', 'dof', 'ao', 'shadows', 'grain']) $('fx-' + k).addEventListener('change', (e) => { state[k] = e.target.checked; historyValid = historyValid && k !== 'taa'; });
  const pv = $('presets');
  PRESETS.forEach((p) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name; b.addEventListener('click', () => flyTo(p)); pv.appendChild(b); });
  $('info-close').addEventListener('click', () => select(-1));
  $('zoom-in').addEventListener('click', () => { goal.d = clamp(goal.d * 0.6, D_MIN, D_MAX); snapUntil = performance.now() + 700; });
  $('zoom-out').addEventListener('click', () => { goal.d = clamp(goal.d * 1.6, D_MIN, D_MAX); });
}
function niceLength(nm) {
  const e = Math.pow(10, Math.floor(Math.log10(nm))), m = nm / e;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * e;
}
function fmtLen(nm) {
  if (nm < 1) return `${+(nm * 10).toPrecision(2)} Å`;
  if (nm >= 1000) return `${+(nm / 1000).toPrecision(2)} µm`;
  return `${+nm.toPrecision(2)} nm`;
}

// ---------- level of detail ----------
const rB = new Float32Array(NC), cutFlags = new Uint8Array(NC);
let lodDirty = true; const lodGen = { F: new THREE.Vector3(1e9, 0, 0), d: 0, angle: 0, rb: 0, rc: 0 };
function lodRadii(d) {
  // Radii are quantised to a few steps so that zooming regenerates the detail set only now and then.
  const q = (x, steps) => steps.find((s) => x <= s) ?? steps[steps.length - 1];
  if (MOBILE) return [d < 150 ? q(d * 0.8, [14, 22, 34]) : 0, d < 28 ? q(d * 0.8, [5, 7, 9.5]) : 0];
  return [d < 320 ? q(d * 1.6, [24, 36, 54, 90]) : 0, d < 34 ? q(d * 0.9, [5, 7, 9.5, 13]) : 0];
}
function updateComp() {
  const uc = U.uComp.value;
  for (let c = 0; c < NC; c++) {
    const cut = state.cut === 'full' || (state.cut === 'envelope' && ENVELOPE.includes(c));
    cutFlags[c] = cut ? 1 : 0;
    uc[c * 4] = state.visible[c] ? (cut ? 2 : 1) : 0;
    uc[c * 4 + 1] = COMPS[c].rough;
  }
}
function upload(layer, buf) {
  const sizes = [4, 4, 3];
  layer.attrs.forEach((a, i) => { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, buf.n) * sizes[i]); a.needsUpdate = true; });
  layer.g.instanceCount = buf.n; layer.mesh.visible = buf.n > 0;
}
function maybeRegen(angle) {
  const [rb, rc] = lodRadii(view.d);
  const rmin = rc > 0 ? rc : rb;
  let need = lodDirty || rb !== lodGen.rb || rc !== lodGen.rc;
  if (!need && rb > 0) {
    // Parts drift out of the detail set as the motor turns: rotor parts by angle x distance of the focus
    // from the axis, MotA by at most the width of a pentamer.
    const da = Math.abs(angle - lodGen.angle);
    const drift = Math.max(Math.min(da, 2) * Math.hypot(view.T.x, view.T.z), Math.min(da * GEAR * 3.3, 6.6));
    need = lodGen.F.distanceTo(view.T) > 0.12 * rmin || drift > 0.18 * rmin;
  }
  if (!need) return;
  lodDirty = false; updateComp();
  const uc = U.uComp.value;
  for (let c = 0; c < NC; c++) {
    rB[c] = state.visible[c] ? (LIPID.includes(c) ? Math.min(rb, MOBILE ? 12 : 28) : rb) : 0;
    uc[c * 4 + 2] = rB[c];
  }
  if (rb > 0) model.emit([view.T.x, view.T.y, view.T.z], angle, rB, rc, cutFlags, 0, resBuf, atomBuf);
  else { resBuf.n = 0; atomBuf.n = 0; }
  upload(layers[1], resBuf); upload(layers[2], atomBuf);
  lodGen.F.copy(view.T); lodGen.d = view.d; lodGen.angle = angle; lodGen.rb = rb; lodGen.rc = rc;
  U.uFocus.value.copy(view.T); U.uAngleGen.value = angle;
}

// ---------- frame ----------
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
let angle = 0, anglePrev = 0, frameNo = 0, last = performance.now(), fpsEma = 60, msAcc = 0, msN = 0, lastAdapt = 0, lastHud = 0, lastHover = 0;
const lightRight = new THREE.Vector3(), lightUp = new THREE.Vector3();
{ lightRight.crossVectors(new THREE.Vector3(0, 1, 0), LIGHT_DIR).normalize(); lightUp.crossVectors(LIGHT_DIR, lightRight).normalize(); }

function drawSpheres(shadow) {
  layers.forEach((l, i) => { l.mesh.material = shadow ? mats[i].s : mats[i].g; });
  renderer.render(scene, dummyCam);
}

function tick(now) { requestAnimationFrame(tick); frame(now); }
// Per-pass timing, used only by viewer.profile(): waits for the GPU after each stage.
let prof = null, profT = 0;
function mark(name, target) {
  if (!prof) return;
  sync(target); const t = performance.now(); prof[name] = (prof[name] || 0) + t - profT; profT = t;
}
// gl.finish() returns early in this browser. Reading one pixel back from the target a pass just drew
// is what actually waits for that pass.
const syncBuf = { [THREE.UnsignedByteType]: new Uint8Array(4), [THREE.HalfFloatType]: new Uint16Array(4), [THREE.FloatType]: new Float32Array(4) };
function sync(target) {
  if (!target) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncBuf[THREE.UnsignedByteType]); return; }
  if (Array.isArray(target.texture)) return;   // multi-target passes cannot be read back here; their time is counted in the next stage
  renderer.readRenderTargetPixels(target, 0, 0, 1, 1, syncBuf[target.texture.type]);
}
function frame(now) {
  const dtRaw = (now - last) / 1000; last = now;
  const dt = Math.min(0.1, dtRaw);
  resize(false);

  // camera easing
  const k = 1 - Math.exp(-dt * 9);
  view.T.lerp(goal.T, k);
  view.d *= Math.pow(goal.d / view.d, k);
  view.yaw += (goal.yaw - view.yaw) * k; view.pitch += (goal.pitch - view.pitch) * k;
  const cp = Math.cos(view.pitch);
  cam.position.set(view.T.x + view.d * Math.sin(view.yaw) * cp, view.T.y + view.d * Math.sin(view.pitch), view.T.z + view.d * Math.cos(view.yaw) * cp);
  cam.up.set(0, 1, 0); cam.lookAt(view.T);
  cam.aspect = iw / ih; cam.near = Math.max(0.02, view.d * 0.03); cam.far = view.d * 6 + 600;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);

  // motor
  const ts = state.autoSlow ? clamp(Math.pow(view.d / 150, 1.5), 0.003, 1) : 1;
  anglePrev = angle;
  if (state.playing) angle += state.dir * state.speed * OMEGA * ts * dt;
  if (prof) profT = performance.now();
  maybeRegen(angle);
  mark('detail set');

  // matrices
  projNJ.copy(cam.projectionMatrix);
  vpCur.multiplyMatrices(projNJ, cam.matrixWorldInverse);
  if (!historyValid) vpPrev.copy(vpCur);
  U.uProj.value.copy(projNJ);
  if (state.taa) {
    const j = (frameNo % 16) + 1;
    U.uProj.value.elements[8] += (halton(j, 2) - 0.5) * 2 / iw;
    U.uProj.value.elements[9] += (halton(j, 3) - 0.5) * 2 / ih;
  }
  U.uView.value.copy(cam.matrixWorldInverse);
  U.uVPCur.value.copy(vpCur); U.uVPPrev.value.copy(vpPrev);
  U.uAngle.value = angle; U.uAnglePrev.value = historyValid ? anglePrev : angle;
  U.uViewRot.value.setFromMatrix4(cam.matrixWorld); U.uNear.value = cam.near;
  const radPerPx = 2 * TAN / ih;
  for (const m of mats) m.uDetail.value.w = radPerPx;

  // key light: an orthographic shadow frustum that follows the focus
  const Sbox = Math.pow(2, Math.ceil(Math.log2(Math.max(8, view.d * 0.85)) * 4) / 4);
  const tex = 2 * Sbox / SH;
  const sx = Math.round(view.T.dot(lightRight) / tex) * tex, sy = Math.round(view.T.dot(lightUp) / tex) * tex, sz = view.T.dot(LIGHT_DIR);
  const lc = v3.set(0, 0, 0).addScaledVector(lightRight, sx).addScaledVector(lightUp, sy).addScaledVector(LIGHT_DIR, sz);
  lightCam.left = -Sbox; lightCam.right = Sbox; lightCam.top = Sbox; lightCam.bottom = -Sbox; lightCam.near = 1; lightCam.far = 900;
  lightCam.position.copy(lc).addScaledVector(LIGHT_DIR, 450); lightCam.up.set(0, 1, 0); lightCam.lookAt(lc);
  lightCam.updateProjectionMatrix(); lightCam.updateMatrixWorld(true);
  UL.uView.value.copy(lightCam.matrixWorldInverse); UL.uProj.value.copy(lightCam.projectionMatrix);

  renderer.setClearColor(0x000000, 0);
  const tracedShadows = state.rt && state.rtshadow && state.shadows;
  if (state.shadows && !tracedShadows) {
    renderer.setRenderTarget(shadowRT); renderer.clear(true, true, false);
    drawSpheres(true);
    mark('shadow map', shadowRT);
  }
  renderer.setRenderTarget(gb); renderer.clear(true, true, false);
  drawSpheres(false);
  mark('g-buffer', gb);

  // lighting
  const lu = lightMat.uniforms;
  lu.tG0.value = gb.texture[0]; lu.tG1.value = gb.texture[1]; lu.tG2.value = gb.texture[2];
  lu.uViewInv.value.copy(cam.matrixWorld);

  // ray-traced shadows, diffuse bounce and reflections at reduced resolution, accumulated over time
  if (state.rt) {
    ensureRt();
    const ru = rtMat.uniforms;
    ru.tG0.value = gb.texture[0]; ru.tG1.value = gb.texture[1]; ru.tG2.value = gb.texture[2];
    // traced rays find real occlusion, so the environment can be a little brighter than the screen-space path uses
    ru.uParams.value.set(angle, frameNo, lu.uEnvInt.value * 1.2, U.uCutZ.value);
    pass(rtMat, rtCur);
    mark('ray trace', rtCur);
    const dst = rtAcc[rtIdx], src = rtAcc[1 - rtIdx], au = rtAccMat.uniforms;
    au.tCurA.value = rtCur.texture[0]; au.tCurB.value = rtCur.texture[1]; au.tHistA.value = src.texture[0]; au.tHistB.value = src.texture[1];
    const mode = tracedShadows ? 1 : 0;
    if (mode !== ru.uMode.value) rtValid = false;
    ru.uMode.value = mode;
    au.tG2.value = gb.texture[2]; au.uAcc.value.set(rtValid ? 1 : 0, frameNo, mode);
    pass(rtAccMat, dst);
    rtBlurMat.uniforms.tA.value = dst.texture[0]; rtBlurMat.uniforms.tB.value = dst.texture[1];
    pass(rtBlurMat, rtCur);   // the raw-sample target is free again, so it holds the denoised result
    lu.tRtA.value = rtCur.texture[0]; lu.tRtB.value = rtCur.texture[1];
    mark('ray denoise', rtCur);
    rtIdx = 1 - rtIdx; rtValid = true;
  } else rtValid = false;
  lu.uRt.value = state.rt ? (tracedShadows ? 2 : 1) : 0;
  lu.uLightVP.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse);
  lu.uLightV.value.copy(LIGHT_DIR).transformDirection(cam.matrixWorldInverse);
  lu.uShadow.value.set(1 / SH, tex, tex * 1.2 / 899, state.shadows ? 1 : 0);
  if (state.rt) lu.uAo.value.set(state.ao ? 1.1 : 0.0001, 0.012, 0.035, state.shadows ? 0.03 : 0);
  else lu.uAo.value.set(state.ao ? 2.0 : 0.0001, 0.025, 0.11, state.shadows ? 0.04 : 0);
  lu.uFog.value.set(view.d * 0.9, view.d * 5 + 120, 0.85, 0.62);
  lu.uFrame.value = state.taa ? frameNo : 0;
  pass(lightMat, rtLit);
  mark('lighting', rtLit);

  // temporal anti-aliasing
  let color = rtLit.texture;
  const tx = (m) => m.uniforms.uTexel.value.set(1 / iw, 1 / ih);
  if (state.taa) {
    const dst = rtHist[histIdx], src = rtHist[1 - histIdx];
    taaMat.uniforms.tCur.value = rtLit.texture; taaMat.uniforms.tHist.value = src.texture; taaMat.uniforms.tG2.value = gb.texture[2];
    taaMat.uniforms.uBlend.value = historyValid ? 0.09 : 1; tx(taaMat);
    pass(taaMat, dst); color = dst.texture; histIdx = 1 - histIdx;
    mark('taa', dst);
  }
  if (state.dof) {
    dofMat.uniforms.tColor.value = color; dofMat.uniforms.tG2.value = gb.texture[2]; tx(dofMat);
    dofMat.uniforms.uDof.value.set(view.d, 7.5 * ih / 1080, frameNo);
    pass(dofMat, rtA); color = rtA.texture;
    mark('depth of field', rtA);
  }
  if (state.mblur && historyValid) {
    mbMat.uniforms.tColor.value = color; mbMat.uniforms.tG2.value = gb.texture[2]; tx(mbMat);
    mbMat.uniforms.uMb.value.set(clamp(0.6 * (1 / 60) / Math.max(dtRaw, 1e-3), 0.2, 1.2), frameNo);
    pass(mbMat, rtB); color = rtB.texture;
    mark('motion blur', rtB);
  }
  let bloomTex = color;
  if (state.bloom) {
    let src = color, sw = iw, shh = ih;
    for (let i = 0; i < bloomDown.length; i++) {
      downMat.uniforms.tColor.value = src; downMat.uniforms.uTexel.value.set(1 / sw, 1 / shh); downMat.uniforms.uKaris.value = i === 0 ? 1 : 0;
      pass(downMat, bloomDown[i]); src = bloomDown[i].texture; sw = bloomDown[i].width; shh = bloomDown[i].height;
    }
    for (let i = bloomUp.length - 1; i >= 0; i--) {
      upMat.uniforms.tColor.value = src; upMat.uniforms.tHi.value = bloomDown[i].texture; upMat.uniforms.uTexel.value.set(1 / sw, 1 / shh);
      pass(upMat, bloomUp[i]); src = bloomUp[i].texture; sw = bloomUp[i].width; shh = bloomUp[i].height;
    }
    bloomTex = src;
    mark('bloom', bloomUp[0]);
  }
  finalMat.uniforms.tColor.value = color; finalMat.uniforms.tBloom.value = bloomTex; tx(finalMat);
  finalMat.uniforms.uGrade.value.set(state.exposure, state.bloom ? 0.07 : 0, state.taa ? 0.45 : 0, frameNo);
  finalMat.uniforms.uLens.value.set(0.004, 0.42, state.grain ? 0.028 : 0);
  renderer.setRenderTarget(null); renderer.setViewport(0, 0, cw, ch);
  pass(finalMat, null);
  mark('final');

  vpPrev.copy(vpCur); historyValid = true; frameNo++;

  // keep the pivot on the surface in front of the camera while zooming, so zoom never ends in empty space
  if (now < snapUntil && now - lastSnap > 110 && pointers.size < 2) {
    lastSnap = now;
    const hit = pickUv(0.5, 0.5);
    if (hit && Math.abs(hit.depth - view.d) > 0.03 * view.d) {
      const delta = hit.depth - view.d;
      camDir.subVectors(view.T, cam.position).normalize();
      const ratio = goal.d / view.d;
      goal.T.addScaledVector(camDir, delta); view.T.addScaledVector(camDir, delta);
      view.d = hit.depth; goal.d = clamp(hit.depth * ratio, D_MIN, D_MAX);
    }
  }
  if (hoverDirty && hoverXY && now - lastHover > 90 && pointers.size === 0) {
    lastHover = now; hoverDirty = false;
    const hit = pickAt(hoverXY[0], hoverXY[1]);
    if (hit) { tip.hidden = false; tip.textContent = COMPS[hit.comp].name; tip.style.transform = `translate(${hoverXY[0] + 14}px, ${hoverXY[1] + 14}px)`; }
    else hideTip();
  }

  // statistics and adaptive resolution
  fpsEma += (1 / Math.max(dtRaw, 1e-3) - fpsEma) * 0.05;
  if (dtRaw < 0.12) { msAcc += dtRaw * 1000; msN++; }   // ignore frames from a hidden or throttled tab
  if (state.quality === 'auto' && now - lastAdapt > 700 && msN > 12) {
    const ms = msAcc / msN; msAcc = 0; msN = 0; lastAdapt = now;
    if (ms > 19.5 && state.dyn > 0.35) { state.dyn = Math.max(0.35, state.dyn * clamp(Math.sqrt(16.7 / ms) * 0.96, 0.6, 0.97)); resize(false); }
    else if (ms < 17.6 && state.dyn < 1) { state.dyn = Math.min(1, state.dyn * 1.08); resize(false); }
  }
  if (now - lastHud > 250) {
    lastHud = now;
    const nmPerPx = 2 * view.d * TAN / canvas.clientHeight, len = niceLength(nmPerPx * 130);
    $('bar').style.width = `${len / nmPerPx}px`; $('bar-label').textContent = fmtLen(len);
    const [rb, rc] = lodRadii(view.d);
    $('lod').textContent = rc > 0 ? 'Atoms' : rb > 0 ? 'Residues' : 'Domain beads';
    $('lod-note').textContent = rc > 0 ? 'Carbon takes the protein colour. Nitrogen is blue, oxygen red, sulphur yellow, phosphorus orange.'
      : rb > 0 ? 'One sphere per amino acid, sugar or lipid fragment near the focus.' : 'One sphere per four residues. Zoom in for more detail.';
    for (const [id, on] of [['lod-0', !rb], ['lod-1', rb > 0 && !rc], ['lod-2', rc > 0]]) $(id).classList.toggle('on', on);
    $('stat-fps').textContent = fpsEma.toFixed(0);
    $('stat-res').textContent = `${iw} × ${ih}`;
    $('stat-n').textContent = (model.coarse.n + resBuf.n + atomBuf.n).toLocaleString('en-GB');
    $('stat-time').textContent = !state.playing ? 'paused' : `× ${(ts * state.speed).toPrecision(2)}`;
  }
}

bindUi();
flyTo(PRESETS[0]);   // applies the portrait adjustment to the opening view
updateComp();
$('total-atoms').textContent = (model.totals.atoms / 1e6).toFixed(1);
resize(true);
$('loading').remove();
requestAnimationFrame((t) => { last = t; tick(t); });

// Small handle for the console: inspect state, or time the pipeline with viewer.bench().
window.viewer = {
  state, view, goal, model, get rtMat() { return rtMat; }, get trace() { return trace; },
  profile(n = 20) {
    let t = performance.now();
    for (let i = 0; i < 3; i++) frame(t += 16.7);
    prof = {};
    for (let i = 0; i < n; i++) frame(t += 16.7);
    const out = {}; let sum = 0;
    for (const k in prof) { out[k] = +(prof[k] / n).toFixed(2); sum += prof[k] / n; }
    prof = null; out.total = +sum.toFixed(2); out.size = `${iw}x${ih}`;
    return out;
  },
  bench(n = 30) {
    const px = new Uint8Array(4); let t = performance.now();
    for (let i = 0; i < 3; i++) frame(t += 16.7);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) frame(t += 16.7);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { msPerFrame: +((performance.now() - t0) / n).toFixed(2), size: `${iw}x${ih}`, spheres: model.coarse.n + resBuf.n + atomBuf.n };
  },
};
