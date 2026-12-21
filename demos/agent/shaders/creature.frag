#version 300 es
precision highp float;

in vec2 point;
out vec4 color;

uniform float breath;
uniform float eyeOpenness;
uniform vec2 gaze;
uniform float mouthCurve;
uniform float mouthOpenness;

const vec3 ink = vec3(0.022, 0.022, 0.026);
const vec3 teal = vec3(0.035, 0.742, 0.678);

float fillShape(float edge) {
  float width = max(fwidth(edge) * 0.6, 0.00001);
  return 1.0 - smoothstep(-width, width, edge);
}

void main() {
  vec2 p = point;
  p.y = (p.y + 0.75) / (1.0 + breath * 0.065) - 0.75;
  p.x /= 1.0 - 0.021 * breath;
  float tilt = 0.16 - 0.105 * gaze.x - 0.024 * breath;
  p = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p;

  vec2 corners = pow(abs(p / vec2(0.76, 0.735)), vec2(2.84));
  float body = fillShape(corners.x + corners.y - 1.0);

  vec2 face = p - gaze * vec2(0.31, 0.245);
  vec2 eye = vec2(abs(face.x) - 0.202, face.y - 0.008);
  float eyeHeight = mix(0.026, 0.248, eyeOpenness);
  float eyes = fillShape(length(eye / vec2(0.109, eyeHeight)) - 1.0);

  float width = 0.105 + 0.025 * abs(mouthCurve);
  float x = face.x / width;
  float lip = face.y + 0.375 - mouthCurve * 0.095 * (x * x - 0.5);
  float depth = 0.014 + 0.136 * mouthOpenness;
  float y = (lip + 0.04 * mouthOpenness) / depth;
  float mouth = fillShape(length(vec2(x, y)) - 1.0);
  mouth *= smoothstep(0.0, 0.13, abs(mouthCurve) + 2.5 * mouthOpenness);

  float mask = body * (1.0 - max(eyes, mouth));
  color = vec4(mix(ink, teal, mask), 1.0);
}
