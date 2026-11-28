#include <common>
uniform float uSpeed;
uniform float uTwist;
uniform float uScale;

void main() {
  vec2 p = centered() * uScale;
  float t = uTime * uSpeed;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    p += 0.35 * vec2(sin(p.y * 2.0 + t + fi), cos(p.x * 2.0 - t - fi));
    float r = length(p);
    float a = uTwist / (r + 0.3);
    float c = cos(a);
    float s = sin(a);
    p = mat2(c, -s, s, c) * p;
  }
  float v = noise(p * 2.5 + t * 0.3);
  vec3 col = mix(vec3(0.02, 0.05, 0.15), vec3(0.95, 0.35, 0.1), v);
  col += vec3(0.2, 0.9, 1.0) * pow(v, 3.0);
  gl_FragColor = vec4(col * (0.8 + 0.6 * uAudio), 1.0);
}
