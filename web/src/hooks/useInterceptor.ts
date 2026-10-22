import { useCallback, useEffect, useState } from 'react'
import { isInterceptorAvailable, pingInterceptor } from '../lib/interceptor'

export function useInterceptor() {
  const [available, setAvailable] = useState<boolean>(() => isInterceptorAvailable())

  const check = useCallback(async (timeoutMs = 300): Promise<boolean> => {
    const isAvail = await pingInterceptor(timeoutMs)
    setAvailable(isAvail)
    return isAvail
  }, [])

  useEffect(() => {
    let mounted = true
    if (!available) {
      void pingInterceptor(300).then((isAvail) => {
        if (mounted) {
          setAvailable(isAvail)
        }
      })
    }

    const handler = () => {
      if (mounted) {
        setAvailable(true)
      }
    }
    window.addEventListener('wireshed:interceptor-ready', handler)
    return () => {
      mounted = false
      window.removeEventListener('wireshed:interceptor-ready', handler)
    }
  }, [available])

  return { available, check }
}
