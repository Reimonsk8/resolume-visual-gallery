export type ParamDef = {
  key: string
  label: string
  min: number
  max: number
  step: number
  value: number
}

export type VisualInfo = {
  id: string
  name: string
  description: string
  swatch: string
  params: ParamDef[]
}

export type AppState = {
  epoch: number
  fromIndex: number
  toIndex: number
  fadeStart: number
  fadeDuration: number
  blackout: boolean
  audio: number
  params: Record<string, Record<string, number>>
}

export type Action =
  | { type: 'select'; index: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'fade'; seconds: number }
  | { type: 'param'; visualId: string; key: string; value: number }
  | { type: 'audio'; value: number }
  | { type: 'blackout'; value: boolean }
  | { type: 'reset' }

export type OutboundOsc = { address: string; args: Array<number | string> }

export const VISUALS: VisualInfo[] = [
  {
    id: 'plasma',
    name: 'Plasma',
    description: 'Layered sine interference with a tunable warp field.',
    swatch: 'linear-gradient(135deg,#2b0b5e,#7a2ff2 40%,#ff5f9e 75%,#ffd36e)',
    params: [
      { key: 'uSpeed', label: 'Speed', min: 0, max: 3, step: 0.01, value: 1 },
      { key: 'uScale', label: 'Scale', min: 0.5, max: 5, step: 0.01, value: 2 },
      { key: 'uWarp', label: 'Warp', min: 0, max: 2, step: 0.01, value: 0.6 },
    ],
  },
  {
    id: 'tunnel',
    name: 'Tunnel',
    description: 'Infinite polar tunnel with radial rings and neon stripes.',
    swatch: 'radial-gradient(circle at 50% 50%,#0b1a3a 0%,#14e0ff 45%,#3a0ca3 100%)',
    params: [
      { key: 'uSpeed', label: 'Speed', min: 0, max: 4, step: 0.01, value: 1 },
      { key: 'uRings', label: 'Rings', min: 1, max: 12, step: 0.1, value: 5 },
      { key: 'uZoom', label: 'Zoom', min: 0.2, max: 4, step: 0.01, value: 1.2 },
    ],
  },
  {
    id: 'kaleido',
    name: 'Kaleido',
    description: 'Mirrored segments folding a moving noise field.',
    swatch: 'conic-gradient(from 0deg,#ff2e88,#7b2cbf,#00e5ff,#7b2cbf,#ff2e88)',
    params: [
      { key: 'uSegments', label: 'Segments', min: 2, max: 16, step: 1, value: 6 },
      { key: 'uSpin', label: 'Spin', min: -3, max: 3, step: 0.01, value: 0.4 },
      { key: 'uZoom', label: 'Zoom', min: 0.5, max: 4, step: 0.01, value: 1.5 },
    ],
  },
  {
    id: 'ripples',
    name: 'Ripples',
    description: 'Interfering wave sources with exponential damping.',
    swatch: 'radial-gradient(circle at 40% 40%,#d9f99d,#22d3ee 35%,#0c4a6e 80%)',
    params: [
      { key: 'uSpeed', label: 'Speed', min: 0, max: 5, step: 0.01, value: 1.5 },
      { key: 'uFreq', label: 'Frequency', min: 2, max: 40, step: 0.1, value: 14 },
      { key: 'uDamping', label: 'Damping', min: 0, max: 3, step: 0.01, value: 0.7 },
    ],
  },
  {
    id: 'lissajous',
    name: 'Lissajous',
    description: 'Glowing parametric curve drawn as a distance field.',
    swatch: 'linear-gradient(135deg,#12002e,#ff2e88,#00d4ff)',
    params: [
      { key: 'uA', label: 'Freq A', min: 1, max: 9, step: 1, value: 3 },
      { key: 'uB', label: 'Freq B', min: 1, max: 9, step: 1, value: 4 },
      { key: 'uThickness', label: 'Thickness', min: 0.001, max: 0.05, step: 0.001, value: 0.008 },
      { key: 'uTrail', label: 'Glow', min: 0, max: 2, step: 0.01, value: 0.8 },
    ],
  },
  {
    id: 'vortex',
    name: 'Vortex',
    description: 'Domain-warped swirl built from four rotation passes.',
    swatch: 'radial-gradient(circle at 50% 50%,#fff1a8,#f97316 35%,#111827 85%)',
    params: [
      { key: 'uSpeed', label: 'Speed', min: 0, max: 3, step: 0.01, value: 0.8 },
      { key: 'uTwist', label: 'Twist', min: 0, max: 8, step: 0.01, value: 3 },
      { key: 'uScale', label: 'Scale', min: 0.5, max: 3, step: 0.01, value: 1.2 },
    ],
  },
]

export function initialParams(): Record<string, Record<string, number>> {
  return Object.fromEntries(
    VISUALS.map((visual) => [
      visual.id,
      Object.fromEntries(visual.params.map((param) => [param.key, param.value])),
    ]),
  )
}
