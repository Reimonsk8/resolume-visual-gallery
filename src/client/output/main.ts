import { connect } from '../../shared/socket'
import type { AppState, VisualInfo } from '../../shared/catalog'
import { VisualRenderer } from './renderer'

const params = new URLSearchParams(location.search)
const requestedWidth = Number(params.get('w'))
const requestedHeight = Number(params.get('h'))
const width = Number.isFinite(requestedWidth) && requestedWidth > 0 ? requestedWidth : window.innerWidth
const height = Number.isFinite(requestedHeight) && requestedHeight > 0 ? requestedHeight : window.innerHeight

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const renderer = new VisualRenderer(canvas, width, height)
const label = document.querySelector<HTMLElement>('#label')!

let state: AppState | undefined
let visuals: VisualInfo[] = []

connect((message) => {
  state = message.state
  visuals = message.visuals
  const active = visuals[message.state.toIndex]
  label.textContent = `${String(message.state.toIndex + 1).padStart(2, '0')}  ${active?.name ?? ''}`
})

window.addEventListener('resize', () => renderer.resize(window.innerWidth, window.innerHeight))
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'h') document.body.classList.toggle('show-label')
})

let frames = 0
let lastFpsUpdate = performance.now()
let fps = 0

function frame(): void {
  if (state) {
    const time = (Date.now() - state.epoch) / 1000
    renderer.render(state, visuals, time)
    frames++
    const now = performance.now()
    if (now - lastFpsUpdate >= 1000) {
      fps = Math.round((frames * 1000) / (now - lastFpsUpdate))
      frames = 0
      lastFpsUpdate = now
      label.dataset.fps = String(fps)
    }
  }
  requestAnimationFrame(frame)
}

requestAnimationFrame(frame)
