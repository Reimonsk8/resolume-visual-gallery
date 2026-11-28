#include <common>
uniform float uA;
uniform float uB;
uniform float uThickness;
uniform float uTrail;

void main() {
  vec2 p = centered();
  float d = 1.0;
  for (int i = 0; i < 64; i++) {
    float f = float(i) / 64.0;
    float t = f * 6.28318;
    vec2 q = vec2(sin(t * uA + uTime * 0.4), sin(t * uB + uTime * 0.53)) * 0.85;
    d = min(d, length(p - q));
  }
  float line = uThickness / (d + 0.001);
  vec3 col = vec3(0.9, 0.2, 0.6) * line
           + vec3(0.1, 0.4, 1.0) * pow(line, 0.5) * uTrail;
  col *= 0.6 + 0.8 * uAudio;
  gl_FragColor = vec4(col, 1.0);
}
