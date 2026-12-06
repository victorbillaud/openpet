export const mochiWgsl = /* wgsl */ `
struct Mochi {
  resolution: vec2f,
  breath: f32,
  eyeOpenness: f32,
  mouthCurve: f32,
  mouthOpenness: f32,
  blush: f32,
  warmth: f32,
  glow: f32,
}

@group(0) @binding(0) var<uniform> mochi: Mochi;

// Provisional: every art value in this block is a first guess, to tune by eye.
// Lengths are in frame units: the canvas's shorter side spans 1, the origin is
// its centre and +y is up. Colours are sRGB.
const BREATH_PIVOT: vec2f = vec2f(0.0, -0.5);
const BREATH_SCALE: f32 = 0.015;
const BREATH_LIFT: f32 = 0.01;
const HEAD_CENTER: vec2f = vec2f(0.0, 0.06);
const HEAD_R: vec2f = vec2f(0.3, 0.27);
const HEAD_DEPTH: f32 = 0.26;
const HEAD_FRONT_SOFT: f32 = 0.006;
const EAR_CENTER: vec2f = vec2f(0.2, 0.29);
const EAR_R: f32 = 0.072;
const EAR_DEPTH: f32 = 0.035;
const EAR_BLEND: f32 = 0.05;
const BODY_CENTER: vec2f = vec2f(0.0, -0.32);
const BODY_R: vec2f = vec2f(0.27, 0.15);
const BODY_FLARE: f32 = 0.2;
const BODY_DEPTH: f32 = 0.24;
const NECK_BLEND: f32 = 0.07;

const EYE_CENTER: vec2f = vec2f(0.11, 0.03);
const EYE_R: vec2f = vec2f(0.046, 0.056);
const LID_HALF: f32 = 0.0055;
const LID_DROP: f32 = 0.55;
const LID_ARC: f32 = 0.008;
const EYE_DARK: vec3f = vec3f(0.1, 0.07, 0.07);
const EYE_GLOSS: vec3f = vec3f(0.34, 0.22, 0.2);
const GLOSS_RANGE: vec2f = vec2f(0.0, 1.0);
const HIGHLIGHT: vec3f = vec3f(1.0, 0.98, 0.94);
const HIGHLIGHT_AT: vec2f = vec2f(-0.34, 0.4);
const HIGHLIGHT_R: f32 = 0.0135;
const HIGHLIGHT_SOFT: f32 = 0.45;
const HIGHLIGHT_FADE: vec2f = vec2f(0.1, 0.35);
const MOUTH_Y: f32 = -0.078;
const MOUTH_HALF_WIDTH: f32 = 0.03;
const MOUTH_BEND: f32 = 0.02;
const MOUTH_LINE_HALF: f32 = 0.004;
const MOUTH_OPEN_DEPTH: f32 = 0.042;
const MOUTH_LINE: vec3f = vec3f(0.38, 0.2, 0.17);
const MOUTH_INSIDE: vec3f = vec3f(0.3, 0.1, 0.1);
const MOUTH_INSIDE_FADE: f32 = 2.0;
const BLUSH: vec3f = vec3f(0.98, 0.56, 0.5);
const BLUSH_CENTER: vec2f = vec2f(0.175, -0.045);
const BLUSH_R: vec2f = vec2f(0.05, 0.028);
const BLUSH_ALPHA: f32 = 0.55;
const FEATURE_SOFT: f32 = 0.0012;

const CREAM: vec3f = vec3f(0.99, 0.94, 0.87);
const PEACH: vec3f = vec3f(1.0, 0.73, 0.6);
const BODY_PEACH: f32 = 0.5;
const EAR_INNER_SHIFT: vec2f = vec2f(0.006, 0.01);
const EAR_INNER_R: f32 = 0.042;
const EAR_INNER_SOFT: f32 = 0.01;
const EAR_INNER_AMOUNT: f32 = 0.7;
const FELT_FREQ: f32 = 90.0;
const FELT_OCTAVES: i32 = 3;
const FELT_TWIST: vec2f = vec2f(0.8, 0.6);
const FELT_SHIFT: vec2f = vec2f(0.37, 0.71);
const FELT_AMOUNT: f32 = 0.07;
const FUZZ_AMP: f32 = 0.005;
const FUZZ_IN: f32 = 0.004;
const FUZZ_OUT: f32 = 0.009;
const DETAIL_FADE_PX: vec2f = vec2f(2.0, 4.0);
const EAR_CREASE: f32 = 0.35;
const CHIN_SHADOW: f32 = 0.45;
const CHIN_SHADOW_W: f32 = 0.06;

const LIGHT_DIR: vec3f = vec3f(-0.55, 0.5, 0.67);
const LIGHT_NEUTRAL: vec3f = vec3f(1.0, 0.98, 0.95);
const LIGHT_GOLDEN: vec3f = vec3f(1.0, 0.9, 0.74);
const KEY: f32 = 0.92;
const GLOW_SWING: f32 = 0.15;
const WRAP: f32 = 0.6;
const SHADOW_TINT: vec3f = vec3f(0.9, 0.68, 0.55);
const SSS_TINT: vec3f = vec3f(1.0, 0.55, 0.42);
const SSS: f32 = 0.12;
const RIM_POWER: f32 = 2.5;
const RIM_WRAP: f32 = 0.25;
const RIM_AMBIENT: f32 = 0.35;
const RIM_WHITEN: f32 = 0.5;
const RIM_STRENGTH: f32 = 0.35;
const RIM_FIBRE: f32 = 0.6;
const BODY_CONTACT: f32 = 0.25;
const BODY_CONTACT_W: f32 = 0.06;

const WALL_TOP: vec3f = vec3f(0.56, 0.48, 0.41);
const WALL_LOW: vec3f = vec3f(0.67, 0.58, 0.49);
const ROOM_BLUR: f32 = 0.02;
const SIDE_BASE: f32 = 0.25;
const SIDE_SPAN: f32 = 0.5;
const WINDOW_Y: f32 = 0.1;
const WINDOW_HALF: vec2f = vec2f(0.15, 0.17);
const WINDOW_FRAME_W: f32 = 0.022;
const WINDOW_FRAME: vec3f = vec3f(0.93, 0.87, 0.78);
const WINDOW_BAR_Y: f32 = 0.06;
const WINDOW_BAR_HALF: f32 = 0.008;
const SKY_LOW: vec3f = vec3f(1.0, 0.96, 0.86);
const SKY_HIGH: vec3f = vec3f(0.8, 0.9, 0.97);
const SPILL_R: f32 = 0.5;
const SPILL: f32 = 0.16;
const SPILL_TINT: vec3f = vec3f(1.0, 0.86, 0.66);
const SHELF_Y: f32 = 0.17;
const SHELF_HALF: vec2f = vec2f(0.2, 0.012);
const SHELF: vec3f = vec3f(0.5, 0.33, 0.23);
const SHELF_SHADOW_OFFSET: vec2f = vec2f(0.015, -0.035);
const SHELF_SHADOW_BLUR: f32 = 0.035;
const SHELF_SHADOW: f32 = 0.2;
const BOOK_X: vec3f = vec3f(-0.14, -0.1, -0.06);
const BOOK_H: vec3f = vec3f(0.07, 0.085, 0.06);
const BOOK_HALF_W: f32 = 0.018;
const BOOK_ROUND: f32 = 0.006;
const BOOK_A: vec3f = vec3f(0.36, 0.6, 0.58);
const BOOK_B: vec3f = vec3f(0.9, 0.68, 0.32);
const BOOK_C: vec3f = vec3f(0.78, 0.42, 0.34);
const POT_X: f32 = 0.09;
const POT_HALF: vec2f = vec2f(0.04, 0.035);
const POT_ROUND: f32 = 0.012;
const POT: vec3f = vec3f(0.8, 0.5, 0.36);
const LEAF_A: vec3f = vec3f(0.09, 0.11, 0.05);
const LEAF_B: vec3f = vec3f(0.05, 0.09, 0.035);
const LEAF_C: vec3f = vec3f(0.13, 0.085, 0.035);
const LEAF: vec3f = vec3f(0.45, 0.62, 0.4);
const VIGNETTE: f32 = 0.22;
const VIGNETTE_RANGE: vec2f = vec2f(0.55, 1.45);
const SHADOW_OFFSET: vec2f = vec2f(0.07, -0.04);
const SHADOW_SOFT: f32 = 0.09;
const SHADOW_STRENGTH: f32 = 0.22;

const TABLE_Y: f32 = -0.36;
const TABLE_BLUR: f32 = 0.006;
const TABLE_BACK: vec3f = vec3f(0.87, 0.71, 0.53);
const TABLE_FRONT: vec3f = vec3f(0.7, 0.52, 0.37);
const CONTACT_AT: vec2f = vec2f(0.03, -0.375);
const CONTACT_R: vec2f = vec2f(0.34, 0.035);
const CONTACT_BLUR: f32 = 0.03;
const CONTACT: f32 = 0.18;
const CUP_BASE: f32 = 0.25;
const CUP_SPAN: f32 = 0.35;
const CUP_Y: f32 = -0.41;
const CUP_HALF: vec2f = vec2f(0.06, 0.075);
const CUP_ROUND: f32 = 0.02;
const CUP_BLUR: f32 = 0.018;
const CUP_LIT: vec3f = vec3f(0.82, 0.9, 0.92);
const CUP_SHADE: vec3f = vec3f(0.58, 0.68, 0.73);
const CUP_SHADOW_OFFSET: vec2f = vec2f(0.08, -0.06);
const CUP_SHADOW_R: vec2f = vec2f(0.09, 0.025);
const CUP_SHADOW_BLUR: f32 = 0.03;
const CUP_SHADOW: f32 = 0.2;

const EPS: f32 = 1e-6;

struct Blend {
  d: f32,
  weight: f32,
}

struct Shape {
  d: f32,
  n: vec3f,
  head: f32,
  occlusion: f32,
}

fn toLinear(c: vec3f) -> vec3f {
  return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
}

fn toSrgb(c: vec3f) -> vec3f {
  let x = clamp(c, vec3f(0.0), vec3f(1.0));
  return select(1.055 * pow(x, vec3f(1.0 / 2.4)) - 0.055, 12.92 * x, x <= vec3f(0.0031308));
}

fn pcg(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}

fn hash21(c: vec2i) -> f32 {
  return f32(pcg(bitcast<u32>(c.x) + pcg(bitcast<u32>(c.y)))) / 4294967296.0;
}

fn valueNoise(x: vec2f) -> f32 {
  let cell = floor(x);
  let f = x - cell;
  let u = f * f * (3.0 - 2.0 * f);
  let i = vec2i(cell);
  let a = hash21(i);
  let b = hash21(i + vec2i(1, 0));
  let c = hash21(i + vec2i(0, 1));
  let d = hash21(i + vec2i(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn felt(x: vec2f, pixel: f32) -> f32 {
  var q = x * FELT_FREQ;
  var period = 1.0 / FELT_FREQ;
  var amp = 1.0;
  var sum = 0.0;
  var total = 0.0;
  for (var i = 0; i < FELT_OCTAVES; i++) {
    let fade = smoothstep(DETAIL_FADE_PX.x * pixel, DETAIL_FADE_PX.y * pixel, period);
    sum += amp * mix(0.5, valueNoise(q), fade);
    total += amp;
    q = vec2f(FELT_TWIST.x * q.x - FELT_TWIST.y * q.y, FELT_TWIST.y * q.x + FELT_TWIST.x * q.y) * 2.0
      + FELT_SHIFT;
    period *= 0.5;
    amp *= 0.5;
  }
  return sum / total;
}

fn smin(a: f32, b: f32, k: f32) -> Blend {
  let weight = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return Blend(mix(b, a, weight) - k * weight * (1.0 - weight), weight);
}

fn ellipseDist(q: vec2f, r: vec2f) -> f32 {
  let k0 = length(q / r);
  let k1 = length(q / (r * r));
  return select(k0 * (k0 - 1.0) / max(k1, EPS), -min(r.x, r.y), k1 < EPS);
}

fn boxDist(q: vec2f, half: vec2f, corner: f32) -> f32 {
  let d = abs(q) - half + corner;
  return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - corner;
}

fn cover(d: f32, blur: f32) -> f32 {
  return 1.0 - smoothstep(-blur, blur, d);
}

fn ellipsoidNormal(q: vec2f, r: vec3f) -> vec3f {
  let e = q / r.xy;
  let z = sqrt(max(1.0 - dot(e, e), 0.0));
  return normalize(vec3f(e / r.xy, z / r.z));
}

// The head is in front of the body, so the neck blend shapes only the silhouette.
fn creature(c: vec2f, lift: f32, pixel: f32) -> Shape {
  let hq = c - vec2f(0.0, lift);
  let side = select(-1.0, 1.0, hq.x >= 0.0);
  let qh = hq - HEAD_CENTER;
  let qe = vec2f(abs(hq.x), hq.y) - EAR_CENTER;
  let top = smin(length(qe) - EAR_R, ellipseDist(qh, HEAD_R), EAR_BLEND);
  let qb = c - BODY_CENTER;
  let bodyR = vec2f(BODY_R.x + BODY_FLARE * max(-qb.y, 0.0), BODY_R.y);
  let qbc = vec2f(qb.x, max(qb.y, 0.0));
  let whole = smin(top.d, ellipseDist(qbc, bodyR), NECK_BLEND);
  let soft = max(HEAD_FRONT_SOFT, pixel);
  let head = 1.0 - smoothstep(-soft, soft, top.d);
  let nEar = ellipsoidNormal(qe, vec3f(EAR_R, EAR_R, EAR_DEPTH)) * vec3f(side, 1.0, 1.0);
  let nTop = mix(ellipsoidNormal(qh, vec3f(HEAD_R, HEAD_DEPTH)), nEar, top.weight);
  let n = mix(ellipsoidNormal(qbc, vec3f(bodyR, BODY_DEPTH)), nTop, head);
  let chin = (1.0 - head) * (1.0 - smoothstep(0.0, CHIN_SHADOW_W, top.d));
  let crease = 4.0 * top.weight * (1.0 - top.weight);
  return Shape(
    whole.d,
    normalize(vec3f(n.xy, max(n.z, EPS))),
    head,
    (1.0 - CHIN_SHADOW * chin) * (1.0 - EAR_CREASE * crease)
  );
}

fn plush(shape: Shape, hq: vec2f, fibre: f32, key: vec3f) -> vec3f {
  let mq = vec2f(abs(hq.x), hq.y);
  let peach = toLinear(PEACH);
  var albedo = mix(toLinear(CREAM), peach, BODY_PEACH * (1.0 - shape.head));
  let earInner = length(mq - EAR_CENTER - EAR_INNER_SHIFT);
  albedo = mix(albedo, peach, EAR_INNER_AMOUNT
    * (1.0 - smoothstep(EAR_INNER_R - EAR_INNER_SOFT, EAR_INNER_R + EAR_INNER_SOFT, earInner)));
  let blush = clamp(mochi.blush, 0.0, 1.0) * BLUSH_ALPHA
    * (1.0 - smoothstep(0.0, 1.0, length((mq - BLUSH_CENTER) / BLUSH_R)));
  albedo = mix(albedo, toLinear(BLUSH), blush);
  albedo *= 1.0 + FELT_AMOUNT * (fibre * 2.0 - 1.0);

  let ndl = dot(shape.n, normalize(LIGHT_DIR));
  let diffuse = clamp((ndl + WRAP) / (1.0 + WRAP), 0.0, 1.0);
  var color = albedo * mix(toLinear(SHADOW_TINT), key, diffuse) * shape.occlusion;
  // Felt scatters warm light near the terminator.
  color += albedo * toLinear(SSS_TINT) * SSS * 4.0 * diffuse * (1.0 - diffuse);
  // Flock catches light at grazing angles, on the shadow side too.
  let rim = pow(max(1.0 - shape.n.z, 0.0), RIM_POWER)
    * mix(RIM_AMBIENT, 1.0, clamp(ndl + RIM_WRAP, 0.0, 1.0));
  return color + mix(albedo, vec3f(1.0), RIM_WHITEN) * key * RIM_STRENGTH * rim
    * (1.0 + RIM_FIBRE * (fibre * 2.0 - 1.0));
}

fn face(skin: vec3f, hq: vec2f, pixel: f32, tint: vec3f) -> vec3f {
  let w = max(FEATURE_SOFT, 0.5 * pixel);
  let side = select(-1.0, 1.0, hq.x >= 0.0);
  let mq = vec2f(abs(hq.x), hq.y);

  let open = clamp(mochi.eyeOpenness, 0.0, 1.0);
  let ry = mix(LID_HALF, EYE_R.y, open);
  let eyeY = EYE_CENTER.y - (EYE_R.y - ry) * LID_DROP;
  let qe = mq - vec2f(EYE_CENTER.x, eyeY);
  let across = qe.x / EYE_R.x;
  let qEye = vec2f(qe.x, qe.y - (1.0 - open) * LID_ARC * across * across);
  let eye = 1.0 - smoothstep(-w, w, ellipseDist(qEye, vec2f(EYE_R.x, ry)));
  let gloss = smoothstep(GLOSS_RANGE.x, GLOSS_RANGE.y, -qEye.y / ry);
  var color = mix(skin, mix(toLinear(EYE_DARK), toLinear(EYE_GLOSS), gloss) * tint, eye);

  // side keeps both highlights toward the light.
  let spot = vec2f(EYE_CENTER.x + side * HIGHLIGHT_AT.x * EYE_R.x, eyeY + HIGHLIGHT_AT.y * ry);
  let edge = max(HIGHLIGHT_R * HIGHLIGHT_SOFT, pixel);
  let shine = (1.0 - smoothstep(HIGHLIGHT_R - edge, HIGHLIGHT_R, length(mq - spot)))
    * eye * smoothstep(HIGHLIGHT_FADE.x, HIGHLIGHT_FADE.y, open);
  color = mix(color, toLinear(HIGHLIGHT) * tint, shine);

  let curve = clamp(mochi.mouthCurve, -1.0, 1.0);
  let depth = MOUTH_OPEN_DEPTH * clamp(mochi.mouthOpenness, 0.0, 1.0);
  let t = min(mq.x, MOUTH_HALF_WIDTH) / MOUTH_HALF_WIDTH;
  let lipY = MOUTH_Y + MOUTH_BEND * curve * t * t;
  let jawY = lipY - depth * (1.0 - t * t);
  let lipSlope = 2.0 * MOUTH_BEND * curve * t / MOUTH_HALF_WIDTH;
  let jawSlope = lipSlope + 2.0 * depth * t / MOUTH_HALF_WIDTH;
  let dy = max(
    (mq.y - lipY) / sqrt(1.0 + lipSlope * lipSlope),
    (jawY - mq.y) / sqrt(1.0 + jawSlope * jawSlope)
  );
  let dx = mq.x - MOUTH_HALF_WIDTH;
  let dMouth = length(max(vec2f(dx, dy), vec2f(0.0))) + min(max(dx, dy), 0.0) - MOUTH_LINE_HALF;
  let mouth = 1.0 - smoothstep(-w, w, dMouth);
  let inside = smoothstep(MOUTH_LINE_HALF, MOUTH_INSIDE_FADE * MOUTH_LINE_HALF, -dMouth);
  return mix(color, mix(toLinear(MOUTH_LINE), toLinear(MOUTH_INSIDE), inside) * tint, mouth);
}

// Everything behind the creature is out of focus: ROOM_BLUR softens each edge.
fn room(p: vec2f, halfFrame: vec2f, tint: vec3f, glow: f32) -> vec3f {
  var color = mix(toLinear(WALL_LOW), toLinear(WALL_TOP), smoothstep(-halfFrame.y, halfFrame.y, p.y));
  let side = SIDE_BASE + SIDE_SPAN * halfFrame.x;

  let qw = p - vec2f(-side, WINDOW_Y);
  let toSpill = qw / SPILL_R;
  color += tint * toLinear(SPILL_TINT) * SPILL * glow * exp(-dot(toSpill, toSpill));
  let arch = min(boxDist(qw, WINDOW_HALF, 0.0), length(qw - vec2f(0.0, WINDOW_HALF.y)) - WINDOW_HALF.x);
  let sash = toLinear(WINDOW_FRAME);
  color = mix(color, sash, cover(arch - WINDOW_FRAME_W, ROOM_BLUR));
  let sky = mix(toLinear(SKY_LOW), toLinear(SKY_HIGH),
    smoothstep(-WINDOW_HALF.y, WINDOW_HALF.y + WINDOW_HALF.x, qw.y));
  let bars = cover(min(abs(qw.x), abs(qw.y - WINDOW_BAR_Y)) - WINDOW_BAR_HALF, ROOM_BLUR);
  color = mix(color, mix(sky * glow, sash, bars), cover(arch, ROOM_BLUR));

  let qs = p - vec2f(side, SHELF_Y);
  color *= 1.0 - SHELF_SHADOW * cover(boxDist(qs - SHELF_SHADOW_OFFSET, SHELF_HALF, 0.0), SHELF_SHADOW_BLUR);
  let qo = qs - vec2f(0.0, SHELF_HALF.y);
  let book = vec2f(BOOK_HALF_W, 0.0);
  color = mix(color, toLinear(BOOK_A),
    cover(boxDist(qo - vec2f(BOOK_X.x, BOOK_H.x), book + vec2f(0.0, BOOK_H.x), BOOK_ROUND), ROOM_BLUR));
  color = mix(color, toLinear(BOOK_B),
    cover(boxDist(qo - vec2f(BOOK_X.y, BOOK_H.y), book + vec2f(0.0, BOOK_H.y), BOOK_ROUND), ROOM_BLUR));
  color = mix(color, toLinear(BOOK_C),
    cover(boxDist(qo - vec2f(BOOK_X.z, BOOK_H.z), book + vec2f(0.0, BOOK_H.z), BOOK_ROUND), ROOM_BLUR));
  let leaves = min(length(qo - LEAF_A.xy) - LEAF_A.z,
    min(length(qo - LEAF_B.xy) - LEAF_B.z, length(qo - LEAF_C.xy) - LEAF_C.z));
  color = mix(color, toLinear(LEAF), cover(leaves, ROOM_BLUR));
  color = mix(color, toLinear(POT),
    cover(boxDist(qo - vec2f(POT_X, POT_HALF.y), POT_HALF, POT_ROUND), ROOM_BLUR));
  color = mix(color, toLinear(SHELF), cover(boxDist(qs, SHELF_HALF, 0.0), ROOM_BLUR));

  let corner = length(p / halfFrame);
  return color * (1.0 - VIGNETTE * smoothstep(VIGNETTE_RANGE.x, VIGNETTE_RANGE.y, corner));
}

// The table and the cup are in front of the creature, the cup out of focus.
fn tabletop(behind: vec3f, p: vec2f, halfFrame: vec2f, pixel: f32, key: vec3f) -> vec3f {
  let cupAt = vec2f(CUP_BASE + CUP_SPAN * halfFrame.x, CUP_Y);
  let wood = mix(toLinear(TABLE_FRONT), toLinear(TABLE_BACK), smoothstep(-halfFrame.y, TABLE_Y, p.y))
    * (1.0 - CONTACT * cover(ellipseDist(p - CONTACT_AT, CONTACT_R), CONTACT_BLUR))
    * (1.0 - CUP_SHADOW * cover(ellipseDist(p - cupAt - CUP_SHADOW_OFFSET, CUP_SHADOW_R), CUP_SHADOW_BLUR));
  let scene = mix(behind, wood * key, cover(p.y - TABLE_Y, max(TABLE_BLUR, pixel)));
  let qc = p - cupAt;
  let cup = mix(toLinear(CUP_LIT), toLinear(CUP_SHADE), smoothstep(-CUP_HALF.x, CUP_HALF.x, qc.x));
  return mix(scene, cup * key, cover(boxDist(qc, CUP_HALF, CUP_ROUND), CUP_BLUR));
}

// The creature is drawn in its own coordinates c, with breath undone, so its
// felt and fuzz move with it instead of swimming.
@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let res = max(mochi.resolution, vec2f(1.0));
  let size = min(res.x, res.y);
  let px = 1.0 / size;
  let halfFrame = 0.5 * res / size;
  let p = vec2f(uv.x - 0.5, 0.5 - uv.y) * 2.0 * halfFrame;

  let breath = clamp(mochi.breath, 0.0, 2.0);
  let scale = 1.0 + BREATH_SCALE * breath;
  let lift = BREATH_LIFT * breath;
  let c = (p - BREATH_PIVOT) / scale + BREATH_PIVOT;
  let cpx = px / scale;
  let shape = creature(c, lift, cpx);

  let fuzzIn = max(FUZZ_IN, cpx);
  let fuzzOut = max(FUZZ_OUT, cpx);
  var fibre = 0.5;
  var alpha = 0.0;
  if (shape.d < fuzzOut + FUZZ_AMP) {
    fibre = felt(c - vec2f(0.0, lift * shape.head), cpx);
    alpha = 1.0 - smoothstep(-fuzzIn, fuzzOut, shape.d + FUZZ_AMP * (fibre * 2.0 - 1.0));
  }

  let glow = mix(1.0 - GLOW_SWING, 1.0 + GLOW_SWING, clamp(mochi.glow, 0.0, 1.0));
  let tint = mix(toLinear(LIGHT_NEUTRAL), toLinear(LIGHT_GOLDEN), clamp(mochi.warmth, 0.0, 1.0));

  let hq = c - vec2f(0.0, lift);
  let hidden = p.y < TABLE_Y - max(TABLE_BLUR, px);
  var color = vec3f(0.0);
  if (alpha < 1.0 && !hidden) {
    let shadow = cover(ellipseDist(hq - HEAD_CENTER - SHADOW_OFFSET, HEAD_R), SHADOW_SOFT);
    color = room(p, halfFrame, tint, glow) * (1.0 - SHADOW_STRENGTH * shadow);
  }
  if (alpha > 0.0 && !hidden) {
    let skin = plush(shape, hq, fibre, tint * KEY * glow);
    let contact = 1.0 - BODY_CONTACT * (1.0 - smoothstep(0.0, BODY_CONTACT_W, p.y - TABLE_Y));
    color = mix(color, face(skin, hq, cpx, tint) * contact, alpha);
  }
  color = tabletop(color, p, halfFrame, px, tint * glow);

  let pixel = vec2u(uv * res);
  let dither = (f32(pcg(pixel.x + pcg(pixel.y))) / 4294967296.0 - 0.5) / 255.0;
  return vec4f(toSrgb(color) + dither, 1.0);
}
`
