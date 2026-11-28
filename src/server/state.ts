import {
  initialParams,
  VISUALS,
  type Action,
  type AppState,
  type OutboundOsc,
} from '../shared/catalog'

export function createInitialState(): AppState {
  return {
    epoch: Date.now(),
    fromIndex: 0,
    toIndex: 0,
    fadeStart: Date.now(),
    fadeDuration: 1.5,
    blackout: false,
    audio: 0,
    params: initialParams(),
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export class Store {
  private state = createInitialState()
  private listeners = new Set<(state: AppState) => void>()

  get(): AppState {
    return this.state
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.state)
  }

  apply(action: Action): OutboundOsc[] {
    const out: OutboundOsc[] = []
    const state = this.state

    switch (action.type) {
      case 'select': {
        const index = clamp(Math.round(action.index), 0, VISUALS.length - 1)
        if (index === state.toIndex && state.fromIndex === index) break
        state.fromIndex = state.toIndex
        state.toIndex = index
        state.fadeStart = Date.now()
        out.push({ address: '/visual', args: [index] })
        out.push({ address: '/visual/name', args: [VISUALS[index].name] })
        break
      }
      case 'next':
        return this.apply({ type: 'select', index: (state.toIndex + 1) % VISUALS.length })
      case 'prev':
        return this.apply({
          type: 'select',
          index: (state.toIndex - 1 + VISUALS.length) % VISUALS.length,
        })
      case 'fade':
        state.fadeDuration = clamp(action.seconds, 0, 20)
        out.push({ address: '/fade', args: [state.fadeDuration] })
        break
      case 'param': {
        const visual = VISUALS.find((item) => item.id === action.visualId)
        const param = visual?.params.find((item) => item.key === action.key)
        if (!visual || !param) break
        const value = clamp(action.value, param.min, param.max)
        state.params[visual.id][param.key] = value
        out.push({ address: `/param/${visual.id}/${param.key}`, args: [value] })
        break
      }
      case 'audio':
        state.audio = clamp(action.value, 0, 1)
        break
      case 'blackout':
        state.blackout = Boolean(action.value)
        out.push({ address: '/blackout', args: [state.blackout ? 1 : 0] })
        break
      case 'reset':
        this.state = createInitialState()
        out.push({ address: '/visual', args: [0] })
        out.push({ address: '/blackout', args: [0] })
        break
    }

    this.notify()
    return out
  }
}
