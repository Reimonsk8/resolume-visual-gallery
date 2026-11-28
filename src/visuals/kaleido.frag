#include <common>
uniform float uSegments;
uniform float uSpin;
uniform float uZoom;

void main() {
  vec2 p = centered() * uZoom;
  float a = atan(p.y, p.x) + uTime * uSpin;
  float seg = 6.28318 / max(uSegments, 1.0);
  a = abs(mod(a, seg) - seg * 0.5);
  vec2 q = vec2(cos(a), sin(a)) * length(p);
  float n = noise(q * 3.0 + uTime * 0.2);
  float rings = 0.5 + 0.5 * sin(length(q) * 8.0 - uTime);
  vec3 col = vec3(n, rings, 1.0 - n);
  col = pow(col, vec3(1.4));
  col *= 0.6 + 0.8 * uAudio;
  gl_FragColor = vec4(col, 1.0);
}
