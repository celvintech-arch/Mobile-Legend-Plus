import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Screen Wake Lock opsional (zero dependency) agar layar HP kedua / floating window
 * tidak mati sendiri saat fase draft. Aman bila browser tidak mendukung `wakeLock`.
 */
export function useWakeLock() {
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.wakeLock) &&
    typeof navigator.wakeLock.request === 'function'

  const [enabled, setEnabled] = useState(false)
  const sentinelRef = useRef(null)
  const enabledRef = useRef(false)
  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  const release = useCallback(async () => {
    const sentinel = sentinelRef.current
    sentinelRef.current = null
    if (sentinel) {
      try {
        await sentinel.release()
      } catch {
        // Abaikan jika OS sudah melepas wake lock
      }
    }
  }, [])

  const acquire = useCallback(async () => {
    if (!supported) return false
    try {
      if (sentinelRef.current && !sentinelRef.current.released) return true
      const sentinel = await navigator.wakeLock.request('screen')
      if (!enabledRef.current) {
        try {
          await sentinel.release()
        } catch {
          // Abaikan jika sudah dilepas
        }
        return false
      }
      sentinelRef.current = sentinel
      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) sentinelRef.current = null
      })
      return true
    } catch {
      return false
    }
  }, [supported])

  useEffect(() => {
    if (!enabled) {
      release()
      return undefined
    }
    let active = true
    acquire().then((ok) => {
      if (!ok && active) setEnabled(false)
    })

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        acquire().then((ok) => {
          if (!ok && active) setEnabled(false)
        })
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisibility)
      release()
    }
  }, [enabled, acquire, release])

  const toggle = useCallback(() => {
    if (!supported) return
    setEnabled((v) => !v)
  }, [supported])

  return { supported, enabled, toggle }
}
