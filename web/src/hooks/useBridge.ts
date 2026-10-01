import { useEffect, useRef, useState } from 'react'
import { BridgeClient } from '../lib/bridge'
import type { BridgeFrame, DispatchFrame, UpdatedFrame } from '../types'

type Options = {
  slug: string | null
  token: string | null
  enabled: boolean
  forwarding: boolean
  epoch?: number
  onDispatch?: (frame: DispatchFrame) => void
  onUpdated?: (frame: UpdatedFrame) => void
}

export function useBridge(opts: Options) {
  const [connected, setConnected] = useState(false)
  const clientRef = useRef<BridgeClient | null>(null)
  const optsRef = useRef(opts)
  optsRef.current = opts
  const forwardingRef = useRef(opts.forwarding)
  forwardingRef.current = opts.forwarding

  useEffect(() => {
    if (!opts.enabled || !opts.slug || !opts.token) {
      clientRef.current?.disconnect()
      clientRef.current = null
      setConnected(false)
      return
    }
    const client = new BridgeClient(opts.slug, opts.token, {
      onStatus: setConnected,
      onFrame: (frame: BridgeFrame) => {
        if (frame.type === 'event:dispatch') {
          optsRef.current.onDispatch?.(frame as DispatchFrame)
        }
        if (frame.type === 'event:updated') {
          optsRef.current.onUpdated?.(frame as UpdatedFrame)
        }
      },
    })
    client.setForwarding(forwardingRef.current)
    client.connect()
    clientRef.current = client
    return () => {
      client.disconnect()
      if (clientRef.current === client) {
        clientRef.current = null
      }
    }
  }, [opts.enabled, opts.slug, opts.token, opts.epoch])

  useEffect(() => {
    forwardingRef.current = opts.forwarding
    clientRef.current?.setForwarding(opts.forwarding)
  }, [opts.forwarding])

  return { connected }
}
