// Scene units: the target's shorter side spans -1 to 1, +y up, and an
// orthographic camera looks down -z.

struct Pose {
  lidUpper: f32,    // 0 open, 1 closed. The share of the eye the lids hide
  lidLower: f32,    // 0 rest, 1 the lower lid's rise at a full smile
  cheekLift: f32,   // 0 rest, 1 the cheeks' lift at a full smile
  mouthCorner: f32, // -1 frown, 0 rest, 1 smile
  mouthDip: f32,    // 1 the "w"'s middle dip, 0 one single arc
  mouthOpen: f32,   // 0 closed, 1 fully open
  breathRise: f32,  // scene units
  breathSwell: f32, // added scale
  pupil: vec2f,     // iris offset inside the eye, +x viewer's right, +y up
  headYaw: f32,     // radians, + turns the head to the viewer's right
  headPitch: f32,   // radians, + turns the head up
}

@group(0) @binding(0) var<uniform> pose: Pose;
@group(0) @binding(1) var garden: texture_2d<f32>;

// Provisional, from the reference image: the shapes. Mirrored parts give the
// side at +x.
const HEAD = vec3f(0.0, -0.03, 0.0);
const HEAD_RADII = vec3f(0.6, 0.57, 0.52);
const CHEEK = vec3f(0.27, -0.2, 0.23);
const CHEEK_RADIUS = 0.2;
const CHEEK_BLEND = 0.1;
const EAR_BASE = vec3f(0.38, 0.45, -0.12);
const EAR_TIP = vec3f(0.39, 0.745, -0.14);
const EAR_RADII = vec2f(0.18, 0.07);
const EAR_THINNING = 1.8;
const EAR_BLEND = 0.02;
const EAR_INNER_SHIFT = vec4f(0.005, 0.02, -0.005, -0.05); // base, tip
const EAR_INNER_RADII = vec2f(0.055, 0.04); // inset at the base, tip radius
const EAR_INNER_SOFTNESS = 0.01;
const NECK = vec3f(0.0, -0.45, 0.0);
const TORSO_TOP = vec3f(0.0, -0.45, -0.12);
const TORSO_BOTTOM = vec3f(0.0, -1.2, -0.04);
const TORSO_RADII = vec2f(0.2, 0.34);
const LEG_TOP = vec3f(0.18, -0.66, 0.1);
const LEG_BOTTOM = vec3f(0.15, -1.08, 0.2);
const LEG_RADIUS = 0.1;
const HAUNCH = vec3f(0.25, -0.98, -0.02);
const HAUNCH_RADIUS = 0.18;
const BODY_BLEND = 0.05;
const BREATH_ANCHOR = vec3f(0.0, -1.3, 0.0);

// Provisional, from the reference image: the face decals, in head-frame x and y.
const MASK_EYE = vec3f(0.27, 0.0, 0.215); // centre, radius
const MASK_CHIN = -0.12;                  // the mask fills the head below this
const MASK_BLEND = 0.1;
const MASK_WEDGE = vec2f(-0.075, 0.95);   // apex height, slope of the fur's V
const MASK_SOFTNESS = 0.012;
const MASK_APEX_ROUNDING = 0.04;
const EYE = vec3f(0.275, 0.01, 0.106);    // centre, radius of the white
const IRIS = vec3f(-0.012, 0.008, 0.096); // offset toward the nose, radius
const IRIS_RING = 0.005;
const IRIS_CRESCENT = vec2f(-0.085, -0.03); // where the light lower brown fades out
const PUPIL_TRAVEL = 0.03;
const HIGHLIGHT_BIG = vec3f(-0.032, 0.036, 0.022); // offset from the iris, radius
const HIGHLIGHT_SMALL = vec3f(0.036, -0.036, 0.011);
const LASH = vec2f(0.11, 0.016);     // radius, half thickness
const LASH_THICKENING = vec2f(-0.06, 0.05); // heights over which the lash grows to full thickness
const LASH_TILT = 0.03;              // how much higher its thickening starts at the outer end
const LASH_END = -0.02;              // height below which the lash stops
const BROW = vec4f(0.235, 0.255, 0.075, 0.034); // centre, radii
const NOSE = vec4f(0.0, -0.08, 0.058, 0.032);   // centre, radii
const NOSE_TAPER = 0.6;
const MOUTH = vec4f(0.0, -0.18, 0.085, 0.02); // centre, half width, dip depth
const MOUTH_CORNER_LIFT = 0.05;
const MOUTH_LINE = 0.006;
const MOUTH_STRENGTH = 0.6;
const BLUSH = vec3f(0.355, -0.175, 0.105);    // centre, radius
const BLUSH_SOFTNESS = 0.05;
const BLUSH_STRENGTH = 0.65;
const BIB = vec4f(-0.5, -1.06, 0.14, 0.04); // top, bottom, their half widths
const BIB_SOFTNESS = 0.015;

// Provisional, from the expression sheet: the morphs, at full strength. Lid
// heights are in eye radii from the eye's centre.
const LID_OPEN = 1.15;                // the upper lid's edge, out of sight above the eye
const LID_CLOSED = vec2f(-0.15, 0.35); // the closed line's corner height, its sag in the middle
const LID_SPAN = 1.05;                // half the lid line's length
const LID_LASH_TAPER = 0.6;
const LID_LASH_HANDOFF = 0.05;        // the lid's share by which the lid and its lash leave their rest place
const LID_REST_COVER = 0.1;           // the share of the eye the lash hides at rest
const LID_RIM_MARGIN = 0.15;          // how much wider than the eye the lower lid's waiting circle is
const LOWER_LID_RISE = 0.5;
const CHEEK_LIFT = 0.03;              // scene units
const MOUTH_CORNER_DROP = 0.025;
const SMILE_WIDEN = 0.7;              // the smile's extra half width, as a share of the mouth's
const MOUTH_LINE_BOLD = 0.25;         // the line's extra thickness in a full smile or frown
const MOUTH_OPEN = vec2f(0.095, 0.115); // radii of the fully open mouth
const MOUTH_SLIT = 0.5;               // the opening's first width, as a share of the closed mouth's
const MOUTH_OPEN_SHOWN = 0.08;        // the openness by which the opening is fully drawn
const MOUTH_LINE_GONE = 0.5;          // the openness by which the closed line is gone
const TONGUE = vec4f(0.0, -0.9, 0.6, 0.55); // centre and radii, as shares of the opening's radii
const MOUTH_INSIDE = vec3f(0.2, 0.07, 0.06);
const TONGUE_PINK = vec3f(0.84, 0.42, 0.38);

// Provisional, from the reference image: colours sampled from it, and the light.
const FUR = vec3f(0.796, 0.435, 0.263);
const BODY_FUR = vec3f(0.75, 0.37, 0.2);
const BROW_FUR = vec3f(0.69, 0.33, 0.2);
const CREAM = vec3f(0.906, 0.808, 0.663);
const EAR_INNER = vec3f(0.878, 0.745, 0.592);
const SCLERA = vec3f(0.925, 0.902, 0.878);
const IRIS_TOP = vec3f(0.14, 0.07, 0.05);
const IRIS_BOTTOM = vec3f(0.44, 0.26, 0.1);
const LASH_INK = vec3f(0.333, 0.188, 0.165);
const NOSE_INK = vec3f(0.431, 0.239, 0.22);
const MOUTH_INK = vec3f(0.659, 0.478, 0.337);
const BLUSH_TINT = vec3f(0.941, 0.627, 0.447);
const SHINE = vec3f(0.98, 0.98, 0.98);
const RIM = vec3f(1.0, 0.906, 0.651);
const LIGHT = vec3f(-0.5, 0.55, 0.65);
const SHADE_TINT = vec3f(0.88, 0.74, 0.56);
const LIT_TINT = vec3f(1.05, 1.08, 1.12);
const BANDS = vec4f(-0.45, 0.25, 0.68, 0.88); // shade to mid, mid to lit
const SHADOW_TINT = vec3f(0.84, 0.66, 0.5);
const EDGE_TINT = vec3f(0.92, 0.78, 0.62);
const RIM_BAND = vec2f(0.4, 1.0);
const RIM_STRENGTH = 0.6;
const CONTACT_REACH = 0.12;
const EAR_FACING = vec2f(0.0, 0.3);   // facing over which the ear's inside fades in
const FACE_FACING = vec2f(-0.1, 0.25); // facing over which the face's markings fade in
const EDGE_FALLOFF = 0.7;             // facing at which the edge tint is gone
const RIM_AWAY = 0.35;                // the rim's strength on the side away from the light
const RIM_SIDE = vec2f(-0.3, 0.6);    // normal x over which it reaches full strength

// Must hold the shapes above: a sphere around the head frame (centre, radius)
// and a box around the body.
const HEAD_BOUND = vec4f(0.0, 0.16, -0.02, 0.86);
const BODY_BOUND_LOW = vec3f(-0.56, -1.6, -0.45);
const BODY_BOUND_HIGH = vec3f(0.56, -0.3, 0.45);

// Provisional, from the renders: how far and how long a ray marches, and how
// near counts as a hit.
const FAR = 4.0;
const STEPS = 96;
const HIT = 0.2; // share of a pixel

struct Rig {
  turn: mat3x3f, // body frame to head frame, about the neck
  rise: f32,
  swell: f32,
}

fn rig() -> Rig {
  let cy = cos(pose.headYaw);
  let sy = sin(pose.headYaw);
  let cp = cos(pose.headPitch);
  let sp = sin(pose.headPitch);
  // The head's rotation, yaw about y after pitch about -x, by columns. `turn`
  // is its inverse.
  let turn = transpose(mat3x3f(
    vec3f(cy, 0.0, -sy),
    vec3f(-sy * sp, cp, -cy * sp),
    vec3f(sy * cp, sp, cy * cp),
  ));
  return Rig(turn, pose.breathRise, pose.breathSwell);
}

fn toBody(p: vec3f, r: Rig) -> vec3f {
  return (p - vec3f(0.0, r.rise, 0.0) - BREATH_ANCHOR) / (1.0 + r.swell) + BREATH_ANCHOR;
}

fn toHead(b: vec3f, r: Rig) -> vec3f {
  return NECK + r.turn * (b - NECK);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

fn ellipsoid(p: vec3f, radii: vec3f) -> f32 {
  let k0 = length(p / radii);
  let k1 = length(p / (radii * radii));
  return k0 * (k0 - 1.0) / k1;
}

fn capsule(p: vec3f, a: vec3f, b: vec3f, radius: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - radius;
}

fn roundCone(p: vec3f, a: vec3f, b: vec3f, r1: f32, r2: f32) -> f32 {
  let ba = b - a;
  let l2 = dot(ba, ba);
  let rr = r1 - r2;
  let a2 = l2 - rr * rr;
  let il2 = 1.0 / l2;
  let pa = p - a;
  let y = dot(pa, ba);
  let z = y - l2;
  let xv = pa * l2 - ba * y;
  let x2 = dot(xv, xv);
  let y2 = y * y * l2;
  let z2 = z * z * l2;
  let k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) {
    return sqrt(x2 + z2) * il2 - r2;
  }
  if (sign(y) * a2 * y2 < k) {
    return sqrt(x2 + y2) * il2 - r1;
  }
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

fn ear(m: vec3f) -> f32 {
  let flat = vec3f(m.xy, EAR_BASE.z + (m.z - EAR_BASE.z) * EAR_THINNING);
  return roundCone(flat, EAR_BASE, EAR_TIP, EAR_RADII.x, EAR_RADII.y) / EAR_THINNING;
}

// x is the distance, y the material: 0 fur, 1 ear.
fn head(q: vec3f) -> vec2f {
  let m = vec3f(abs(q.x), q.y, q.z);
  let cheek = CHEEK + vec3f(0.0, CHEEK_LIFT * pose.cheekLift, 0.0);
  let skull = smin(ellipsoid(q - HEAD, HEAD_RADII), length(m - cheek) - CHEEK_RADIUS, CHEEK_BLEND);
  let ears = ear(m);
  return vec2f(smin(skull, ears, EAR_BLEND), select(0.0, 1.0, ears < skull));
}

fn body(b: vec3f) -> f32 {
  let m = vec3f(abs(b.x), b.y, b.z);
  let torso = roundCone(b, TORSO_TOP, TORSO_BOTTOM, TORSO_RADII.x, TORSO_RADII.y);
  let legs = capsule(m, LEG_TOP, LEG_BOTTOM, LEG_RADIUS);
  let haunches = length(m - HAUNCH) - HAUNCH_RADIUS;
  return smin(smin(torso, legs, BODY_BLEND), haunches, BODY_BLEND);
}

// x is the head's distance, y the body's, z the head's material.
fn scene(p: vec3f, r: Rig) -> vec3f {
  let b = toBody(p, r);
  let h = head(toHead(b, r));
  let scale = 1.0 + r.swell;
  return vec3f(h.x * scale, body(b) * scale, h.y);
}

fn fox(p: vec3f, r: Rig) -> f32 {
  let d = scene(p, r);
  return min(d.x, d.y);
}

fn normal(p: vec3f, r: Rig, eps: f32) -> vec3f {
  let k = vec2f(1.0, -1.0);
  return normalize(
    k.xyy * fox(p + k.xyy * eps, r) +
    k.yyx * fox(p + k.yyx * eps, r) +
    k.yxy * fox(p + k.yxy * eps, r) +
    k.xxx * fox(p + k.xxx * eps, r)
  );
}

fn fill(d: f32, width: f32) -> f32 {
  return clamp(0.5 - d / width, 0.0, 1.0);
}

fn mouthLine(f: vec2f) -> f32 {
  let halfWidth = MOUTH.z * (1.0 + SMILE_WIDEN * max(pose.mouthCorner, 0.0));
  let x = clamp(f.x - MOUTH.x, -halfWidth, halfWidth);
  let u = 2.0 * abs(x) / halfWidth - 1.0;
  let s = x / halfWidth;
  let corner = pose.mouthCorner * select(MOUTH_CORNER_LIFT, MOUTH_CORNER_DROP, pose.mouthCorner < 0.0);
  let y = MOUTH.y - pose.mouthDip * MOUTH.w * (1.0 - u * u) + corner * s * s;
  let slope = (pose.mouthDip * MOUTH.w * 4.0 * u * sign(x) + corner * 2.0 * s) / halfWidth;
  let across = abs(f.y - y) / sqrt(1.0 + slope * slope);
  let beyond = max(abs(f.x - MOUTH.x) - halfWidth, 0.0);
  return length(vec2f(across, beyond)) - MOUTH_LINE * (1.0 + MOUTH_LINE_BOLD * abs(pose.mouthCorner));
}

// x is the opening's distance, y the tongue's.
fn mouthOpening(f: vec2f) -> vec2f {
  let radii = vec2f(mix(MOUTH_SLIT * MOUTH.z, MOUTH_OPEN.x, pose.mouthOpen), max(MOUTH_OPEN.y * pose.mouthOpen, 1e-4));
  let o = f - vec2f(MOUTH.x, MOUTH.y - radii.y);
  let opening = (length(o / radii) - 1.0) * min(radii.x, radii.y);
  let t = (o - TONGUE.xy * radii) / (TONGUE.zw * radii);
  let tongue = (length(t) - 1.0) * min(TONGUE.z * radii.x, TONGUE.w * radii.y);
  return vec2f(opening, max(tongue, opening));
}

// x is the upper lid's edge height and y its slope, in eye radii, at
// eye-radius x.
fn lidEdge(x: f32) -> vec2f {
  let t = pose.lidUpper;
  let covered = LID_REST_COVER + (1.0 - LID_REST_COVER) * min(t, 0.5);
  // Where a flat line covers `covered` of a circle, near enough.
  let flat = cos(1.5707963 * pow(2.0 * covered, 1.0 / 3.0));
  let top = mix(LID_OPEN, flat, smoothstep(0.0, LID_LASH_HANDOFF, t));
  let closing = max(2.0 * t - 1.0, 0.0);
  let y = mix(top, LID_CLOSED.x - LID_CLOSED.y * (1.0 - x * x), closing);
  return vec2f(y, closing * LID_CLOSED.y * 2.0 * x); // height, slope
}

fn lowerLidEdge(x: f32) -> f32 {
  let rim = 1.0 + LID_RIM_MARGIN * max(1.0 - 2.0 * pose.lidUpper, 0.0);
  let waiting = -sqrt(max(rim * rim - x * x, 0.0));
  let closed = LID_CLOSED.x - LID_CLOSED.y * (1.0 - x * x);
  let closing = max(2.0 * pose.lidUpper - 1.0, 0.0);
  return max(-LID_OPEN + LOWER_LID_RISE * pose.lidLower, mix(waiting, closed, closing));
}

// The fur and face colour at a head-frame point seen from the front.
fn face(f: vec2f, px: f32) -> vec3f {
  let m = vec2f(abs(f.x), f.y);
  let side = sign(f.x);

  let eyePatch = length(m - MASK_EYE.xy) - MASK_EYE.z;
  let wedge = (m.x - MASK_WEDGE.y * (f.y - MASK_WEDGE.x)) / sqrt(1.0 + MASK_WEDGE.y * MASK_WEDGE.y);
  let mask = -smin(-smin(eyePatch, f.y - MASK_CHIN, MASK_BLEND), wedge, MASK_APEX_ROUNDING);
  var c = mix(FUR, CREAM, fill(mask, max(px, MASK_SOFTNESS)));

  let blush = BLUSH.xy + vec2f(0.0, CHEEK_LIFT * pose.cheekLift);
  c = mix(c, BLUSH_TINT, BLUSH_STRENGTH * fill(length(m - blush) - BLUSH.z, BLUSH_SOFTNESS));
  c = mix(c, BROW_FUR, fill(length((m - BROW.xy) / BROW.zw) - 1.0, px / BROW.w));

  // Everything in the eye stays inside the white, so the lids, drawn as the
  // skin around it, cover all of it.
  let skin = c;
  let e = f - vec2f(side * EYE.x, EYE.y);
  let white = length(e) - EYE.z;
  c = mix(c, SCLERA, fill(white, px));
  let iris = e - vec2f(-side * IRIS.x, IRIS.y) - pose.pupil * PUPIL_TRAVEL;
  let irisShade = mix(IRIS_BOTTOM, IRIS_TOP, smoothstep(IRIS_CRESCENT.x, IRIS_CRESCENT.y, iris.y));
  c = mix(c, LASH_INK, fill(max(length(iris) - IRIS.z - IRIS_RING, white), px));
  c = mix(c, irisShade, fill(max(length(iris) - IRIS.z, white), px));
  c = mix(c, SHINE, fill(max(length(iris - HIGHLIGHT_BIG.xy) - HIGHLIGHT_BIG.z, white), px));
  c = mix(c, SHINE, fill(max(length(iris - HIGHLIGHT_SMALL.xy) - HIGHLIGHT_SMALL.z, white), px));

  let u = e / EYE.z;
  let lid = lidEdge(clamp(u.x, -LID_SPAN, LID_SPAN));
  let below = (lid.x - u.y) * EYE.z / sqrt(1.0 + lid.y * lid.y);
  let above = (u.y - lowerLidEdge(u.x)) * EYE.z;
  c = mix(skin, c, fill(-min(below, above), px));

  let lashArc = abs(length(e) - LASH.x) - LASH.y * smoothstep(LASH_THICKENING.x, LASH_THICKENING.y, e.y + LASH_TILT * side * e.x / EYE.z);
  let along = max(abs(u.x) - LID_SPAN, 0.0) * EYE.z;
  // The lash lies on the lid, its lower edge half a pixel over the eye so
  // nothing shows through the closed line.
  let lashWidth = LASH.y * (1.0 - LID_LASH_TAPER * min(u.x * u.x, 1.0));
  let lidLash = length(vec2f(below + lashWidth - 0.5 * px, along)) - lashWidth;
  let lash = mix(max(lashArc, LASH_END - e.y), lidLash, smoothstep(0.0, LID_LASH_HANDOFF, pose.lidUpper));
  c = mix(c, LASH_INK, fill(lash, px));

  let n = (f - NOSE.xy) / NOSE.zw;
  let nose = length(vec2f(n.x * (1.0 + NOSE_TAPER * clamp(-n.y, 0.0, 1.0)), n.y)) - 1.0;
  c = mix(c, NOSE_INK, fill(nose, px / NOSE.w));

  let bold = abs(pose.mouthCorner);
  let lineStrength = mix(MOUTH_STRENGTH, 1.0, bold) * (1.0 - smoothstep(0.0, MOUTH_LINE_GONE, pose.mouthOpen));
  c = mix(c, mix(MOUTH_INK, LASH_INK, bold), lineStrength * fill(mouthLine(f), max(px, MOUTH_LINE)));
  let opening = mouthOpening(f);
  let shown = smoothstep(0.0, MOUTH_OPEN_SHOWN, pose.mouthOpen);
  c = mix(c, MOUTH_INSIDE, shown * fill(opening.x, px));
  return mix(c, TONGUE_PINK, shown * fill(opening.y, px));
}

fn earColor(m: vec2f, px: f32) -> vec3f {
  let inner = roundCone(
    vec3f(m, 0.0),
    vec3f(EAR_BASE.xy + EAR_INNER_SHIFT.xy, 0.0),
    vec3f(EAR_TIP.xy + EAR_INNER_SHIFT.zw, 0.0),
    EAR_RADII.x - EAR_INNER_RADII.x,
    EAR_INNER_RADII.y,
  );
  return mix(FUR, EAR_INNER, fill(inner, max(px, EAR_INNER_SOFTNESS)));
}

fn bibColor(b: vec3f, px: f32) -> vec3f {
  let h = clamp((BIB.x - b.y) / (BIB.x - BIB.y), 0.0, 1.0);
  let bib = select(abs(b.x) - mix(BIB.z, BIB.w, h * h), 1.0, b.y < BIB.y);
  return mix(BODY_FUR, CREAM, fill(bib, max(px, BIB_SOFTNESS)));
}

// Material: 0 fur, 1 ear, 2 body.
fn shade(p: vec3f, material: f32, r: Rig, px: f32) -> vec3f {
  let n = normal(p, r, 0.5 * px);
  let b = toBody(p, r);
  let q = toHead(b, r);
  let d = scene(p, r);
  // Where the head and the body meet, each darkens the other: the soft
  // shadow under the chin.
  let contact = smoothstep(0.0, CONTACT_REACH, select(d.y, d.x, material > 1.5));
  var albedo = FUR;
  if (material > 1.5) {
    albedo = bibColor(b, px);
  } else if (material > 0.5) {
    let facing = smoothstep(EAR_FACING.x, EAR_FACING.y, (r.turn * n).z);
    albedo = mix(FUR, earColor(vec2f(abs(q.x), q.y), px), facing);
  } else {
    let facing = smoothstep(FACE_FACING.x, FACE_FACING.y, (r.turn * n).z);
    albedo = mix(FUR, face(q.xy, px), facing);
  }

  let diffuse = dot(n, normalize(LIGHT));
  var tone = mix(SHADE_TINT, vec3f(1.0), smoothstep(BANDS.x, BANDS.y, diffuse));
  tone = mix(tone, LIT_TINT, smoothstep(BANDS.z, BANDS.w, diffuse));
  tone *= mix(SHADOW_TINT, vec3f(1.0), contact) * mix(EDGE_TINT, vec3f(1.0), smoothstep(0.0, EDGE_FALLOFF, n.z));
  let glow = smoothstep(RIM_BAND.x, RIM_BAND.y, 1.0 - n.z);
  let rim = glow * glow * mix(RIM_AWAY, 1.0, smoothstep(RIM_SIDE.x, RIM_SIDE.y, n.x));
  return mix(albedo * tone, RIM, RIM_STRENGTH * rim);
}

// x is the far z and y the near z where the ray at `xy` may meet the fox; x > y
// when it can't.
fn bounds(xy: vec2f, r: Rig) -> vec2f {
  let scale = 1.0 + r.swell;
  let lift = vec3f(0.0, r.rise, 0.0);
  let headCentre = BREATH_ANCHOR + lift
    + (NECK + transpose(r.turn) * (HEAD_BOUND.xyz - NECK) - BREATH_ANCHOR) * scale;
  let headRadius = HEAD_BOUND.w * scale;
  let off = xy - headCentre.xy;
  let reach = headRadius * headRadius - dot(off, off);
  var near = -FAR;
  var far = FAR;
  var hit = false;
  if (reach > 0.0) {
    let half = sqrt(reach);
    near = headCentre.z + half;
    far = headCentre.z - half;
    hit = true;
  }
  let boxLow = BREATH_ANCHOR + lift + (BODY_BOUND_LOW - BREATH_ANCHOR) * scale;
  let boxHigh = BREATH_ANCHOR + lift + (BODY_BOUND_HIGH - BREATH_ANCHOR) * scale;
  if (all(xy > boxLow.xy) && all(xy < boxHigh.xy)) {
    near = select(boxHigh.z, max(near, boxHigh.z), hit);
    far = select(boxLow.z, min(far, boxLow.z), hit);
    hit = true;
  }
  if (!hit) {
    return vec2f(1.0, 0.0);
  }
  return vec2f(far, near);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  let background = textureLoad(garden, pixel, 0).rgb;
  let size = vec2f(textureDimensions(garden));
  let px = 2.0 / min(size.x, size.y);
  let xy = (position.xy - 0.5 * size) * vec2f(px, -px);

  let r = rig();
  let span = bounds(xy, r);
  if (span.x > span.y) {
    return vec4f(background, 1.0);
  }

  // Closest approach as distance and z, to the whole fox and to the head
  // alone: misses within a pixel give the edges their coverage.
  var z = span.y;
  var closest = vec2f(FAR, z);
  var closestHead = vec2f(FAR, z);
  var material = 0.0;
  var hit = false;
  for (var i = 0; i < STEPS; i++) {
    let d = scene(vec3f(xy, z), r);
    let both = min(d.x, d.y);
    if (both < closest.x) {
      closest = vec2f(both, z);
      material = select(2.0, d.z, d.x < d.y);
    }
    if (d.x < closestHead.x) {
      closestHead = vec2f(d.x, z);
    }
    if (both < HIT * px) {
      hit = true;
      break;
    }
    z -= both;
    if (z < span.x) {
      break;
    }
  }

  let coverage = select(clamp(1.0 - closest.x / px, 0.0, 1.0), 1.0, hit);
  if (coverage <= 0.0) {
    return vec4f(background, 1.0);
  }
  var color = shade(vec3f(xy, closest.y), material, r, px);
  if (material > 1.5 && closestHead.x < px) {
    let chin = shade(vec3f(xy, closestHead.y), 0.0, r, px);
    color = mix(color, chin, 1.0 - closestHead.x / px);
  }
  return vec4f(mix(background, color, coverage), 1.0);
}
