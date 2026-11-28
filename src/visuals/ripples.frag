#include <common>
uniform float uSpeed;
uniform float uFreq;
uniform float uDamping;

void main() {
  vec2 p = centered();
  float d = length(p);
  float w1 = sin(d * uFreq - uTime * uSpeed) * exp(-d * uDamping);
  float w2 = sin(length(p - vec2(0.45, 0.2)) * uFreq * 0.7 - uTime * uSpeed * 0.8)
           * exp(-d * uDamping);
  float v = (w1 + w2) * 0.5;
  vec3 col = vec3(0.0, 0.4, 0.6) + vec3(0.2, 0.6, 0.9) * v;
  col += vec3(1.0, 0.9, 0.6) * pow(max(v, 0.0), 4.0);
  gl_FragColor = vec4(col * (1.0 + uAudio * 0.5), 1.0);
}
