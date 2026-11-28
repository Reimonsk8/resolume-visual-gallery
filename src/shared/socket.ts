import type { Action, AppState, VisualInfo } from './catalog'

export type ServerMessage = {
  type: 'state'
  state: AppState
  visuals: VisualInfo[]
}

export function connect(onState: (message: ServerMessage) => void): {
  send: (action: Action) => void
  close: () => void
} {
  let socket: WebSocket | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let closed = false

  const open = () => {
    if (closed) return
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    socket = new WebSocket(`${protocol}//${location.host}/ws`)
    socket.addEventListener('open', () => {
      document.dispatchEvent(new CustomEvent('socket-status', { detail: 'connected' }))
    })
    socket.addEventListener('message', (event) => {
      try {
        const message = JSON.parse(String(event.data)) as ServerMessage
        if (message.type === 'state') onState(message)
      } catch {
        // Ignore malformed messages.
      }
    })
    socket.addEventListener('close', () => {
      document.dispatchEvent(new CustomEvent('socket-status', { detail: 'disconnected' }))
      retry = setTimeout(open, 1000)
    })
  }

  open()

  return {
    send(action: Action) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(action))
    },
    close() {
      closed = true
      if (retry) clearTimeout(retry)
      socket?.close()
    },
  }
}
