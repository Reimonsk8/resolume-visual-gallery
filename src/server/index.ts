import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import oscLib, { type OscArgument, type OscMessage } from 'osc'
import { WebSocketServer, type WebSocket } from 'ws'
import { VISUALS, type Action } from '../shared/catalog'
import { Store } from './state'

const PORT = Number(process.env.PORT ?? 3000)
const OSC_IN_PORT = Number(process.env.OSC_IN_PORT ?? 7001)
const OSC_OUT_HOST = process.env.OSC_OUT_HOST ?? '127.0.0.1'
const OSC_OUT_PORT = Number(process.env.OSC_OUT_PORT ?? 7000)
const oscEchoEnabled = process.env.OSC_ECHO !== '0'

const store = new Store()
const app = express()

app.get('/', (_req, res) => res.redirect('/control.html'))
app.get('/api/state', (_req, res) => res.json({ state: store.get(), visuals: VISUALS }))
app.post('/api/action', express.json(), (req, res) => {
  emitOsc(store.apply(req.body as Action))
  res.json({ state: store.get() })
})

const dist = resolve(process.cwd(), 'dist')
if (existsSync(dist)) app.use(express.static(dist))

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })
const clients = new Set<WebSocket>()

function broadcast(): void {
  const payload = JSON.stringify({ type: 'state', state: store.get(), visuals: VISUALS })
  for (const client of clients) {
    if (client.readyState === client.OPEN) client.send(payload)
  }
}

function toOscArgs(args: Array<number | string>): OscArgument[] {
  return args.map((value) => ({
    type: typeof value === 'number' ? (Number.isInteger(value) ? 'i' : 'f') : 's',
    value,
  }))
}

function emitOsc(messages: ReturnType<Store['apply']>, fromOsc = false): void {
  if (fromOsc || !oscEchoEnabled) return
  for (const message of messages) {
    udp.send({ address: message.address, args: toOscArgs(message.args) }, OSC_OUT_HOST, OSC_OUT_PORT)
  }
}

store.subscribe(broadcast)

wss.on('connection', (ws) => {
  clients.add(ws)
  ws.send(JSON.stringify({ type: 'state', state: store.get(), visuals: VISUALS }))
  ws.on('message', (raw) => {
    try {
      const action = JSON.parse(String(raw)) as Action
      if (typeof action?.type !== 'string') return
      emitOsc(store.apply(action))
    } catch {
      // Ignore malformed messages from clients.
    }
  })
  ws.on('close', () => clients.delete(ws))
})

const udp = new oscLib.UDPPort({
  localAddress: '0.0.0.0',
  localPort: OSC_IN_PORT,
  remoteAddress: OSC_OUT_HOST,
  remotePort: OSC_OUT_PORT,
  metadata: true,
})

function argValue(arg: unknown): unknown {
  if (arg && typeof arg === 'object' && 'value' in arg) {
    return (arg as { value: unknown }).value
  }
  return arg
}

function numericArg(args: unknown[], index = 0): number | undefined {
  const value = Number(argValue(args[index]))
  return args[index] !== undefined && Number.isFinite(value) ? value : undefined
}

udp.on('message', (message: OscMessage) => {
  const args = (message.args ?? []) as unknown[]
  switch (message.address) {
    case '/visual': {
      const raw = argValue(args[0])
      const byName = VISUALS.findIndex(
        (visual) => visual.name.toLowerCase() === String(raw).toLowerCase(),
      )
      const index = byName >= 0 ? byName : numericArg(args)
      if (index !== undefined) emitOsc(store.apply({ type: 'select', index }), true)
      break
    }
    case '/next':
      emitOsc(store.apply({ type: 'next' }), true)
      break
    case '/prev':
      emitOsc(store.apply({ type: 'prev' }), true)
      break
    case '/reset':
      emitOsc(store.apply({ type: 'reset' }), true)
      break
    case '/fade': {
      const seconds = numericArg(args)
      if (seconds !== undefined) emitOsc(store.apply({ type: 'fade', seconds }), true)
      break
    }
    case '/blackout': {
      const value = numericArg(args)
      if (value !== undefined) emitOsc(store.apply({ type: 'blackout', value: value > 0.5 }), true)
      break
    }
    case '/param': {
      const rawId = String(argValue(args[0]))
      const key = String(argValue(args[1]))
      const value = numericArg(args, 2)
      const id = rawId === 'active' ? VISUALS[store.get().toIndex].id : rawId
      if (value !== undefined) emitOsc(store.apply({ type: 'param', visualId: id, key, value }), true)
      break
    }
  }
})

udp.on('error', (error) => console.warn('[osc]', error))
udp.open()

server.listen(PORT, () => {
  console.log(`[server] control  http://localhost:${PORT}/control.html`)
  console.log(`[server] output   http://localhost:${PORT}/output.html`)
  console.log(`[osc]    listening 0.0.0.0:${OSC_IN_PORT}, sending to ${OSC_OUT_HOST}:${OSC_OUT_PORT}`)
})
