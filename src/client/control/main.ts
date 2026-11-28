import { connect, type ServerMessage } from '../../shared/socket'
import type { VisualInfo } from '../../shared/catalog'

const gallery = document.querySelector<HTMLElement>('#gallery')!
const paramsRoot = document.querySelector<HTMLElement>('#params')!
const paramTitle = document.querySelector<HTMLElement>('#param-title')!
const fade = document.querySelector<HTMLInputElement>('#fade')!
const fadeValue = document.querySelector<HTMLOutputElement>('#fade-value')!
const blackoutButton = document.querySelector<HTMLButtonElement>('#blackout')!
const micButton = document.querySelector<HTMLButtonElement>('#mic')!
const meter = document.querySelector<HTMLElement>('#audio-meter i')!
const statusText = document.querySelector<HTMLElement>('#socket-status')!
const statusDot = document.querySelector<HTMLElement>('#dot')!

document.querySelector<HTMLElement>('#output-url')!.textContent =
  `${location.origin}/output.html`

let latest: ServerMessage | undefined
let renderedVisuals: VisualInfo[] = []
let renderedParamsFor = ''

const connection = connect((message) => {
  const previousActive = latest?.state.toIndex
  latest = message

  if (renderedVisuals !== message.visuals) {
    buildGallery(message.visuals)
    renderedVisuals = message.visuals
  }
  updateGallery(message.state.toIndex)

  const active = message.visuals[message.state.toIndex]
  if (active?.id !== renderedParamsFor) {
    buildParams(active)
    renderedParamsFor = active?.id ?? ''
  }
  updateParamValues()

  fade.value = String(message.state.fadeDuration)
  fadeValue.value = `${message.state.fadeDuration.toFixed(2)}s`
  blackoutButton.classList.toggle('on', message.state.blackout)
  blackoutButton.textContent = message.state.blackout ? 'Blackout ON' : 'Blackout'
  if (audioEnabled) meter.style.width = `${Math.round(message.state.audio * 100)}%`
  if (previousActive !== undefined && previousActive !== message.state.toIndex) {
    // Visual changed; nothing else to do, params were refreshed above.
  }
})

document.addEventListener('socket-status', (event) => {
  const connected = (event as CustomEvent<string>).detail === 'connected'
  statusText.textContent = connected ? 'connected' : 'reconnecting…'
  statusDot.classList.toggle('connected', connected)
})

function buildGallery(visuals: VisualInfo[]): void {
  gallery.replaceChildren()
  visuals.forEach((visual, index) => {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = 'card'
    card.dataset.index = String(index)
    card.innerHTML = `
      <div class="swatch" style="background:${visual.swatch}"></div>
      <div class="card-body">
        <div class="card-title"><span>${String(index + 1).padStart(2, '0')}</span>${visual.name}</div>
        <p>${visual.description}</p>
      </div>`
    card.addEventListener('click', () => connection.send({ type: 'select', index }))
    gallery.append(card)
  })
}

function updateGallery(activeIndex: number): void {
  for (const card of gallery.children) {
    card.classList.toggle('active', Number((card as HTMLElement).dataset.index) === activeIndex)
  }
}

function buildParams(visual: VisualInfo | undefined): void {
  paramsRoot.replaceChildren()
  paramTitle.textContent = visual ? `Parameters — ${visual.name}` : 'Parameters'
  if (!visual) return
  for (const param of visual.params) {
    const wrapper = document.createElement('div')
    wrapper.className = 'param'
    wrapper.innerHTML = `
      <label class="row" for="param-${param.key}">
        <span>${param.label}</span><output id="value-${param.key}"></output>
      </label>
      <input id="param-${param.key}" type="range"
        min="${param.min}" max="${param.max}" step="${param.step}" value="${param.value}" />`
    const input = wrapper.querySelector<HTMLInputElement>('input')!
    input.addEventListener('input', () => {
      connection.send({
        type: 'param',
        visualId: visual.id,
        key: param.key,
        value: Number(input.value),
      })
    })
    paramsRoot.append(wrapper)
  }
}

function updateParamValues(): void {
  const visual = latest?.visuals[latest.state.toIndex]
  if (!visual || !latest) return
  for (const param of visual.params) {
    const input = document.querySelector<HTMLInputElement>(`#param-${param.key}`)
    const output = document.querySelector<HTMLOutputElement>(`#value-${param.key}`)
    const value = latest.state.params[visual.id]?.[param.key] ?? param.value
    if (input && document.activeElement !== input) input.value = String(value)
    if (output) output.value = Number(value).toFixed(param.step < 0.01 ? 3 : 2)
  }
}

fade.addEventListener('input', () => {
  connection.send({ type: 'fade', seconds: Number(fade.value) })
})

document.querySelector<HTMLButtonElement>('#prev')!.addEventListener('click', () =>
  connection.send({ type: 'prev' }),
)
document.querySelector<HTMLButtonElement>('#next')!.addEventListener('click', () =>
  connection.send({ type: 'next' }),
)
blackoutButton.addEventListener('click', () => {
  if (!latest) return
  connection.send({ type: 'blackout', value: !latest.state.blackout })
})

window.addEventListener('keydown', (event) => {
  if ((event.target as HTMLElement)?.tagName === 'INPUT') return
  const key = event.key.toLowerCase()
  if (/^[1-9]$/.test(key)) connection.send({ type: 'select', index: Number(key) - 1 })
  else if (key === 'arrowright' || key === ' ') connection.send({ type: 'next' })
  else if (key === 'arrowleft') connection.send({ type: 'prev' })
  else if (key === 'b' && latest) connection.send({ type: 'blackout', value: !latest.state.blackout })
  else return
  event.preventDefault()
})

let audioEnabled = false
let audioContext: AudioContext | undefined
let stream: MediaStream | undefined
let lastAudioSend = 0

micButton.addEventListener('click', async () => {
  if (audioEnabled) {
    audioEnabled = false
    stream?.getTracks().forEach((track) => track.stop())
    await audioContext?.close()
    audioContext = undefined
    micButton.classList.remove('active')
    micButton.textContent = 'Enable mic (audio reactivity)'
    connection.send({ type: 'audio', value: 0 })
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    audioContext = new AudioContext()
    const source = audioContext.createMediaStreamSource(stream)
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)
    const buffer = new Uint8Array(analyser.fftSize)
    audioEnabled = true
    micButton.classList.add('active')
    micButton.textContent = 'Disable mic'
    const tick = () => {
      if (!audioEnabled || !audioContext) return
      analyser.getByteTimeDomainData(buffer)
      let sum = 0
      for (const sample of buffer) {
        const centered = (sample - 128) / 128
        sum += centered * centered
      }
      const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4)
      const now = performance.now()
      if (now - lastAudioSend > 50) {
        connection.send({ type: 'audio', value: level })
        lastAudioSend = now
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  } catch (error) {
    console.warn('Microphone permission denied', error)
    micButton.textContent = 'Mic blocked — check permissions'
  }
})
