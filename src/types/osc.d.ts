declare module 'osc' {
  export type OscArgument = { type: string; value: number | string }
  export type OscMessage = { address: string; args?: OscArgument[] }

  export class UDPPort {
    constructor(options: {
      localAddress?: string
      localPort?: number
      remoteAddress?: string
      remotePort?: number
      metadata?: boolean
    })
    on(event: 'message', listener: (message: OscMessage) => void): this
    on(event: 'error', listener: (error: unknown) => void): this
    on(event: 'ready' | 'close', listener: () => void): this
    send(
      packet: { address: string; args?: OscArgument[] },
      address?: string,
      port?: number,
    ): void
    open(): void
    close(): void
  }

  const osc: { UDPPort: typeof UDPPort }
  export default osc
}
