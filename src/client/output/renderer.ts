import * as THREE from 'three'
import type { AppState, VisualInfo } from '../../shared/catalog'

const COMMON = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform float uAudio;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec2 centered() {
  vec2 p = vUv * 2.0 - 1.0;
  p.x *= uResolution.x / max(uResolution.y, 1.0);
  return p;
}
`

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const COMPOSITE_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;
uniform float uBlackout;
void main() {
  vec3 a = texture2D(uTexA, vUv).rgb;
  vec3 b = texture2D(uTexB, vUv).rgb;
  vec3 color = mix(a, b, uMix) * (1.0 - uBlackout);
  gl_FragColor = vec4(color, 1.0);
}
`

import quadVert from './quad.vert?raw'
import plasma from '../../visuals/plasma.frag?raw'
import tunnel from '../../visuals/tunnel.frag?raw'
import kaleido from '../../visuals/kaleido.frag?raw'
import ripples from '../../visuals/ripples.frag?raw'
import lissajous from '../../visuals/lissajous.frag?raw'
import vortex from '../../visuals/vortex.frag?raw'

const FRAGMENTS: Record<string, string> = {
  plasma,
  tunnel,
  kaleido,
  ripples,
  lissajous,
  vortex,
}

export class VisualRenderer {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private quad: THREE.Mesh
  private targetA: THREE.WebGLRenderTarget
  private targetB: THREE.WebGLRenderTarget
  private composite: THREE.ShaderMaterial
  private materials = new Map<string, THREE.ShaderMaterial>()
  private width: number
  private height: number

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width
    this.height = height
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.renderer.autoClear = false

    this.targetA = this.makeTarget()
    this.targetB = this.makeTarget()

    this.composite = new THREE.ShaderMaterial({
      vertexShader: quadVert || VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexA: { value: this.targetA.texture },
        uTexB: { value: this.targetB.texture },
        uMix: { value: 1 },
        uBlackout: { value: 0 },
      },
    })

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.composite)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  private makeTarget(): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    })
  }

  private material(visual: VisualInfo, state: AppState): THREE.ShaderMaterial {
    let material = this.materials.get(visual.id)
    if (material) return material

    const source = FRAGMENTS[visual.id]
    if (!source) throw new Error(`No shader registered for visual "${visual.id}"`)

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(this.width, this.height) },
      uAudio: { value: 0 },
    }
    for (const param of visual.params) {
      uniforms[param.key] = { value: state.params[visual.id]?.[param.key] ?? param.value }
    }

    material = new THREE.ShaderMaterial({
      vertexShader: quadVert || VERTEX,
      fragmentShader: source.replace('#include <common>', COMMON),
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
    this.materials.set(visual.id, material)
    return material
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.targetA.setSize(width, height)
    this.targetB.setSize(width, height)
    for (const material of this.materials.values()) {
      material.uniforms.uResolution.value.set(width, height)
    }
  }

  render(state: AppState, visuals: VisualInfo[], time: number): void {
    const from = visuals[state.fromIndex] ?? visuals[0]
    const to = visuals[state.toIndex] ?? visuals[0]
    if (!from || !to) return

    const elapsed = (Date.now() - state.fadeStart) / 1000
    const mix =
      state.fadeDuration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / state.fadeDuration))

    const draw = (visual: VisualInfo, target: THREE.WebGLRenderTarget) => {
      const material = this.material(visual, state)
      material.uniforms.uTime.value = time
      material.uniforms.uAudio.value = state.audio
      for (const param of visual.params) {
        const value = state.params[visual.id]?.[param.key]
        if (value !== undefined) material.uniforms[param.key].value = value
      }
      this.quad.material = material
      this.renderer.setRenderTarget(target)
      this.renderer.clear(true, false, false)
      this.renderer.render(this.scene, this.camera)
    }

    draw(from, this.targetA)
    if (mix < 1) draw(to, this.targetB)

    this.composite.uniforms.uTexB.value = mix < 1 ? this.targetB.texture : this.targetA.texture
    this.composite.uniforms.uMix.value = mix < 1 ? mix : 1
    this.composite.uniforms.uBlackout.value = state.blackout ? 1 : 0
    this.quad.material = this.composite
    this.renderer.setRenderTarget(null)
    this.renderer.clear(true, false, false)
    this.renderer.render(this.scene, this.camera)
  }
}
