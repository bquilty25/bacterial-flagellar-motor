// GLSL ES 3.00 sources for the deferred pipeline.

export const FS_VERT = /* glsl */`
precision highp float;
in vec3 position;
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// ---------- sphere impostors ----------
// One instanced quad per sphere. The fragment shader ray-casts the exact sphere and writes true depth.
export const SPHERE_VERT = /* glsl */`
precision highp float;
in vec3 position;
in vec4 aPosRad;
in vec4 aColComp;
in vec3 aSpin;            // pivot x, pivot z, speed factor
uniform mat4 uView, uProj, uVPCur, uVPPrev;
uniform float uAngle, uAnglePrev, uAngleGen, uCutZ, uRoughAdd;
uniform vec3 uFocus;
uniform vec4 uComp[NC];   // x: 0 hidden, 1 shown, 2 shown and cut; y: roughness; z: LOD hide radius
flat out vec3 vCenter;
flat out float vRad;
#ifdef SHADOW
out vec2 vOff;
#else
flat out vec4 vCol;
flat out vec2 vVel;
flat out vec4 vAux;       // cos, sin of spin angle, seed, component
out vec3 vRay;
#endif

vec3 spin(vec3 p, float a){
  float c = cos(a), s = sin(a); vec2 d = p.xz - aSpin.xy;
  return vec3(aSpin.x + c * d.x - s * d.y, p.y, aSpin.y + s * d.x + c * d.y);
}
void main(){
  int comp = int(aColComp.a * 255.0 + 0.5);
  vec4 cp = uComp[comp];
  float a = uAngle * aSpin.z;
  vec3 wp = spin(aPosRad.xyz, a);
  bool cull = cp.x < 0.5 || (cp.x > 1.5 && wp.z > uCutZ);
#ifdef LODHIDE
  if (cp.z > 0.0) {
    vec3 pg = spin(aPosRad.xyz, uAngleGen * aSpin.z);
    if (distance(pg, uFocus) <= cp.z) cull = true;
  }
#endif
  float r = aPosRad.w;
  vec3 vc = (uView * vec4(wp, 1.0)).xyz;
  vCenter = vc; vRad = r;
#ifdef SHADOW
  vOff = position.xy;
  gl_Position = cull ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * vec4(vc + vec3(position.xy * r, 0.0), 1.0);
#else
  float d = length(vc);
  if (d <= r * 1.02) cull = true;
  vec3 zd = vc / d;
  vec3 xd = normalize(cross(vec3(0.0, 1.0, 0.0), zd));
  vec3 yd = cross(zd, xd);
  float s = min(r * d / sqrt(max(d * d - r * r, 1e-8)), r * 6.0);
  vec3 vp = vc + (xd * position.x + yd * position.y) * s;
  vRay = vp;
  vec4 c0 = uVPCur * vec4(wp, 1.0);
  vec4 c1 = uVPPrev * vec4(spin(aPosRad.xyz, uAnglePrev * aSpin.z), 1.0);
  vVel = (c0.xy / c0.w - c1.xy / c1.w) * 0.5;
  vCol = vec4(aColComp.rgb, cp.y + uRoughAdd);
  vAux = vec4(cos(a), sin(a), fract(sin(dot(aPosRad.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453), float(comp));
  gl_Position = cull ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * vec4(vp, 1.0);
#endif
}
`;

export const SPHERE_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
layout(location = 0) out vec4 o0;   // albedo (sRGB), roughness
layout(location = 1) out vec4 o1;   // view normal, cavity
layout(location = 2) out vec4 o2;   // velocity (uv), linear depth, component + 1
uniform mat4 uProj;
uniform mat3 uViewRot;              // view -> world rotation
uniform sampler2D uDetailMap;       // rg: tangent normal, b: roughness, a: height
uniform vec4 uDetail;               // strength, frequency (uv per nm), texture size, radians per pixel
uniform float uNear, uLayer;
flat in vec3 vCenter;
flat in float vRad;
flat in vec4 vCol;
flat in vec2 vVel;
flat in vec4 vAux;
in vec3 vRay;
void main(){
  vec3 dir = normalize(vRay);
  float b = dot(dir, vCenter);
  float disc = b * b - dot(vCenter, vCenter) + vRad * vRad;
  if (disc < 0.0) discard;
  float t = b - sqrt(disc);
  vec3 p = dir * t;
  if (-p.z < uNear) discard;
  vec3 n = (p - vCenter) / vRad;
  gl_FragDepth = 0.5 * (uProj[2][2] * p.z + uProj[3][2]) / (-p.z) + 0.5;

  // detail maps, triplanar in the bead's own frame so they stay attached while it spins
  vec3 nw = uViewRot * n;
  float cs = vAux.x, sn = vAux.y;
  vec3 nl = vec3(cs * nw.x + sn * nw.z, nw.y, -sn * nw.x + cs * nw.z);
  vec3 q = nl * vRad * uDetail.y + vec3(vAux.z * 7.0, vAux.z * 13.0, vAux.z * 29.0);
  vec3 w = pow(abs(nl), vec3(4.0)); w /= (w.x + w.y + w.z);
  float lod = max(0.0, log2(uDetail.z * uDetail.y * (-p.z) * uDetail.w));
  float fade = clamp(1.6 - lod * 0.3, 0.0, 1.0);
  vec4 tx = textureLod(uDetailMap, q.zy, lod);
  vec4 ty = textureLod(uDetailMap, q.xz, lod);
  vec4 tz = textureLod(uDetailMap, q.xy, lod);
  float S = uDetail.x * fade;
  vec2 dx = (tx.xy * 2.0 - 1.0) * S, dy = (ty.xy * 2.0 - 1.0) * S, dz = (tz.xy * 2.0 - 1.0) * S;
  vec3 nd = normalize(vec3(nl.x, dx.y + nl.y, dx.x + nl.z) * w.x
                    + vec3(dy.x + nl.x, nl.y, dy.y + nl.z) * w.y
                    + vec3(dz.x + nl.x, dz.y + nl.y, nl.z) * w.z);
  vec2 m = tx.zw * w.x + ty.zw * w.y + tz.zw * w.z;
  vec3 nw2 = vec3(cs * nd.x - sn * nd.z, nd.y, sn * nd.x + cs * nd.z);
  vec3 nv = normalize(nw2 * uViewRot);
  float rough = clamp(vCol.a + (m.x - 0.5) * 0.4 * fade, 0.08, 1.0);
  vec3 alb = vCol.rgb * mix(1.0, 0.84 + 0.32 * m.y, fade);
  o0 = vec4(alb, rough);
  o1 = vec4(nv, mix(1.0, 0.55 + 0.45 * m.y, fade));
  o2 = vec4(vVel, -p.z, vAux.w + 1.0 + uLayer * 0.3);   // integer part: component + 1, fraction: detail layer
}
`;

export const SHADOW_FRAG = /* glsl */`
precision highp float;
uniform mat4 uProj;
flat in vec3 vCenter;
flat in float vRad;
in vec2 vOff;
out vec4 o;
void main(){
  float d2 = dot(vOff, vOff);
  if (d2 > 1.0) discard;
  float z = vCenter.z + vRad * sqrt(1.0 - d2);
  gl_FragDepth = 0.5 * (uProj[2][2] * z + uProj[3][2]) + 0.5;
  o = vec4(0.0);
}
`;

// ---------- deferred lighting ----------
export const LIGHT_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
#define texture2D texture
in vec2 vUv;
out vec4 o;
uniform sampler2D tG0, tG1, tG2, tShadow, envMap;
uniform mat4 uProj, uViewInv, uLightVP;
uniform vec3 uLightV, uLightW, uSun;
uniform vec4 uShadow;      // texel (uv), world size of a texel, depth bias, enabled
uniform vec4 uAo;          // strength, small radius factor, large radius factor, contact shadow length factor
uniform vec4 uFog;         // start, scale, amount, background intensity
uniform float uFrame, uEnvInt, uRt;
uniform sampler2D tRtA, tRtB;   // ray-traced: (diffuse radiance, sun visibility), (reflection radiance, depth)
#include <cube_uv_reflection_fragment>

const float PI = 3.14159265;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 proj(vec3 p){ return (vec2(uProj[0][0] * p.x, uProj[1][1] * p.y) / (-p.z) - vec2(uProj[2][0], uProj[2][1])) * 0.5 + 0.5; }
float depthAt(vec2 uv){ float d = texture(tG2, uv).z; return d > 0.0 ? d : 1e9; }
vec2 envBRDF(float r, float nv){
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022); const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 rr = r * c0 + c1; float a = min(rr.x * rr.x, exp2(-9.28 * nv)) * rr.x + rr.y;
  return vec2(-1.04, 1.04) * a + rr.zw;
}
void main(){
  vec4 g2 = texture(tG2, vUv);
  float depth = g2.z;
  vec2 ndc = vUv * 2.0 - 1.0 + vec2(uProj[2][0], uProj[2][1]);
  vec3 ray = vec3(ndc / vec2(uProj[0][0], uProj[1][1]), -1.0);
  vec3 wdir = normalize(mat3(uViewInv) * ray);
  vec3 bg = textureCubeUV(envMap, wdir, 0.42).rgb * uFog.w;
  if (depth <= 0.0) { o = vec4(bg, 1.0); return; }
  vec4 g0 = texture(tG0, vUv), g1 = texture(tG1, vUv);
  vec3 P = ray * depth;
  vec3 N = normalize(g1.xyz);
  vec3 V = normalize(-P);
  vec3 alb = pow(g0.rgb, vec3(2.2));
  float rough = g0.a;
  float n1 = ign(gl_FragCoord.xy + 5.588238 * mod(uFrame, 64.0));
  float n2 = ign(gl_FragCoord.yx * 1.3 + 11.37 * mod(uFrame, 64.0));

  // ambient occlusion at two scales, both proportional to view depth so it works at every zoom
  vec3 T = normalize(cross(N, abs(N.x) > 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 B = cross(N, T);
  float occ = 0.0;
  const int NS = 12;
  for (int i = 0; i < NS; i++) {
    float u = (float(i) + n2) / float(NS);
    float a = (float(i) + n1) * 2.3999632;
    float sr = sqrt(1.0 - u);
    vec3 h = T * (cos(a) * sr) + B * (sin(a) * sr) + N * sqrt(u);
    float rad = ((i & 1) == 0 ? uAo.y : uAo.z) * depth * (0.35 + 0.65 * fract(float(i) * 0.618 + n1));
    vec3 sp = P + N * (0.002 * depth) + h * rad;
    float sd = depthAt(proj(sp));
    float diff = -sp.z - sd;
    occ += step(0.02 * rad, diff) * (1.0 - smoothstep(rad, rad * 3.0, diff));
  }
  float ao = pow(clamp(1.0 - occ / float(NS), 0.0, 1.0), uAo.x) * g1.a;
  vec3 aoMB = max(vec3(ao), ((ao * (2.0404 * alb - 0.3324) + (-4.7951 * alb + 0.6417)) * ao + (2.7552 * alb + 0.6903)) * ao);

  // ray-traced terms arrive at reduced resolution, already denoised: depth-aware bilinear upsample
  vec4 rtA = vec4(0.0, 0.0, 0.0, 1.0); vec3 rtR = vec3(0.0);
  if (uRt > 0.5) {
    vec2 hp = gl_FragCoord.xy / float(RT_DIV) - 0.5, hf = fract(hp);
    ivec2 hb = ivec2(floor(hp)), hmax = textureSize(tRtB, 0) - 1;
    vec4 sa = vec4(0.0); vec3 sb = vec3(0.0); float ws = 0.0;
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      ivec2 q = clamp(hb + ivec2(i, j), ivec2(0), hmax);
      vec4 b = texelFetch(tRtB, q, 0);
      float rel = 30.0 * abs(b.a - depth) / depth;
      float w = (i == 0 ? 1.0 - hf.x : hf.x) * (j == 0 ? 1.0 - hf.y : hf.y) / (1.0 + rel * rel) + 1e-6;
      sa += texelFetch(tRtA, q, 0) * w; sb += b.rgb * w; ws += w;
    }
    rtA = sa / ws; rtR = sb / ws;
  }

  // key light: ray-traced or shadow-mapped visibility, plus screen-space contact shadows
  float nl = max(dot(N, uLightV), 0.0);
  float sh = 1.0;
  if (nl > 0.0) {
    if (uRt > 1.5) sh = rtA.a;
    else if (uShadow.w > 0.5) {
      vec3 wp = (uViewInv * vec4(P, 1.0)).xyz;
      vec3 wn = mat3(uViewInv) * N;
      vec4 lc = uLightVP * vec4(wp + wn * uShadow.y * 2.5 + uLightW * uShadow.y * 1.5, 1.0);
      vec3 sc = lc.xyz * 0.5 + 0.5;
      if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) {
        float s = 0.0, ra = n1 * 6.2832;
        for (int i = 0; i < 8; i++) {
          float rr = sqrt((float(i) + 0.5) / 8.0) * 2.6, aa = ra + float(i) * 2.3999632;
          s += step(sc.z - uShadow.z, texture(tShadow, sc.xy + vec2(cos(aa), sin(aa)) * rr * uShadow.x).r);
        }
        sh = s / 8.0;
      }
    }
    if (uAo.w > 0.0 && sh > 0.0) {
      float len = uAo.w * depth; vec3 st = uLightV * len / 10.0;
      vec3 sp = P + N * (0.004 * depth) + st * n2;
      float cs = 1.0;
      for (int i = 0; i < 10; i++) {
        sp += st;
        float dz = -sp.z - depthAt(proj(sp));
        if (dz > 0.0005 * depth && dz < len * 1.5) { cs = float(i) / 10.0 * 0.35; break; }
      }
      sh *= cs;
    }
  }
  vec3 H = normalize(V + uLightV);
  float nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float al = rough * rough, a2 = al * al;
  float D = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  float Vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  float F = 0.04 + 0.96 * pow(1.0 - vh, 5.0);
  vec3 direct = (alb / PI * (1.0 - F) + D * Vis * F) * uSun * nl * sh;

  // image-based lighting from the prefiltered HDR environment
  vec3 Nw = mat3(uViewInv) * N;
  vec3 Rw = mat3(uViewInv) * reflect(-V, N);
  vec3 irr = textureCubeUV(envMap, Nw, 1.0).rgb * PI;
  vec3 rad = textureCubeUV(envMap, Rw, rough).rgb;
  vec2 eb = envBRDF(rough, nv);
  float so = clamp(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao, 0.0, 1.0);
  vec3 ibl = (alb / PI * irr * aoMB + rad * (0.04 * eb.x + eb.y) * so) * uEnvInt;
  // with ray tracing, traced rays replace the environment lookups; screen-space AO only adds sub-bead contact detail
  if (uRt > 0.5) ibl = alb * rtA.rgb * aoMB + rtR * (0.04 * eb.x + eb.y) * mix(so, 1.0, 0.5);

  vec3 c = direct + ibl;
  float f = 1.0 - exp(-max(depth - uFog.x, 0.0) / uFog.y);
  c = mix(c, bg, f * uFog.z);
  o = vec4(c, 1.0);
}
`;

// ---------- temporal anti-aliasing ----------
export const TAA_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tCur, tHist, tG2;
uniform vec2 uTexel;
uniform float uBlend;
vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-4); }
vec3 histCR(vec2 uv){
  vec2 sp = uv / uTexel, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, o12 = w2 / w12;
  vec2 t0 = (tc - 1.0) * uTexel, t3 = (tc + 2.0) * uTexel, t12 = (tc + o12) * uTexel;
  vec3 r = tm(texture(tHist, vec2(t12.x, t0.y)).rgb) * w12.x * w0.y
         + tm(texture(tHist, vec2(t0.x, t12.y)).rgb) * w0.x * w12.y
         + tm(texture(tHist, vec2(t12.x, t12.y)).rgb) * w12.x * w12.y
         + tm(texture(tHist, vec2(t3.x, t12.y)).rgb) * w3.x * w12.y
         + tm(texture(tHist, vec2(t12.x, t3.y)).rgb) * w12.x * w3.y;
  float ws = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(r / ws, 0.0);
}
void main(){
  vec2 best = vUv; float bd = 1e9;
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), cur = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
    float d = texture(tG2, uv).z; if (d <= 0.0) d = 1e8;
    if (d < bd) { bd = d; best = uv; }
    vec3 c = tm(texture(tCur, uv).rgb);
    m1 += c; m2 += c * c;
    if (x == 0 && y == 0) cur = c;
  }
  vec2 vel = texture(tG2, best).xy;
  vec2 huv = vUv - vel;
  m1 /= 9.0; vec3 sig = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec3 lo = m1 - 1.25 * sig, hi = m1 + 1.25 * sig;
  float w = uBlend;
  vec3 hist = cur;
  if (huv.x < 0.0 || huv.x > 1.0 || huv.y < 0.0 || huv.y > 1.0) w = 1.0;
  else hist = clamp(histCR(huv), lo, hi);
  w = clamp(w + length(vel / uTexel) * 0.004, 0.0, 1.0);
  o = vec4(itm(mix(hist, cur, w)), 1.0);
}
`;

// ---------- depth of field ----------
export const DOF_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tColor, tG2;
uniform vec2 uTexel;
uniform vec3 uDof;   // focus distance, aperture (px), frame
float coc(float z){ return z <= 0.0 ? uDof.y : min(uDof.y, uDof.y * 1.6 * abs(z - uDof.x) / z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float cz = texture(tG2, vUv).z; float cd = cz <= 0.0 ? 1e9 : cz;
  float cc = coc(cz);
  vec3 sum = texture(tColor, vUv).rgb; float wsum = 1.0;
  float rot = ign(gl_FragCoord.xy + 3.1 * mod(uDof.z, 32.0)) * 6.2832;
  const int NS = 20;
  for (int i = 0; i < NS; i++) {
    float r = sqrt((float(i) + 0.5) / float(NS)) * uDof.y;
    float a = rot + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
    float sz = texture(tG2, uv).z; float sd = sz <= 0.0 ? 1e9 : sz;
    float sc = coc(sz);
    if (sd > cd) sc = min(sc, cc);
    float w = smoothstep(r - 1.0, r + 1.0, sc);
    sum += texture(tColor, uv).rgb * w; wsum += w;
  }
  o = vec4(sum / wsum, 1.0);
}
`;

// ---------- motion blur ----------
export const MB_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tColor, tG2;
uniform vec2 uTexel;
uniform vec2 uMb;   // shutter scale, frame
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  vec4 g = texture(tG2, vUv);
  vec2 v = g.xy; float cd = g.z <= 0.0 ? 1e9 : g.z;
  for (int i = 0; i < 4; i++) {
    vec2 off = vec2((i & 1) == 0 ? -2.0 : 2.0, i < 2 ? -2.0 : 2.0) * uTexel;
    vec4 s = texture(tG2, vUv + off);
    if (s.z > 0.0 && s.z < cd && dot(s.xy, s.xy) > dot(v, v)) v = s.xy;
  }
  v *= uMb.x;
  float px = length(v / uTexel);
  vec3 c = texture(tColor, vUv).rgb;
  if (px < 0.75) { o = vec4(c, 1.0); return; }
  if (px > 40.0) v *= 40.0 / px;
  float j = ign(gl_FragCoord.xy + 7.3 * mod(uMb.y, 32.0)) - 0.5;
  vec3 sum = c; float ws = 1.0;
  const int NS = 9;
  for (int i = 0; i < NS; i++) {
    float t = (float(i) + 0.5 + j) / float(NS) - 0.5;
    vec2 uv = vUv + v * t;
    vec4 s = texture(tG2, uv);
    float sd = s.z <= 0.0 ? 1e9 : s.z;
    float w = (sd >= cd * 0.97 || dot(s.xy, s.xy) * uMb.x * uMb.x > 0.25 * dot(v, v)) ? 1.0 : 0.0;
    sum += texture(tColor, uv).rgb * w; ws += w;
  }
  o = vec4(sum / ws, 1.0);
}
`;

// ---------- bloom ----------
export const DOWN_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tColor;
uniform vec2 uTexel;
uniform float uKaris;
vec3 s(vec2 d){ return texture(tColor, vUv + d * uTexel).rgb; }
float kw(vec3 c){ return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))); }
void main(){
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 r;
  if (uKaris > 0.5) {
    vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
    float w0 = kw(g0), w1 = kw(g1), w2 = kw(g2), w3 = kw(g3), w4 = kw(g4);
    r = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3) * 0.125 + g4 * w4 * 0.5;
    r /= (w0 + w1 + w2 + w3) * 0.125 + w4 * 0.5;
  } else {
    r = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  o = vec4(max(r, 0.0), 1.0);
}
`;

export const UP_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tColor, tHi;
uniform vec2 uTexel;
uniform float uMix;
vec3 s(vec2 d){ return texture(tColor, vUv + d * uTexel).rgb; }
void main(){
  vec3 r = s(vec2(0)) * 4.0 + (s(vec2(-1, 0)) + s(vec2(1, 0)) + s(vec2(0, -1)) + s(vec2(0, 1))) * 2.0
         + s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1));
  o = vec4(mix(texture(tHi, vUv).rgb, r / 16.0, uMix), 1.0);
}
`;

// ---------- final grade ----------
export const FINAL_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform sampler2D tColor, tBloom;
uniform vec2 uTexel;
uniform vec4 uGrade;   // exposure, bloom mix, sharpen, frame
uniform vec3 uLens;    // chromatic aberration, vignette, grain
vec3 aces(vec3 c){
  const mat3 mi = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 mo = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = mi * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mo * c, 0.0, 1.0);
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 cc = vUv - 0.5; float r2 = dot(cc, cc);
  vec2 ca = cc * r2 * uLens.x;
  vec3 c = vec3(texture(tColor, vUv + ca).r, texture(tColor, vUv).g, texture(tColor, vUv - ca).b);
  vec3 nb = (texture(tColor, vUv + vec2(uTexel.x, 0.0)).rgb + texture(tColor, vUv - vec2(uTexel.x, 0.0)).rgb
           + texture(tColor, vUv + vec2(0.0, uTexel.y)).rgb + texture(tColor, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
  vec3 ctr = texture(tColor, vUv).rgb;
  c += clamp((ctr - nb) * uGrade.z, -0.25 * ctr - 0.02, 0.5 * ctr + 0.02);
  c = mix(max(c, 0.0), texture(tBloom, vUv).rgb, uGrade.y);
  c *= uGrade.x * (1.0 - uLens.y * smoothstep(0.08, 0.6, r2));
  c = aces(c * 1.05);
  c = pow(c, vec3(1.0 / 2.2));
  float g = hash(gl_FragCoord.xy + mod(uGrade.w, 61.0) * 17.0) - 0.5;
  c += g * (uLens.z * (1.0 - 0.6 * dot(c, vec3(0.333))) + 1.0 / 255.0);
  o = vec4(c, 1.0);
}
`;

export const PICK_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
out vec4 o;
uniform sampler2D tG2;
uniform vec2 uUv;
void main(){ vec4 g = texture(tG2, uUv); o = vec4(g.z, g.w, 0.0, 1.0); }
`;

// ---------- hybrid ray tracing ----------
// Primary visibility comes from the G-buffer. From each surface point this pass traces real rays through
// the sphere BVHs: cosine-weighted diffuse bounces (sky visibility, ambient occlusion and colour bleeding),
// glossy reflections and, when asked, rays towards the key light for soft shadows.

// Which kind of ray a pixel traces this frame. mode 0: bounce 3/4, reflection 1/4.
// mode 1 (traced shadows): shadow 1/2, bounce 3/8, reflection 1/8.
const RAY_KIND = /* glsl */`
void rayKind(ivec2 pc, int f, float mode, out bool sh, out bool rf){
  int slot = (pc.x + pc.y * 2 + f) & 3;
  sh = mode > 0.5 && (slot & 1) == 0;
  rf = slot == 3 && (mode < 0.5 || ((f >> 2) & 1) == 0);
}
`;

export const RT_FRAG = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;
#define texture2D texture
layout(location = 0) out vec4 oA;   // diffuse radiance, sun visibility
layout(location = 1) out vec4 oB;   // reflection radiance, linear depth
uniform sampler2D tNodes, tSph, tSphCol, tG0, tG1, tG2, envMap;
uniform mat4 uProj, uViewInv;
uniform vec3 uLightW, uSun, uRoots;
uniform vec4 uParams;               // rotor angle, frame, environment intensity, cut plane z
uniform vec4 uComp[NC];
uniform vec2 uStators[NSTAT];
uniform float uGear, uMode;
#include <cube_uv_reflection_fragment>
${RAY_KIND}
const float PI = 3.14159265;
vec3 gN, gAlb;
ivec2 tc(int i){ return ivec2(i & 2047, i >> 11); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 rnd(float k){
  return fract(vec2(ign(gl_FragCoord.xy + k * 13.7), ign(gl_FragCoord.yx * 1.37 + k * 7.3 + 31.0)) + vec2(0.61803399, 0.75487767) * mod(uParams.y, 256.0));
}

// Trace one rigid group in its own frame. pivot and (cs, sn) place the group in the world.
bool traceGroup(vec3 ro, vec3 rd, float tmin, inout float tmax, int root, vec3 pivot, float cs, float sn, bool anyHit){
  vec3 o = ro - pivot; o = vec3(cs * o.x + sn * o.z, o.y, -sn * o.x + cs * o.z);
  vec3 d = vec3(cs * rd.x + sn * rd.z, rd.y, -sn * rd.x + cs * rd.z);
  vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-8);
  int idx = root; bool found = false; vec4 hs = vec4(0.0); vec3 hc = vec3(0.0);
  int stack[32]; int sp = 0;
  for (int it = 0; it < MAXIT; it++) {
    vec4 a = texelFetch(tNodes, tc(idx * 2), 0), b = texelFetch(tNodes, tc(idx * 2 + 1), 0);
    vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv;
    vec3 tn = min(t0, t1), tf = max(t0, t1);
    float en = max(max(tn.x, tn.y), max(tn.z, tmin)), ex = min(min(tf.x, tf.y), min(tf.z, tmax));
    if (en <= ex) {
      if (b.w >= 0.0) {
        int pl = int(b.w), start = pl >> 4, cnt = pl & 15;
        for (int k = 0; k < cnt; k++) {
          vec4 s = texelFetch(tSph, tc(start + k), 0);
          vec3 oc = o - s.xyz; float bq = dot(oc, d), h = bq * bq - dot(oc, oc) + s.w * s.w;
          if (h > 0.0) {
            float t = -bq - sqrt(h);
            if (t > tmin && t < tmax) {
              vec4 cc = texelFetch(tSphCol, tc(start + k), 0);
              float st = uComp[int(cc.a * 255.0 + 0.5)].x;
              if (st > 0.5 && !(st > 1.5 && pivot.z + sn * s.x + cs * s.z > uParams.w)) {
                tmax = t; found = true; hs = s; hc = cc.rgb;
                if (anyHit) return true;
              }
            }
          }
        }
        if (sp == 0) break;
        idx = stack[--sp];
      } else {
        // interior: go to the child the ray reaches first, keep the other for later
        int axis = int(-b.w) - 1, right = int(a.w);
        if (d[axis] < 0.0) { if (sp < 31) stack[sp++] = idx + 1; idx = right; }
        else { if (sp < 31) stack[sp++] = right; idx++; }
      }
    } else {
      if (sp == 0) break;
      idx = stack[--sp];
    }
  }
  if (found) {
    vec3 nl = (o + d * tmax - hs.xyz) / hs.w;
    gN = vec3(cs * nl.x - sn * nl.z, nl.y, sn * nl.x + cs * nl.z);
    gAlb = pow(hc, vec3(2.2));
  }
  return found;
}
bool traceScene(vec3 ro, vec3 rd, float tmin, inout float tmax, bool anyHit){
  bool hit = traceGroup(ro, rd, tmin, tmax, int(uRoots.x), vec3(0.0), 1.0, 0.0, anyHit);
  if (hit && anyHit) return true;
  if (traceGroup(ro, rd, tmin, tmax, int(uRoots.y), vec3(0.0), cos(uParams.x), sin(uParams.x), anyHit)) { hit = true; if (anyHit) return true; }
  float sa = uParams.x * uGear, cs = cos(sa), sn = sin(sa);
  for (int k = 0; k < NSTAT; k++) {
    vec3 c = vec3(uStators[k].x, -2.0, uStators[k].y), oc = ro - c;
    float bq = dot(oc, rd), h = bq * bq - dot(oc, oc) + 49.0;
    if (h > 0.0 && -bq + sqrt(h) > tmin && -bq - sqrt(h) < tmax) {
      if (traceGroup(ro, rd, tmin, tmax, int(uRoots.z), vec3(c.x, 0.0, c.z), cs, sn, anyHit)) { hit = true; if (anyHit) return true; }
    }
  }
  return hit;
}
vec3 envL(vec3 d, float r){ return min(textureCubeUV(envMap, d, r).rgb, vec3(6.0)) * uParams.z; }
void basis(vec3 n, out vec3 t, out vec3 b){ t = normalize(cross(n, abs(n.x) > 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))); b = cross(n, t); }

void main(){
  ivec2 fc = min(ivec2(gl_FragCoord.xy) * RT_DIV + RT_DIV / 2, textureSize(tG2, 0) - 1);
  vec4 g2 = texelFetch(tG2, fc, 0);
  float depth = g2.z;
  if (depth <= 0.0) { oA = vec4(0.0, 0.0, 0.0, 1.0); oB = vec4(0.0); return; }
  vec2 uv = (vec2(fc) + 0.5) / vec2(textureSize(tG2, 0));
  vec2 ndc = uv * 2.0 - 1.0 + vec2(uProj[2][0], uProj[2][1]);
  vec3 Pv = vec3(ndc / vec2(uProj[0][0], uProj[1][1]), -1.0) * depth;
  vec3 P = (uViewInv * vec4(Pv, 1.0)).xyz;
  vec3 N = normalize(mat3(uViewInv) * texelFetch(tG1, fc, 0).xyz);
  vec3 V = normalize(mat3(uViewInv) * (-Pv));
  float rough = texelFetch(tG0, fc, 0).a;
  // Rays see the bead-level model. Where the surface is drawn in finer detail, skip the first stretch
  // so a residue or atom is not shadowed by the bead that stands in for it.
  float fine = step(0.1, fract(g2.w));
  float tmin = mix(0.02, 0.8, fine);
  vec3 ro = P + N * mix(0.01, 0.05, fine);
  vec3 T, B; basis(N, T, B);

  // key light: soft shadow from a small area light
  // One ray per pixel per frame. rayKind() deals the three kinds out in a repeating pattern and the
  // accumulation pass blends only the term that was traced; the values below stand in until then.
  // Bounce rays stop after RANGE nm; light from further away is taken from the environment.
  ivec2 pc = ivec2(gl_FragCoord.xy);
  bool doShadow, doRefl; rayKind(pc, int(uParams.y), uMode, doShadow, doRefl);
  vec3 R = reflect(-V, N);
  float vis = 0.5;
  vec3 Ld = envL(N, 1.0) * 0.6, Lr = envL(R, rough) * 0.6;
  float range = RANGE + depth * 0.1;
  if (doShadow) {
    // key light: soft shadow from a small area light
    vis = 0.0;
    if (dot(N, uLightW) > 0.0) {
      vec2 r = rnd(1.0); vec3 lt, lb; basis(uLightW, lt, lb);
      float rr = sqrt(r.x) * 0.045, ra = r.y * 6.2832;
      vec3 ld = normalize(uLightW + (lt * cos(ra) + lb * sin(ra)) * rr);
      float ts = 260.0;
      vis = traceScene(ro, ld, tmin, ts, true) ? 0.0 : 1.0;
    }
  } else if (!doRefl) {
    vec2 r2 = rnd(2.0);
    float sr = sqrt(r2.x), ph = r2.y * 6.2832;
    vec3 dd = normalize(T * (cos(ph) * sr) + B * (sin(ph) * sr) + N * sqrt(1.0 - r2.x));
    float td = range;
    if (traceScene(ro, dd, tmin, td, false)) {
      // light at the hit: occluded sky plus key light, assumed half shadowed
      Ld = gAlb * (envL(gN, 1.0) * 0.5 + uSun * max(dot(gN, uLightW), 0.0) * 0.45 / PI);
    } else Ld = envL(dd, 0.5);
  } else {
    vec2 r3 = rnd(3.0);
    float a2 = rough * rough, z = r3.x * 2.0 - 1.0, q = sqrt(max(0.0, 1.0 - z * z));
    vec3 rdir = normalize(R + vec3(q * cos(r3.y * 6.2832), q * sin(r3.y * 6.2832), z) * a2 * 0.8);
    if (dot(rdir, N) < 0.02) rdir = R;
    float tr = range * 1.5;
    if (traceScene(ro, rdir, tmin, tr, false)) Lr = gAlb * (envL(gN, 1.0) * 0.5 + uSun * max(dot(gN, uLightW), 0.0) * 0.45 / PI);
    else Lr = envL(rdir, rough);
  }

  oA = vec4(min(Ld, vec3(8.0)), vis);
  oB = vec4(min(Lr, vec3(8.0)), depth);
}
`;

// Temporal accumulation of the ray-traced terms, reprojected with the velocity buffer.
export const RT_ACC_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
uniform sampler2D tCurA, tCurB, tHistA, tHistB, tG2;
uniform vec3 uAcc;   // 1 when history is usable, frame number, ray mode
${RAY_KIND}
void main(){
  ivec2 pc = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(tCurA, pc, 0), b = texelFetch(tCurB, pc, 0);
  ivec2 fc = min(pc * RT_DIV + RT_DIV / 2, textureSize(tG2, 0) - 1);
  vec2 huv = vUv - texelFetch(tG2, fc, 0).xy;
  if (uAcc.x > 0.5 && b.a > 0.0 && huv.x > 0.0 && huv.x < 1.0 && huv.y > 0.0 && huv.y < 1.0) {
    vec4 ha = texture(tHistA, huv), hb = texture(tHistB, huv);
    if (hb.a > 0.0 && abs(hb.a - b.a) < 0.1 * b.a) {
      bool shad, refl; rayKind(pc, int(uAcc.y), uAcc.z, shad, refl);   // same pattern as the tracing pass
      float fast = uAcc.z > 0.5 ? 1.6 : 1.0;                           // fewer samples per term: weigh each more
      a.rgb = (shad || refl) ? ha.rgb : mix(ha.rgb, a.rgb, 0.085 * fast);
      a.a = shad ? mix(ha.a, a.a, 0.14) : ha.a;
      b.rgb = refl ? mix(hb.rgb, b.rgb, 0.22 * fast) : hb.rgb;
    }
  }
  oA = a; oB = b;
}
`;

// Depth-aware 3x3 blur of the accumulated ray-traced terms, at their own low resolution.
export const RT_BLUR_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
uniform sampler2D tA, tB;
void main(){
  ivec2 pc = ivec2(gl_FragCoord.xy), mx = textureSize(tB, 0) - 1;
  vec4 b0 = texelFetch(tB, pc, 0);
  if (b0.a <= 0.0) { oA = vec4(0.0, 0.0, 0.0, 1.0); oB = b0; return; }
  vec4 sa = vec4(0.0); vec3 sb = vec3(0.0); float ws = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = clamp(pc + ivec2(i, j), ivec2(0), mx);
    vec4 b = texelFetch(tB, q, 0);
    float rel = 40.0 * abs(b.a - b0.a) / b0.a;
    float w = float((2 - abs(i)) * (2 - abs(j))) / (1.0 + rel * rel);
    sa += texelFetch(tA, q, 0) * w; sb += b.rgb * w; ws += w;
  }
  oA = sa / ws; oB = vec4(sb / ws, b0.a);
}
`;
