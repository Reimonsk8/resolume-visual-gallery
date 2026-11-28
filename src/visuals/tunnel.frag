#include <common>
uniform float uSpeed;
uniform float uRings;
uniform float uZoom;

void main() {
  vec2 p = centered();
  float r = length(p) + 0.0001;
  float a = atan(p.y, p.x);
  float z = uZoom / r + uTime * uSpeed;
  float rings = smoothstep(0.35, 0.5, abs(sin(z * uRings * 3.14159)));
  float stripes = 0.5 + 0.5 * sin(a * 12.0 + z * 0.5);
  vec3 col = mix(vec3(0.02, 0.0, 0.08), vec3(0.1, 0.9, 1.0), rings);
  col += vec3(1.0, 0.15, 0.5) * stripes * 0.25 * rings;
  col *= exp(-r * 1.2) * (1.0 + uAudio);
  gl_FragColor = vec4(col, 1.0);
}
