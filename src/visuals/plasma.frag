#include <common>
uniform float uSpeed;
uniform float uScale;
uniform float uWarp;

void main() {
  vec2 p = centered() * uScale;
  float t = uTime * uSpeed;
  float v = sin(p.x * 3.0 + t)
          + sin(p.y * 3.0 - t * 0.8)
          + sin((p.x + p.y) * 3.0 + t * 0.6)
          + sin(length(p) * 6.0 - t * 1.2);
  v += uWarp * sin(p.x * p.y * 2.0 + t);
  v *= 0.25;
  vec3 col = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + v) + t * 0.1);
  col *= 0.75 + 0.5 * uAudio;
  gl_FragColor = vec4(col, 1.0);
}
