// Scene units as in fox.wgsl.

struct View {
  size: vec2f,
}

@group(0) @binding(0) var<uniform> view: View;

// Provisional, from the reference image: colours sampled from its background,
// how they shade into each other, the warm light's place and the blobs' count,
// sizes, spread and strength.
const GREEN_LIGHT = vec3f(0.62, 0.62, 0.27);
const GREEN = vec3f(0.42, 0.47, 0.2);
const GREEN_DARK = vec3f(0.22, 0.3, 0.13);
const WARMTH = vec3f(0.98, 0.92, 0.66);
const WARMTH_CENTRE = vec4f(-1.2, 1.1, 2.2, 0.85); // centre, radius, strength
const BLOB_YELLOW = vec3f(0.98, 0.92, 0.6);
const BLOB_GREEN = vec3f(0.74, 0.76, 0.42);
const BLOBS = 30u;
const BLOB_RADII = vec2f(0.1, 0.28);
const BLOB_ALPHA = vec2f(0.3, 0.7);
const BLOB_FALLOFF = vec2f(1.0, 0.4); // where a blob starts and where it is full, as shares of its radius
const BLOB_MARGIN = 0.1;              // how far past the edges a blob's centre may fall
const SHADE_SLOPE = 0.35;             // how fast the greens darken toward the bottom right
const GREEN_TURN = vec2f(0.1, 0.6);   // where the light green turns green, along that slope
const GREEN_DARK_TURN = vec2f(0.55, 1.0);
const SEED = 7u;

fn hash(n: u32) -> u32 {
  var x = n;
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}

fn unit(n: u32) -> f32 {
  return f32(hash(n) >> 8u) / 16777216.0;
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let px = 2.0 / min(view.size.x, view.size.y);
  let p = (position.xy - 0.5 * view.size) * vec2f(px, -px);
  let extent = 0.5 * view.size * px;

  let away = clamp(0.5 + SHADE_SLOPE * (p.x - p.y), 0.0, 1.0);
  var c = mix(GREEN_LIGHT, GREEN, smoothstep(GREEN_TURN.x, GREEN_TURN.y, away));
  c = mix(c, GREEN_DARK, smoothstep(GREEN_DARK_TURN.x, GREEN_DARK_TURN.y, away));
  let warm = smoothstep(WARMTH_CENTRE.z, 0.0, length(p - WARMTH_CENTRE.xy));
  c = mix(c, WARMTH, WARMTH_CENTRE.w * warm * warm);

  for (var i = 0u; i < BLOBS; i++) {
    let key = hash(SEED * 1000u + i);
    let centre = (vec2f(unit(key), unit(key + 1u)) * 2.0 - 1.0) * (extent + BLOB_MARGIN);
    let radius = mix(BLOB_RADII.x, BLOB_RADII.y, unit(key + 2u));
    let alpha = mix(BLOB_ALPHA.x, BLOB_ALPHA.y, unit(key + 3u));
    let tint = mix(BLOB_YELLOW, BLOB_GREEN, unit(key + 4u));
    let disc = smoothstep(BLOB_FALLOFF.x, BLOB_FALLOFF.y, length(p - centre) / radius);
    c = mix(c, tint, alpha * disc);
  }
  return vec4f(c, 1.0);
}
