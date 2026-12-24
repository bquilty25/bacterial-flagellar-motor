// Bounding volume hierarchies over the coarse beads, packed for stackless traversal in a fragment shader.
// Three trees share one node array: static parts, the rotor (traced in its own rotating frame) and one
// MotA pentamer that is instanced for every stator unit.
//
// Node i occupies two RGBA32F texels: (min.xyz, right child) and (max.xyz, payload).
// Nodes are stored depth-first, so the left child is always i + 1.
// Payload: leaf = first sphere * 16 + count (up to 8 spheres); interior = -1 - split axis, which lets the shader visit the nearer child first.

export const TEX_W = 2048;

export function buildTraceData(coarse, stators, skipComp = []) {
  const N = coarse.n, P = coarse.posRad, S = coarse.spin, CC = coarse.colComp;
  const groups = [[], [], []];
  const s0 = stators[0];
  for (let i = 0; i < N; i++) {
    // hair-thin chains cast no useful shadow and make rays slow to traverse, so they can be left out
    if (skipComp.includes(CC[i * 4 + 3])) continue;
    const sp = S[i * 3 + 2];
    if (sp === 0) groups[0].push(i);
    else if (sp === 1) groups[1].push(i);
    else if (Math.abs(S[i * 3] - s0[0]) < 1e-3 && Math.abs(S[i * 3 + 1] - s0[1]) < 1e-3) groups[2].push(i);
  }
  const total = groups[0].length + groups[1].length + groups[2].length;
  const sph = new Float32Array(Math.ceil(total / TEX_W) * TEX_W * 4);
  const col = new Uint8Array(Math.ceil(total / TEX_W) * TEX_W * 4);
  const nodes = new Float32Array(total * 2 * 8 + 16);
  let nNodes = 0, nSph = 0;
  const roots = [];

  groups.forEach((list, gi) => {
    const n = list.length, ids = Int32Array.from(list);
    const ox = gi === 2 ? s0[0] : 0, oz = gi === 2 ? s0[1] : 0;
    const first = nNodes;
    roots.push(first);
    const build = (lo, hi) => {
      const me = nNodes++;
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, cx0 = 1e9, cy0 = 1e9, cz0 = 1e9, cx1 = -1e9, cy1 = -1e9, cz1 = -1e9;
      for (let k = lo; k < hi; k++) {
        const i = ids[k] * 4, x = P[i] - ox, y = P[i + 1], z = P[i + 2] - oz, r = P[i + 3];
        if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (z - r < z0) z0 = z - r;
        if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; if (z + r > z1) z1 = z + r;
        if (x < cx0) cx0 = x; if (y < cy0) cy0 = y; if (z < cz0) cz0 = z;
        if (x > cx1) cx1 = x; if (y > cy1) cy1 = y; if (z > cz1) cz1 = z;
      }
      const o = me * 8;
      nodes[o] = x0; nodes[o + 1] = y0; nodes[o + 2] = z0; nodes[o + 4] = x1; nodes[o + 5] = y1; nodes[o + 6] = z1;
      if (hi - lo <= 8) {
        nodes[o + 7] = nSph * 16 + (hi - lo);
        for (let k = lo; k < hi; k++) {
          const i = ids[k] * 4, q = nSph * 4;
          sph[q] = P[i] - ox; sph[q + 1] = P[i + 1]; sph[q + 2] = P[i + 2] - oz; sph[q + 3] = P[i + 3];
          col[q] = CC[i]; col[q + 1] = CC[i + 1]; col[q + 2] = CC[i + 2]; col[q + 3] = CC[i + 3];
          nSph++;
        }
      } else {
        nodes[o + 7] = -1;
        const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0;
        const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
        const off = axis === 0 ? ox : axis === 2 ? oz : 0;
        const mid = (axis === 0 ? cx0 + cx1 : axis === 1 ? cy0 + cy1 : cz0 + cz1) * 0.5 + off;
        let a = lo, b = hi - 1;
        while (a <= b) {
          if (P[ids[a] * 4 + axis] < mid) a++;
          else { const t = ids[a]; ids[a] = ids[b]; ids[b] = t; b--; }
        }
        if (a === lo || a === hi) a = (lo + hi) >> 1;
        nodes[o + 7] = -1 - axis;
        build(lo, a);
        nodes[o + 3] = nNodes;   // right child; the left child is always me + 1
        build(a, hi);
      }
    };
    if (n) build(0, n);
  });

  const nodeRows = Math.ceil(nNodes * 2 / TEX_W);
  const nodeTex = new Float32Array(nodeRows * TEX_W * 4);
  nodeTex.set(nodes.subarray(0, nNodes * 8));
  return { nodeTex, nodeRows, sph, col, sphRows: sph.length / 4 / TEX_W, roots, nNodes, nSph };
}
