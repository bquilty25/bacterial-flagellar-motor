// Procedural structural model of the bacterial flagellar motor.
// Units: nanometres. Y is the motor axis (up = outside the cell). Inner membrane mid-plane at y = 0.
// Three levels of detail share one hierarchy: molecule instance -> coarse beads -> residues -> atoms.

export const C = {
  FIL: 0, JUNC: 1, HOOK: 2, LRING: 3, PRING: 4, ROD: 5, MS: 6, FLIG: 7, FLIM: 8, FLIN: 9,
  EXPORT: 10, MOTA: 11, MOTB: 12, OM: 13, OANT: 14, PG: 15, LPP: 16, IM: 17, CYTO: 18,
};
export const NC = 19;

export const COMPS = [
  { name: 'Filament', protein: 'FliC (flagellin)', color: [0.80, 0.77, 0.71], group: 'Rotor', rough: 0.58,
    desc: 'Hollow helical tube of 11 protofilaments, about 23 nm across. It acts as the propeller. A real filament runs for several micrometres; this model shows the first 110 nm.' },
  { name: 'Hook–filament junction', protein: 'FlgK, FlgL', color: [0.86, 0.78, 0.56], group: 'Rotor', rough: 0.55,
    desc: 'Two short adaptor zones that join the flexible hook to the rigid filament.' },
  { name: 'Hook', protein: 'FlgE', color: [0.74, 0.68, 0.58], group: 'Rotor', rough: 0.56,
    desc: 'Flexible universal joint, about 55 nm long, that passes torque from the rod to the filament.' },
  { name: 'L ring', protein: 'FlgH', color: [0.22, 0.80, 0.76], group: 'Bushing', rough: 0.45,
    desc: 'A 26-subunit ring set in the outer membrane. With the P ring it forms a bushing that the rod turns inside.' },
  { name: 'P ring', protein: 'FlgI', color: [0.14, 0.60, 0.50], group: 'Bushing', rough: 0.48,
    desc: 'A 26-subunit ring held in the peptidoglycan layer. It does not rotate.' },
  { name: 'Rod', protein: 'FlgB, FlgC, FlgF, FlgG, FliE', color: [0.56, 0.78, 0.20], group: 'Rotor', rough: 0.5,
    desc: 'The drive shaft. It crosses the periplasm and links the MS ring to the hook.' },
  { name: 'MS ring', protein: 'FliF', color: [0.42, 0.86, 0.42], group: 'Rotor', rough: 0.5,
    desc: 'A 34-subunit ring in the inner membrane. It is the base of the rotor and the first part to assemble.' },
  { name: 'C ring: FliG', protein: 'FliG', color: [1.0, 0.30, 0.64], group: 'Rotor', rough: 0.46,
    desc: 'Top of the cytoplasmic ring. Its torque helix is the surface the stator units push against.' },
  { name: 'C ring: FliM', protein: 'FliM', color: [0.13, 0.40, 0.90], group: 'Rotor', rough: 0.46,
    desc: 'Middle of the switch complex. Binding of CheY-P here flips the motor between counter-clockwise and clockwise rotation.' },
  { name: 'C ring: FliN', protein: 'FliN', color: [0.55, 0.95, 0.50], group: 'Rotor', rough: 0.46,
    desc: 'Base of the C ring. It also docks the export ATPase complex.' },
  { name: 'Export apparatus', protein: 'FliPQR, FlhA, FlhB, FliI, FliJ', color: [0.95, 0.74, 0.22], group: 'Rotor', rough: 0.44,
    desc: 'Type III secretion machine at the centre of the motor. It feeds unfolded subunits through the 2 nm channel so the flagellum grows at its tip.' },
  { name: 'Stator: MotA', protein: 'MotA', color: [0.42, 0.60, 0.28], group: 'Stator', rough: 0.52,
    desc: 'A pentamer that turns around the MotB dimer as protons cross the membrane. It works like a small cog driving the large C ring.' },
  { name: 'Stator: MotB', protein: 'MotB', color: [0.82, 0.20, 0.48], group: 'Stator', rough: 0.48,
    desc: 'A dimer that anchors each stator unit to the peptidoglycan layer and forms the proton path with MotA.' },
  { name: 'Outer membrane', protein: 'phospholipid, lipopolysaccharide', color: [0.56, 0.51, 0.39], group: 'Envelope', rough: 0.42,
    desc: 'Asymmetric bilayer: phospholipid inside, lipopolysaccharide outside.' },
  { name: 'O-antigen chains', protein: 'LPS polysaccharide', color: [0.88, 0.85, 0.80], group: 'Envelope', rough: 0.5,
    desc: 'Sugar chains that extend from lipopolysaccharide on the cell surface.' },
  { name: 'Peptidoglycan', protein: 'glycan strands, peptide cross-links', color: [0.55, 0.11, 0.24], group: 'Envelope', rough: 0.5,
    desc: 'The cell wall: a mesh of glycan strands joined by short peptides. The stators and the P ring attach to it.' },
  { name: 'Braun lipoprotein', protein: 'Lpp', color: [0.74, 0.20, 0.44], group: 'Envelope', rough: 0.48,
    desc: 'Trimeric coiled coils that tie the outer membrane to the peptidoglycan.' },
  { name: 'Inner membrane', protein: 'phospholipid bilayer', color: [0.54, 0.49, 0.37], group: 'Envelope', rough: 0.42,
    desc: 'The cytoplasmic membrane. The proton gradient across it powers the motor.' },
  { name: 'Cytoplasmic proteins', protein: 'assorted soluble proteins', color: [0.80, 0.60, 0.26], group: 'Envelope', rough: 0.52,
    desc: 'Stand-ins for the crowded cytoplasm around the motor.' },
];

export const N_STATORS = 11;
export const STATOR_R = 20.6;
export const GEAR = 34 / 5; // FliG subunits per MotA subunit

// ---------- small maths helpers ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function perp(d, rng) {
  let r = [rng() - 0.5, rng() - 0.5, rng() - 0.5];
  let p = sub(r, scl(d, dot(r, d)));
  if (vlen(p) < 1e-3) p = cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  return norm(p);
}
// rotate vector p about unit axis d by angle a
function rotAbout(p, d, a) {
  const c = Math.cos(a), s = Math.sin(a), k = dot(p, d) * (1 - c), x = cross(d, p);
  return [p[0] * c + x[0] * s + d[0] * k, p[1] * c + x[1] * s + d[1] * k, p[2] * c + x[2] * s + d[2] * k];
}

// 3x4 row-major rigid transforms
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0]; };
const trans = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const FLIP = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0];
function mmul(a, b) {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) {
    const a0 = a[r * 4], a1 = a[r * 4 + 1], a2 = a[r * 4 + 2];
    o[r * 4] = a0 * b[0] + a1 * b[4] + a2 * b[8];
    o[r * 4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9];
    o[r * 4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10];
    o[r * 4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a[r * 4 + 3];
  }
  return o;
}
function basis(x, y, z, p) { // columns x,y,z, translation p
  return [x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2]];
}
function randomRot(rng) {
  const z = norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
  const x = perp(z, rng), y = cross(z, x);
  return basis(x, y, z, [0, 0, 0]);
}

// ---------- residue kinds ----------
const AA_IDX = 'GASCVTLIMPFYWHDNEQKR';
const AA_FREQ = 'AAAAAAAAAGGGGGGGLLLLLLLLLLVVVVVVVIIIIIISSSSSSTTTTTTEEEEEEEDDDDDDKKKKKKRRRRRNNNNQQQQPPPPFFFFYYYMMHHWC';
const K_SUGAR = 20, K_AMINE = 21, K_PHOS = 22, K_GLYC = 23, K_TAIL = 24;

// side chains beyond CB: [element, parent index (-1 = CB)] or ring ops
const SC = {
  G: null, A: [], S: [['O', -1]], C: [['S', -1]], V: [['C', -1], ['C', -1]], T: [['O', -1], ['C', -1]],
  L: [['C', -1], ['C', 0], ['C', 0]], I: [['C', -1], ['C', -1], ['C', 0]], M: [['C', -1], ['S', 0], ['C', 1]],
  P: [['C', -1], ['C', 0]], F: [['C', -1], ['R6', 0, '']], Y: [['C', -1], ['R6', 0, 'O']],
  W: [['C', -1], ['R5', 0, 'W'], ['R6', 0, '']], H: [['C', -1], ['R5', 0, 'H']],
  D: [['C', -1], ['O', 0], ['O', 0]], N: [['C', -1], ['O', 0], ['N', 0]],
  E: [['C', -1], ['C', 0], ['O', 1], ['O', 1]], Q: [['C', -1], ['C', 0], ['O', 1], ['N', 1]],
  K: [['C', -1], ['C', 0], ['C', 1], ['N', 2]], R: [['C', -1], ['C', 0], ['N', 1], ['C', 2], ['N', 3], ['N', 3]],
};
const EL_RAD = { C: 0.17, N: 0.155, O: 0.152, S: 0.18, P: 0.18 };
const EL_TINT = { C: null, N: [[0.20, 0.36, 0.96], 0.68], O: [[0.95, 0.20, 0.16], 0.68], S: [[1.0, 0.85, 0.2], 0.8], P: [[1.0, 0.55, 0.1], 0.8] };

// ---------- molecule types ----------
function newType(name) { return { name, P: [], O: [], K: [], Cc: [], R: [] }; }
function pushRes(T, p, o, kind, col, r, rng, vary = 0.2) {
  T.P.push(p[0], p[1], p[2]); T.O.push(o[0], o[1], o[2]); T.K.push(kind); T.R.push(r);
  const f = 1 - vary / 2 + vary * rng();
  T.Cc.push(Math.min(255, col[0] * f * 255), Math.min(255, col[1] * f * 255), Math.min(255, col[2] * f * 255));
}

// A domain is an ellipsoid or cylinder packed with parallel helices ('h') or strands ('b').
// Local frame of a subunit: x radial (outward), y axial, z tangential.
function addDomain(T, d, rng) {
  const ax = norm(d.ax || [0, 1, 0]);
  let ref = d.ref || [1, 0, 0];
  let u = sub(ref, scl(ax, dot(ref, ax)));
  if (vlen(u) < 0.2) { ref = [0, 1, 0]; u = sub(ref, scl(ax, dot(ref, ax))); }
  u = norm(u); const v = cross(ax, u);
  const helix = d.kind !== 'b';
  const rise = helix ? 0.15 : 0.33, su = helix ? 0.98 : 0.48, sv = helix ? 0.85 : 0.95;
  const w1 = d.w[0], w2 = d.w[1], off = d.off || [0, 0];
  const pts = [];
  const nj = Math.floor(w2 / sv), ni = Math.ceil(w1 / su) + 1;
  for (let j = -nj; j <= nj; j++) {
    const row = [];
    for (let i = -ni; i <= ni; i++) {
      const pu = (i + ((helix && (j & 1)) ? 0.5 : 0)) * su, pv = j * sv;
      const q = (pu / w1) ** 2 + (pv / w2) ** 2;
      if (q <= 1.0001) row.push([pu, pv, q]);
    }
    if (j & 1) row.reverse();
    for (const r of row) pts.push(r);
  }
  if (!pts.length) pts.push([0, 0, 0]);
  const tw = d.pitch ? 6.2832 / d.pitch : 0;
  let sgn = 1; const c = d.c;
  for (const [pu0, pv0, q] of pts) {
    const half = (d.shape === 'cyl' ? 1 : Math.sqrt(Math.max(0.1, 1 - q))) * d.len / 2;
    const n = Math.max(3, Math.round(2 * half / rise)); const ph = rng() * 6.283;
    for (let m = 0; m < n; m++) {
      const t = (-half + (m + 0.5) * rise) * sgn;
      let pu = pu0 + off[0], pv = pv0 + off[1];
      if (tw) { const a = t * tw, ca = Math.cos(a), sa = Math.sin(a); const x = pu * ca - pv * sa; pv = pu * sa + pv * ca; pu = x; }
      let ou, ov;
      if (helix) { const a = m * 1.7453 + ph; ou = Math.cos(a); ov = Math.sin(a); pu += 0.23 * ou; pv += 0.23 * ov; }
      else { ou = 0; ov = (m & 1) ? 1 : -1; pv += 0.09 * ov; }
      const o = [u[0] * ou + v[0] * ov, u[1] * ou + v[1] * ov, u[2] * ou + v[2] * ov];
      const p = [c[0] + ax[0] * t + u[0] * pu + v[0] * pv + o[0] * 0.1,
        c[1] + ax[1] * t + u[1] * pu + v[1] * pv + o[1] * 0.1,
        c[2] + ax[2] * t + u[2] * pu + v[2] * pv + o[2] * 0.1];
      const aa = AA_IDX.indexOf(AA_FREQ[(rng() * AA_FREQ.length) | 0]);
      pushRes(T, p, o, aa, d.col, 0.33, rng);
    }
    sgn = -sgn;
  }
}

function protein(name, domains, rng) {
  const T = newType(name);
  for (const d of domains) addDomain(T, d, rng);
  return finalize(T, { group: 4 }, rng);
}

function finalize(T, opt, rng) {
  const n = T.K.length;
  T.n = n;
  T.pos = new Float32Array(T.P); T.out = new Float32Array(T.O); T.kind = new Uint8Array(T.K);
  T.col = new Uint8Array(T.Cc); T.rad = new Float32Array(T.R);
  delete T.P; delete T.O; delete T.K; delete T.Cc; delete T.R;
  let spec = opt.coarse;
  if (!spec) {
    spec = []; const g = opt.group || 4;
    for (let i = 0; i < n; i += g) spec.push({ start: i, count: Math.min(g, n - i), r: opt.r });
  }
  const m = spec.length;
  T.m = m;
  T.cPos = new Float32Array(m * 3); T.cRad = new Float32Array(m); T.cCol = new Uint8Array(m * 3);
  T.cStart = new Uint32Array(m); T.cCount = new Uint16Array(m); T.cEdge = new Uint8Array(m);
  let cx = 0, cy = 0, cz = 0;
  for (let j = 0; j < m; j++) {
    const s = spec[j]; let x = 0, y = 0, z = 0, r = 0, g = 0, b = 0;
    for (let i = s.start; i < s.start + s.count; i++) {
      x += T.pos[i * 3]; y += T.pos[i * 3 + 1]; z += T.pos[i * 3 + 2];
      r += T.col[i * 3]; g += T.col[i * 3 + 1]; b += T.col[i * 3 + 2];
    }
    x /= s.count; y /= s.count; z /= s.count;
    let md = 0;
    for (let i = s.start; i < s.start + s.count; i++) md = Math.max(md, Math.hypot(T.pos[i * 3] - x, T.pos[i * 3 + 1] - y, T.pos[i * 3 + 2] - z));
    T.cPos[j * 3] = x; T.cPos[j * 3 + 1] = y; T.cPos[j * 3 + 2] = z;
    T.cRad[j] = s.r || Math.min(0.8, Math.max(0.45, md + 0.3));
    T.cCol[j * 3] = r / s.count; T.cCol[j * 3 + 1] = g / s.count; T.cCol[j * 3 + 2] = b / s.count;
    T.cStart[j] = s.start; T.cCount[j] = s.count; T.cEdge[j] = s.edge ? 1 : 0;
    cx += x; cy += y; cz += z;
  }
  T.center = [cx / m, cy / m, cz / m];
  let br = 0;
  for (let j = 0; j < m; j++) br = Math.max(br, Math.hypot(T.cPos[j * 3] - T.center[0], T.cPos[j * 3 + 1] - T.center[1], T.cPos[j * 3 + 2] - T.center[2]) + T.cRad[j]);
  T.boundR = br;
  genAtoms(T, rng);
  return T;
}

// Build heavy-atom coordinates for every residue of a type (local frame).
function genAtoms(T, rng) {
  const n = T.n, A = [], AR = [], AC = [];
  T.aStart = new Uint32Array(n + 1);
  const P = (i) => [T.pos[i * 3], T.pos[i * 3 + 1], T.pos[i * 3 + 2]];
  const Ov = (i) => [T.out[i * 3], T.out[i * 3 + 1], T.out[i * 3 + 2]];
  for (let i = 0; i < n; i++) {
    T.aStart[i] = AR.length;
    const base = [T.col[i * 3] / 255, T.col[i * 3 + 1] / 255, T.col[i * 3 + 2] / 255];
    const put = (p, el) => {
      A.push(p[0], p[1], p[2]); AR.push(EL_RAD[el]);
      const t = EL_TINT[el];
      let c = t ? [base[0] + (t[0][0] - base[0]) * t[1], base[1] + (t[0][1] - base[1]) * t[1], base[2] + (t[0][2] - base[2]) * t[1]]
        : [Math.min(1, base[0] * 1.06 + 0.02), Math.min(1, base[1] * 1.06 + 0.02), Math.min(1, base[2] * 1.06 + 0.02)];
      AC.push(c[0] * 255, c[1] * 255, c[2] * 255);
    };
    const k = T.kind[i], o = Ov(i), p = P(i);
    const nb = (j) => (j >= 0 && j < n && vlen(sub(P(j), p)) < 0.62) ? P(j) : null;
    if (k < 20) {
      const ca = sub(p, scl(o, 0.1));
      const pv = nb(i - 1), nx = nb(i + 1);
      let dN = pv ? norm(sub(pv, p)) : null, dC = nx ? norm(sub(nx, p)) : null;
      if (!dN && !dC) { dC = perp(o, rng); dN = scl(dC, -1); } else if (!dN) dN = scl(dC, -1); else if (!dC) dC = scl(dN, -1);
      let w = cross(dN, dC); if (vlen(w) < 0.05) w = cross(dC, o); w = norm(w);
      const Np = add(add(ca, scl(dN, 0.12)), scl(w, 0.06));
      const Cp = add(add(ca, scl(dC, 0.125)), scl(w, -0.05));
      const Op = add(Cp, scl(norm(cross(dC, o)), 0.123));
      put(Np, 'N'); put(ca, 'C'); put(Cp, 'C'); put(Op, 'O');
      const sc = SC[AA_IDX[k]];
      if (sc) {
        const cb = add(ca, scl(o, 0.153)); put(cb, 'C');
        const pos = [], dir = [], kids = [];
        const grow = (pp, pd, nk) => {
          const q = rotAbout(perp(pd, rng), pd, nk * 2.094);
          const d = norm(add(scl(pd, 0.5), scl(q, 0.87)));
          return [add(pp, scl(d, 0.152)), d];
        };
        let cbKids = 0;
        for (const [el, par, extra] of sc) {
          const pp = par < 0 ? cb : pos[par], pd = par < 0 ? o : dir[par];
          if (el === 'R6' || el === 'R5') {
            const rr = el === 'R6' ? 0.139 : 0.118, cnt = el === 'R6' ? 6 : 5;
            const q = perp(pd, rng), cen = add(pp, scl(pd, rr));
            for (let a = 1; a < cnt; a++) {
              const th = a * 6.2832 / cnt;
              const e = el === 'R6' ? 'C' : (extra === 'H' ? ((a === 1 || a === 3) ? 'N' : 'C') : (a === 2 ? 'N' : 'C'));
              put(add(cen, add(scl(pd, -rr * Math.cos(th)), scl(q, rr * Math.sin(th)))), e);
            }
            if (extra === 'O') put(add(cen, scl(pd, rr + 0.136)), 'O');
            pos.push(cen); dir.push(pd);
          } else {
            const nk = par < 0 ? cbKids++ : (kids[par] = (kids[par] || 0) + 1) - 1;
            const [np, nd] = grow(pp, pd, nk);
            put(np, el); pos.push(np); dir.push(nd);
          }
        }
      }
    } else if (k === K_SUGAR) {
      const pv = nb(i - 1), nx = nb(i + 1);
      let a = pv && nx ? norm(sub(nx, pv)) : nx ? norm(sub(nx, p)) : pv ? norm(sub(p, pv)) : perp(o, rng);
      let b = sub(o, scl(a, dot(o, a))); b = vlen(b) < 0.1 ? perp(a, rng) : norm(b);
      const nrm = cross(a, b);
      for (let q = 0; q < 6; q++) {
        const th = q * 1.0472;
        const rp = add(p, add(scl(a, 0.145 * Math.cos(th)), scl(b, 0.145 * Math.sin(th))));
        put(add(rp, scl(nrm, (q & 1) ? 0.025 : -0.025)), q === 0 ? 'O' : 'C');
        if (q === 2 || q === 3 || q === 4) put(add(p, add(add(scl(a, 0.285 * Math.cos(th)), scl(b, 0.285 * Math.sin(th))), scl(nrm, (q & 1) ? 0.07 : -0.07))), 'O');
        if (q === 5) {
          const c6 = add(p, add(add(scl(a, 0.29 * Math.cos(th)), scl(b, 0.29 * Math.sin(th))), scl(nrm, 0.05)));
          put(c6, 'C'); put(add(c6, scl(nrm, 0.14)), 'O');
        }
      }
    } else if (k === K_AMINE) {
      put(add(p, scl(o, 0.1)), 'N'); put(sub(p, scl(o, 0.04)), 'C'); put(add(sub(p, scl(o, 0.17)), [0.06, 0, 0.05]), 'C');
    } else if (k === K_PHOS) {
      put(p, 'P');
      const t = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
      for (const q of t) put(add(p, scl(q, 0.15 / 1.732)), 'O');
    } else if (k === K_GLYC) {
      put(add(p, [-0.14, 0.03, 0]), 'C'); put(p, 'C'); put(add(p, [0.14, 0.03, 0]), 'C');
      for (const s of [-1, 1]) {
        put(add(p, [0.17 * s, -0.1, 0.05]), 'O'); put(add(p, [0.24 * s, -0.21, 0]), 'C'); put(add(p, [0.35 * s, -0.17, 0.08]), 'O');
      }
    } else if (k === K_TAIL) {
      const q = perp(o, rng);
      for (let a = 0; a < 4; a++) put(add(p, add(scl(o, (a - 1.5) * 0.126), scl(q, (a & 1) ? 0.042 : -0.042))), 'C');
    }
  }
  T.aStart[n] = AR.length;
  T.aPos = new Float32Array(A); T.aRad = new Float32Array(AR); T.aCol = new Uint8Array(AC);
}

// ---------- lipids, sugars, peptides ----------
function phospholipid(rng, head, tail) {
  const T = newType('phospholipid');
  pushRes(T, [0.12, 0.28, 0.05], [0, 1, 0], K_AMINE, head, 0.25, rng, 0.14);
  pushRes(T, [0, 0, 0], [0, 1, 0], K_PHOS, head, 0.27, rng, 0.14);
  pushRes(T, [0, -0.35, 0], [0, 1, 0], K_GLYC, head, 0.3, rng, 0.14);
  for (const s of [-1, 1]) {
    const d = norm([0.05 * s, -1, 0.04 * s]);
    for (let a = 0; a < 4; a++) pushRes(T, [0.24 * s + d[0] * a * 0.35, -0.72 - a * 0.35, d[2] * a * 0.35], d, K_TAIL, tail, 0.26, rng, 0.12);
  }
  return finalize(T, { coarse: [{ start: 0, count: 3, r: 0.47 }, { start: 3, count: 4, r: 0.47, edge: 1 }, { start: 7, count: 4, r: 0.47, edge: 1 }] }, rng);
}
function lps(rng, head, tail) {
  const T = newType('lipopolysaccharide');
  pushRes(T, [-0.27, 0, 0], [0, 1, 0], K_SUGAR, head, 0.33, rng, 0.14);
  pushRes(T, [0.27, 0, 0], [0, 1, 0], K_SUGAR, head, 0.33, rng, 0.14);
  pushRes(T, [-0.52, 0.16, 0.2], [0, 1, 0], K_PHOS, head, 0.27, rng, 0.14);
  pushRes(T, [0.52, 0.16, -0.2], [0, 1, 0], K_PHOS, head, 0.27, rng, 0.14);
  const core = [[-0.2, 0.5, 0.1], [0.22, 0.55, -0.1], [0, 0.98, 0], [0.3, 1.36, 0.1], [-0.25, 1.3, -0.2]];
  for (const c of core) pushRes(T, c, [0.3, 0.2, 1], K_SUGAR, head, 0.33, rng, 0.14);
  for (let t = 0; t < 6; t++) {
    const a = t * 1.0472, x = 0.42 * Math.cos(a), z = 0.42 * Math.sin(a);
    for (let b = 0; b < 3; b++) pushRes(T, [x, -0.45 - b * 0.35, z], [0, -1, 0], K_TAIL, tail, 0.26, rng, 0.12);
  }
  return finalize(T, { coarse: [{ start: 0, count: 4, r: 0.56 }, { start: 4, count: 5, r: 0.62 }, { start: 9, count: 9, r: 0.55, edge: 1 }, { start: 18, count: 9, r: 0.55, edge: 1 }] }, rng);
}
function sugarChain(rng, n, col, wander, up) {
  const T = newType('glycan');
  let p = [0, 0, 0], d = up ? [0, 1, 0] : [1, 0, 0];
  for (let i = 0; i < n; i++) {
    pushRes(T, p, perp(d, rng), K_SUGAR, col, 0.31, rng, 0.16);
    d = norm(add(add(d, scl([rng() - 0.5, rng() - 0.5, rng() - 0.5], wander)), up ? [0, 0.06, 0] : [0.12, 0, 0]));
    p = add(p, scl(d, up ? 0.46 : 0.515));
  }
  return finalize(T, { group: 2, r: up ? 0.4 : 0.5 }, rng);
}
function peptide(rng, span, col) {
  const T = newType('peptide'); const n = Math.round(span / 0.36);
  for (let i = 0; i < n; i++) {
    const s = (i & 1) ? 1 : -1;
    pushRes(T, [0.1 * s, 0.06 * s, (i + 0.5) * span / n], [s, 0.3, 0], AA_IDX.indexOf('AEKAAKE'[i % 7]), col, 0.3, rng, 0.2);
  }
  return finalize(T, { group: 3 }, rng);
}

// ---------- the model ----------
export function buildModel() {
  const rng = mulberry32(20261224);
  const types = [];
  const reg = (T) => { T.id = types.length; types.push(T); return T; };
  const iType = [], iMat = [], iComp = [], iSpin = [], iTint = [], iEdge = [];
  const ROT = [0, 0, 1];
  function inst(T, M, comp, spin, edge) {
    iType.push(T.id); for (let k = 0; k < 12; k++) iMat.push(M[k]);
    iComp.push(comp); iSpin.push(spin ? spin[0] : 0, spin ? spin[1] : 0, spin ? spin[2] : 0);
    iTint.push(0.9 + 0.2 * rng()); iEdge.push(edge ? 1 : 0);
  }
  const ring = (T, n, comp, o = {}) => {
    for (let k = 0; k < n; k++) inst(T, mmul(rotY((o.phase || 0) + k * 6.283185 / n), trans(0, o.y || 0, 0)), comp, o.spin);
  };
  let helixPhi = 0;
  const helix = (T, n, comp, y0, rise, dphi, spin) => {
    for (let k = 0; k < n; k++) { inst(T, mmul(rotY(helixPhi), trans(0, y0 + k * rise, 0)), comp, spin); helixPhi += dphi; }
    return y0 + n * rise;
  };
  const col = (c) => COMPS[c].color;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // --- axial structure: rod, hook, junction, filament (all part of the rotor) ---
  const rodProx = reg(protein('proximal rod', [
    { c: [2.0, 0, 0], ax: [0, 1, 0.15], len: 5, w: [1.0, 0.3], shape: 'cyl', col: mix(col(C.ROD), [0.8, 0.8, 0.2], 0.35) },
    { c: [3.7, 0.2, 0.2], ax: [0, 1, 0.2], len: 3, w: [0.5, 0.6], kind: 'b', col: mix(col(C.ROD), [0.8, 0.8, 0.2], 0.35) },
  ], rng));
  const rodDist = reg(protein('distal rod FlgG', [
    { c: [2.2, 0, 0], ax: [0, 1, 0.15], len: 5, w: [1.0, 0.3], shape: 'cyl', col: col(C.ROD) },
    { c: [4.8, 0.3, 0.2], ax: [0, 1, 0.22], len: 4, w: [1.0, 0.9], kind: 'b', col: col(C.ROD) },
  ], rng));
  const hook = reg(protein('FlgE', [
    { c: [2.3, 0, 0], ax: [0, 1, 0.15], len: 5, w: [1.0, 0.3], shape: 'cyl', col: mix(col(C.HOOK), [0.5, 0.45, 0.4], 0.3) },
    { c: [5.0, 0.4, 0.2], ax: [0, 1, 0.25], len: 4.5, w: [1.0, 0.9], kind: 'b', col: col(C.HOOK) },
    { c: [7.6, 1.0, 0.8], ax: [0.2, 0.7, 0.7], len: 3.8, w: [1.0, 1.0], kind: 'b', col: mix(col(C.HOOK), [1, 1, 1], 0.12) },
  ], rng));
  const flagellin = (name, c) => reg(protein(name, [
    { c: [2.4, 0, 0], ax: [0, 1, 0.12], len: 6, w: [1.0, 0.3], shape: 'cyl', col: mix(c, [0.5, 0.45, 0.4], 0.35) },
    { c: [5.4, 0.5, 0.3], ax: [0, 1, 0.2], len: 7, w: [1.0, 1.1], col: mix(c, [0.6, 0.55, 0.45], 0.15) },
    { c: [8.0, 1.6, 0.9], ax: [0.25, 0.6, 0.75], len: 4.2, w: [1.1, 1.1], kind: 'b', col: c },
    { c: [10.2, 2.6, 1.9], ax: [0.5, 0.3, 0.8], len: 3.4, w: [1.0, 1.0], kind: 'b', col: mix(c, [1, 1, 1], 0.2) },
  ], rng));
  const flic = flagellin('FliC', col(C.FIL));
  const junc = flagellin('FlgK/FlgL', col(C.JUNC));
  let y = helix(rodProx, 22, C.ROD, 5.0, 0.41, 1.131, ROT);
  y = helix(rodDist, 34, C.ROD, y - 1.2, 0.41, 1.131, ROT);
  y = helix(hook, 130, C.HOOK, y + 2.2, 0.41, 1.131, ROT);
  y = helix(junc, 22, C.JUNC, y + 0.5, 0.47, 1.1424, ROT);
  y = helix(flic, 230, C.FIL, y + 0.3, 0.47, 1.1424, ROT);
  const filamentTop = y;

  // --- MS ring ---
  const gMS = col(C.MS);
  const flif = reg(protein('FliF', [
    { c: [10.2, 0, 0], ax: [0.1, 1, 0.15], len: 4.4, w: [1.0, 0.3], shape: 'cyl', col: mix(gMS, [0.5, 0.7, 0.3], 0.4) },
    { c: [10.5, 4.6, 0], ax: [1, 0.15, 0.3], len: 5.6, w: [0.9, 0.75], kind: 'b', col: gMS },
    { c: [6.6, 7.6, 0], ax: [0, 1, 0.5], len: 5.6, w: [0.5, 0.7], kind: 'b', col: mix(gMS, col(C.ROD), 0.75) },
    { c: [6.5, 3.3, 0], ax: [0, 1, 0], len: 2.4, w: [1.0, 0.8], col: mix(gMS, [0.3, 0.6, 0.3], 0.3) },
    { c: [12.6, -3.4, 0], ax: [0, 1, 0], len: 2.2, w: [0.5, 0.5], col: mix(gMS, [0.3, 0.6, 0.3], 0.3) },
  ], rng));
  ring(flif, 34, C.MS, { spin: ROT });

  // --- C ring ---
  const flig = reg(protein('FliG', [
    { c: [14.2, -4.6, 0], ax: [1, 0, 0.3], len: 2.8, w: [1.0, 1.0], col: mix(col(C.FLIG), [0.7, 0.2, 0.5], 0.35) },
    { c: [17.6, -6.6, 0.6], ax: [0.5, -0.5, 0.4], len: 3.0, w: [1.05, 1.05], col: mix(col(C.FLIG), [0.7, 0.2, 0.5], 0.15) },
    { c: [20.6, -8.4, 0], ax: [0, 0.3, 1], len: 3.0, w: [1.15, 1.15], col: col(C.FLIG) },
  ], rng));
  const flim = reg(protein('FliM', [
    { c: [20.8, -12.0, 0], ax: [0, 1, 0.15], len: 4.2, w: [1.3, 1.45], col: col(C.FLIM) },
    { c: [20.9, -15.4, 0.3], ax: [0, 0.3, 1], len: 3.0, w: [1.3, 1.3], col: [0.96, 0.50, 0.40] },
    { c: [19.7, -17.3, 1.9], ax: [0, 1, 0], len: 2.4, w: [0.9, 0.9], kind: 'b', col: [0.60, 0.30, 0.82] },
  ], rng));
  const flin = reg(protein('FliN', [
    { c: [0, 0, 0], ax: [0.3, 0.3, 1], len: 2.8, w: [0.95, 0.95], kind: 'b', col: col(C.FLIN) },
  ], rng));
  ring(flig, 34, C.FLIG, { spin: ROT });
  ring(flim, 34, C.FLIM, { spin: ROT });
  for (let k = 0; k < 102; k++) {
    const r = (k % 3 === 1) ? 21.9 : 20.3, yy = (k % 3 === 1) ? -19.9 : -19.2;
    inst(flin, mmul(rotY(k * 6.283185 / 102), trans(r, yy, 0)), C.FLIN, ROT);
  }

  // --- export apparatus ---
  const gold = col(C.EXPORT);
  const gate = reg(protein('FliPQR', [{ c: [2.4, 0, 0], ax: [0.25, 1, 0.3], len: 5, w: [1.0, 0.3], shape: 'cyl', col: gold }], rng));
  for (let k = 0; k < 6; k++) inst(gate, mmul(rotY(k * 1.0472), trans(0, 0.6 + k * 0.45, 0)), C.EXPORT, ROT);
  const flha = reg(protein('FlhA', [
    { c: [5.6, 0, 0], ax: [0, 1, 0], len: 4.2, w: [1.0, 0.6], shape: 'cyl', col: mix(gold, [0.9, 0.6, 0.2], 0.5) },
    { c: [5.5, -3.9, 0], ax: [0, 1, 0.1], len: 3.6, w: [0.3, 0.3], shape: 'cyl', col: mix(gold, [0.9, 0.6, 0.2], 0.5) },
    { c: [5.4, -8.0, 0], ax: [0, 1, 0.2], len: 4.5, w: [1.6, 1.9], col: [0.86, 0.55, 0.15] },
  ], rng));
  ring(flha, 9, C.EXPORT, { spin: ROT });
  const flii = reg(protein('FliI', [{ c: [3.4, -15.0, 0], ax: [0, 1, 0.1], len: 5.2, w: [1.7, 1.8], col: [0.96, 0.45, 0.14] }], rng));
  ring(flii, 6, C.EXPORT, { spin: ROT });
  const flij = reg(protein('FliJ', [{ c: [0, -11.5, 0], ax: [0, 1, 0], len: 7, w: [1.0, 0.3], shape: 'cyl', pitch: 9, col: [0.80, 0.32, 0.12] }], rng));
  inst(flij, trans(0, 0, 0), C.EXPORT, ROT);

  // --- L and P rings (static bushing) ---
  const flgi = reg(protein('FlgI', [
    { c: [9.3, 12.6, 0], ax: [0.2, 1, 0.4], len: 3.2, w: [1.4, 1.3], kind: 'b', col: col(C.PRING) },
    { c: [8.6, 10.2, 0.4], ax: [0, 1, 0], len: 2.6, w: [1.1, 1.1], col: mix(col(C.PRING), [0.1, 0.4, 0.4], 0.3) },
    { c: [11.3, 13.2, 0.2], ax: [1, 0, 0.2], len: 2.4, w: [1.0, 1.0], kind: 'b', col: mix(col(C.PRING), [0.3, 0.8, 0.6], 0.3) },
  ], rng));
  ring(flgi, 26, C.PRING);
  const flgh = reg(protein('FlgH', [
    { c: [10.3, 24.0, 0], ax: [0.05, 1, 0.55], len: 8.6, w: [0.9, 0.75], shape: 'cyl', kind: 'b', col: col(C.LRING) },
    { c: [12.3, 20.4, 0.5], ax: [1, 0, 0.3], len: 2.6, w: [1.0, 1.0], kind: 'b', col: mix(col(C.LRING), [0.1, 0.5, 0.55], 0.3) },
    { c: [8.3, 20.6, 0], ax: [0, 1, 0.3], len: 2.4, w: [0.9, 0.9], kind: 'b', col: mix(col(C.LRING), [0.6, 0.95, 0.9], 0.3) },
  ], rng));
  ring(flgh, 26, C.LRING);

  // --- stator units ---
  const mota = reg(protein('MotA', [{ c: [2.35, -2.0, 0], ax: [0.08, 1, 0.2], len: 9.5, w: [1.0, 1.25], col: col(C.MOTA) }], rng));
  const motb = reg(protein('MotB', [
    { c: [0, 0, 0], ax: [0, 1, 0], len: 5, w: [0.3, 0.3], off: [0.5, 0], shape: 'cyl', col: col(C.MOTB) },
    { c: [0, 6.2, 0], ax: [0, 1, 0], len: 7.4, w: [0.3, 0.3], off: [0.5, 0], shape: 'cyl', pitch: 7, col: col(C.MOTB) },
    { c: [1.4, 11.3, 0], ax: [0, 1, 0.3], len: 3.0, w: [1.2, 1.2], kind: 'b', col: mix(col(C.MOTB), [1, 0.4, 0.7], 0.25) },
  ], rng));
  const stators = [];
  for (let s = 0; s < N_STATORS; s++) {
    const a = Math.PI / 2 + s * 6.283185 / N_STATORS;
    const sx = STATOR_R * Math.cos(a), sz = STATOR_R * Math.sin(a);
    stators.push([sx, sz]);
    const b0 = rng() * 6.28;
    // every pentamer starts in the same pose, so one ray-tracing structure can be instanced for all stators
    for (let k = 0; k < 5; k++) inst(mota, mmul(trans(sx, 0, sz), rotY(k * 1.2566)), C.MOTA, [sx, sz, -GEAR]);
    for (let k = 0; k < 2; k++) inst(motb, mmul(trans(sx, 0, sz), rotY(b0 + k * Math.PI)), C.MOTB, null);
  }

  // --- membranes ---
  const R_MEM = 64;
  const und = (x, z, ph) => 0.4 * Math.sin(0.07 * x + ph) * Math.cos(0.06 * z + ph * 1.7) + 0.2 * Math.sin(0.19 * z + 0.13 * x + ph);
  const plIM = reg(phospholipid(rng, col(C.IM), mix(col(C.IM), [0.85, 0.8, 0.62], 0.45)));
  const plOM = reg(phospholipid(rng, col(C.OM), mix(col(C.OM), [0.85, 0.8, 0.62], 0.45)));
  const lpsT = reg(lps(rng, mix(col(C.OM), [0.8, 0.75, 0.6], 0.4), mix(col(C.OM), [0.85, 0.8, 0.62], 0.45)));
  function leaflet(T, comp, y0, flip, a, holes, ph) {
    let row = 0;
    for (let z = -R_MEM; z <= R_MEM; z += a * 0.866, row++) {
      for (let x = -R_MEM + ((row & 1) ? a / 2 : 0); x <= R_MEM; x += a) {
        const px = x + (rng() - 0.5) * 0.3 * a, pz = z + (rng() - 0.5) * 0.3 * a;
        const r = Math.hypot(px, pz);
        if (r > R_MEM) continue;
        let edge = r > R_MEM - 2.4 || Math.abs(pz) < 2.6, skip = false;
        for (const h of holes) {
          const d = Math.hypot(px - h[0], pz - h[1]);
          if (d < h[2]) { skip = true; break; }
          if (d < h[2] + 2.2) edge = true;
        }
        if (skip) continue;
        let M = rotY(rng() * 6.283);
        if (flip) M = mmul(FLIP, M);
        M[3] = px; M[7] = y0 + und(px, pz, ph) + (rng() - 0.5) * 0.16; M[11] = pz;
        inst(T, M, comp, null, edge);
      }
    }
  }
  const imHoles = [[0, 0, 11.8], ...stators.map((s) => [s[0], s[1], 3.6])];
  leaflet(plIM, C.IM, 1.95, false, 0.866, imHoles, 0.3);
  leaflet(plIM, C.IM, -1.95, true, 0.866, imHoles, 0.3);
  const Y_OM = 24;
  leaflet(plOM, C.OM, Y_OM - 1.95, true, 0.866, [[0, 0, 13.3]], 2.1);
  leaflet(lpsT, C.OM, Y_OM + 1.6, false, 1.32, [[0, 0, 13.3]], 2.1);

  // --- O-antigen chains ---
  const oTypes = [];
  for (let k = 0; k < 6; k++) oTypes.push(reg(sugarChain(rng, 60 + ((rng() * 80) | 0), col(C.OANT), 0.42, true)));
  for (let k = 0; k < 430; k++) {
    const a = rng() * 6.283, r = 14.5 + Math.sqrt(rng()) * (R_MEM - 15.5);
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const M = rotY(rng() * 6.283); M[3] = x; M[7] = Y_OM + 3.0 + und(x, z, 2.1); M[11] = z;
    inst(oTypes[k % 6], M, C.OANT, null);
  }

  // --- peptidoglycan mesh ---
  const gT = []; for (let k = 0; k < 4; k++) gT.push(reg(sugarChain(rng, 8, col(C.PG), 0.3, false)));
  const pT = []; for (let k = 0; k < 3; k++) pT.push(reg(peptide(rng, 2.5 + k * 0.3, [0.64, 0.20, 0.52])));
  const pgPt = (layer, zi, x) => {
    const z0 = -R_MEM + zi * 2.7 + (layer & 1) * 1.35, ph = layer * 1.9 + zi * 0.73;
    return [x, 11.5 + layer * 1.25 + 0.5 * Math.sin(0.11 * x + ph) + 0.3 * Math.sin(0.31 * x + ph * 2.1), z0 + 0.7 * Math.sin(0.09 * x + ph * 1.3)];
  };
  for (let layer = 0; layer < 3; layer++) {
    for (let zi = 0; zi * 2.7 <= 2 * R_MEM; zi++) {
      let seg = 0;
      for (let x = -R_MEM; x < R_MEM; x += 4.2, seg++) {
        const p = pgPt(layer, zi, x), q = pgPt(layer, zi, x + 4.2);
        const mid = scl(add(p, q), 0.5), rr = Math.hypot(mid[0], mid[2]);
        if (rr > R_MEM - 1 || rr < 14.0 || rng() < 0.06) continue;
        const t = norm(sub(q, p)); let up = sub([0, 1, 0], scl(t, t[1])); up = norm(up);
        inst(gT[(rng() * 4) | 0], basis(t, up, cross(t, up), p), C.PG, null);
        if ((seg + zi) & 1) {
          const tgt = rng() < 0.7 ? pgPt(layer, zi + 1, x + 1.5) : pgPt((layer + 1) % 3, zi, x + 1.5);
          const d = sub(tgt, p), L = vlen(d);
          if (L > 1.6 && L < 3.8) {
            const dz = norm(d); const xx = norm(cross([0, 1, 0], dz));
            inst(pT[Math.min(2, Math.max(0, Math.round((L - 2.5) / 0.3)))], basis(xx, cross(dz, xx), dz, p), C.PG, null);
          }
        }
      }
    }
  }

  // --- Braun lipoprotein trimers ---
  const lpp = reg(protein('Lpp', [0, 1, 2].map((k) => ({
    c: [0, 0, 0], ax: [0, 1, 0], len: 7.6, w: [0.3, 0.3], off: [0.55 * Math.cos(k * 2.094), 0.55 * Math.sin(k * 2.094)], shape: 'cyl', pitch: 14, col: col(C.LPP),
  })), rng));
  for (let k = 0; k < 150; k++) {
    const a = rng() * 6.283, r = 17 + Math.sqrt(rng()) * (R_MEM - 19);
    const M = mmul(rotY(rng() * 6.283), basis(norm([1, 0.12 * (rng() - 0.5), 0]), [0, 1, 0], [0, 0, 1], [0, 0, 0]));
    M[3] = r * Math.cos(a); M[7] = 18.0; M[11] = r * Math.sin(a);
    inst(lpp, M, C.LPP, null);
  }

  // --- cytoplasmic crowd ---
  const cyT = [];
  for (let k = 0; k < 6; k++) {
    const doms = [], nd = 2 + ((rng() * 3) | 0);
    for (let d = 0; d < nd; d++) doms.push({
      c: [(rng() - 0.5) * 4.5, (rng() - 0.5) * 4.5, (rng() - 0.5) * 4.5], ax: norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]),
      len: 3 + rng() * 2.2, w: [1.3 + rng() * 0.6, 1.3 + rng() * 0.6], kind: rng() < 0.4 ? 'b' : 'h', col: mix(col(C.CYTO), [0.9, 0.75, 0.4], rng() * 0.5),
    });
    cyT.push(reg(protein('soluble protein', doms, rng)));
  }
  for (let k = 0; k < 110; k++) {
    const a = rng() * 6.283, r = Math.sqrt(rng()) * 70, yy = -30 - rng() * 55;
    if (r < 26 && yy > -34) continue;
    const M = randomRot(rng); M[3] = r * Math.cos(a); M[7] = yy; M[11] = r * Math.sin(a);
    inst(cyT[k % 6], M, C.CYTO, null);
  }

  // ---------- flatten ----------
  const NI = iType.length;
  const I = {
    n: NI, type: new Uint16Array(iType), mat: new Float32Array(iMat), comp: new Uint8Array(iComp),
    spin: new Float32Array(iSpin), tint: new Float32Array(iTint), edge: new Uint8Array(iEdge),
    cen: new Float32Array(NI * 3),
  };
  let nCoarse = 0, nRes = 0, nAtoms = 0;
  for (let i = 0; i < NI; i++) {
    const T = types[I.type[i]], m = I.mat, o = i * 12, c = T.center;
    I.cen[i * 3] = m[o] * c[0] + m[o + 1] * c[1] + m[o + 2] * c[2] + m[o + 3];
    I.cen[i * 3 + 1] = m[o + 4] * c[0] + m[o + 5] * c[1] + m[o + 6] * c[2] + m[o + 7];
    I.cen[i * 3 + 2] = m[o + 8] * c[0] + m[o + 9] * c[1] + m[o + 10] * c[2] + m[o + 11];
    for (let j = 0; j < T.m; j++) if (!T.cEdge[j] || I.edge[i]) nCoarse++;
    nRes += T.n; nAtoms += T.aRad.length;
  }
  const coarse = { n: nCoarse, posRad: new Float32Array(nCoarse * 4), colComp: new Uint8Array(nCoarse * 4), spin: new Float32Array(nCoarse * 3) };
  let w = 0;
  for (let i = 0; i < NI; i++) {
    const T = types[I.type[i]], m = I.mat, o = i * 12, tint = I.tint[i];
    for (let j = 0; j < T.m; j++) {
      if (T.cEdge[j] && !I.edge[i]) continue;
      const x = T.cPos[j * 3], yy = T.cPos[j * 3 + 1], z = T.cPos[j * 3 + 2];
      coarse.posRad[w * 4] = m[o] * x + m[o + 1] * yy + m[o + 2] * z + m[o + 3];
      coarse.posRad[w * 4 + 1] = m[o + 4] * x + m[o + 5] * yy + m[o + 6] * z + m[o + 7];
      coarse.posRad[w * 4 + 2] = m[o + 8] * x + m[o + 9] * yy + m[o + 10] * z + m[o + 11];
      coarse.posRad[w * 4 + 3] = T.cRad[j];
      coarse.colComp[w * 4] = Math.min(255, T.cCol[j * 3] * tint); coarse.colComp[w * 4 + 1] = Math.min(255, T.cCol[j * 3 + 1] * tint);
      coarse.colComp[w * 4 + 2] = Math.min(255, T.cCol[j * 3 + 2] * tint); coarse.colComp[w * 4 + 3] = I.comp[i];
      coarse.spin[w * 3] = I.spin[i * 3]; coarse.spin[w * 3 + 1] = I.spin[i * 3 + 1]; coarse.spin[w * 3 + 2] = I.spin[i * 3 + 2];
      w++;
    }
  }

  // Emit residue-level and atom-level spheres around focus F for the given motor angle.
  // rB[comp] is the residue radius per component (0 = none), rC the atom radius.
  function emit(F, theta, rB, rC, cut, cutZ, res, atoms) {
    const fx = F[0], fy = F[1], fz = F[2], rC2 = rC * rC;
    let nr = 0, na = 0; const capR = res.cap, capA = atoms.cap;
    const rp = res.posRad, rc = res.colComp, rs = res.spin, ap = atoms.posRad, ac = atoms.colComp, as = atoms.spin;
    const mat = I.mat, spin = I.spin, cen = I.cen;
    for (let i = 0; i < NI; i++) {
      const comp = I.comp[i], R = rB[comp];
      if (R <= 0) continue;
      const sp = spin[i * 3 + 2], pvx = spin[i * 3], pvz = spin[i * 3 + 1];
      let cs = 1, sn = 0;
      if (sp !== 0) { const a = theta * sp; cs = Math.cos(a); sn = Math.sin(a); }
      let x = cen[i * 3] - pvx, z = cen[i * 3 + 2] - pvz;
      let ax = pvx + cs * x - sn * z, az = pvz + sn * x + cs * z;
      const T = types[I.type[i]];
      let dx = ax - fx, dy = cen[i * 3 + 1] - fy, dz = az - fz;
      const lim = R + T.boundR;
      if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
      const o = i * 12, tint = I.tint[i], R2 = R * R, isCut = cut[comp];
      const m0 = mat[o], m1 = mat[o + 1], m2 = mat[o + 2], m3 = mat[o + 3], m4 = mat[o + 4], m5 = mat[o + 5], m6 = mat[o + 6], m7 = mat[o + 7], m8 = mat[o + 8], m9 = mat[o + 9], m10 = mat[o + 10], m11 = mat[o + 11];
      const cP = T.cPos, pos = T.pos, col = T.col, rad = T.rad;
      for (let j = 0; j < T.m; j++) {
        let lx = cP[j * 3], ly = cP[j * 3 + 1], lz = cP[j * 3 + 2];
        let wx = m0 * lx + m1 * ly + m2 * lz + m3, wy = m4 * lx + m5 * ly + m6 * lz + m7, wz = m8 * lx + m9 * ly + m10 * lz + m11;
        x = wx - pvx; z = wz - pvz; ax = pvx + cs * x - sn * z; az = pvz + sn * x + cs * z;
        if (isCut && az > cutZ + 1.5) continue;
        dx = ax - fx; dy = wy - fy; dz = az - fz;
        if (dx * dx + dy * dy + dz * dz > R2) continue;
        const s0 = T.cStart[j], s1 = s0 + T.cCount[j];
        for (let k = s0; k < s1; k++) {
          lx = pos[k * 3]; ly = pos[k * 3 + 1]; lz = pos[k * 3 + 2];
          wx = m0 * lx + m1 * ly + m2 * lz + m3; wy = m4 * lx + m5 * ly + m6 * lz + m7; wz = m8 * lx + m9 * ly + m10 * lz + m11;
          let asAtoms = false;
          if (rC > 0) {
            x = wx - pvx; z = wz - pvz; ax = pvx + cs * x - sn * z; az = pvz + sn * x + cs * z;
            dx = ax - fx; dy = wy - fy; dz = az - fz;
            asAtoms = dx * dx + dy * dy + dz * dz <= rC2;
          }
          if (asAtoms) {
            const a0 = T.aStart[k], a1 = T.aStart[k + 1], aP = T.aPos, aR = T.aRad, aC = T.aCol;
            if (na + (a1 - a0) > capA) continue;
            for (let a = a0; a < a1; a++) {
              lx = aP[a * 3]; ly = aP[a * 3 + 1]; lz = aP[a * 3 + 2];
              const q = na * 4, q3 = na * 3;
              ap[q] = m0 * lx + m1 * ly + m2 * lz + m3; ap[q + 1] = m4 * lx + m5 * ly + m6 * lz + m7; ap[q + 2] = m8 * lx + m9 * ly + m10 * lz + m11; ap[q + 3] = aR[a];
              ac[q] = Math.min(255, aC[a * 3] * tint); ac[q + 1] = Math.min(255, aC[a * 3 + 1] * tint); ac[q + 2] = Math.min(255, aC[a * 3 + 2] * tint); ac[q + 3] = comp;
              as[q3] = pvx; as[q3 + 1] = pvz; as[q3 + 2] = sp;
              na++;
            }
          } else {
            if (nr >= capR) continue;
            const q = nr * 4, q3 = nr * 3;
            rp[q] = wx; rp[q + 1] = wy; rp[q + 2] = wz; rp[q + 3] = rad[k];
            rc[q] = Math.min(255, col[k * 3] * tint); rc[q + 1] = Math.min(255, col[k * 3 + 1] * tint); rc[q + 2] = Math.min(255, col[k * 3 + 2] * tint); rc[q + 3] = comp;
            rs[q3] = pvx; rs[q3 + 1] = pvz; rs[q3 + 2] = sp;
            nr++;
          }
        }
      }
    }
    res.n = nr; atoms.n = na;
  }

  return { types, I, coarse, emit, stators, filamentTop, totals: { instances: NI, coarse: nCoarse, residues: nRes, atoms: nAtoms } };
}
