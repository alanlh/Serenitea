import { useEffect, useRef, useState } from 'react'

declare const __APP_VERSION__: string
export const appVersion = __APP_VERSION__
const interval = 30 * 60 * 1000
const registrationUrl = new URL('./sw.js', document.baseURI)
const scopeUrl = new URL('./', document.baseURI)
export const appScope = scopeUrl.pathname

export function usePwa() {
  const [online, setOnline] = useState(navigator.onLine)
  const [ready, setReady] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [checking, setChecking] = useState(false)
  const [applying, setApplying] = useState(false)
  const [issue, setIssue] = useState('')
  const registration = useRef<ServiceWorkerRegistration>()
  const activeCheck = useRef(false)
  const requestedWorker = useRef<ServiceWorker>()
  const applyTimeout = useRef<number>()
  const checkRef = useRef<() => void>(() => {})

  useEffect(() => {
    let disposed = false
    const updateNetwork = () => setOnline(navigator.onLine)
    window.addEventListener('online', updateNetwork)
    window.addEventListener('offline', updateNetwork)
    const sw = navigator.serviceWorker

    function onControllerChange() {
      setReady(sw.controller?.scriptURL === registrationUrl.href)
      if (requestedWorker.current && sw.controller === requestedWorker.current) {
        window.clearTimeout(applyTimeout.current)
        window.location.reload()
        return
      }
      setWaiting(Boolean(registration.current?.waiting))
    }

    function watchInstall(worker: ServiceWorker | null) {
      if (!worker) return
      function handleState() {
        if (disposed) return
        if (worker?.state === 'installed') {
          setWaiting(Boolean(registration.current?.waiting && sw.controller))
          setIssue('')
        }
        if (worker?.state === 'redundant') {
          setWaiting(Boolean(registration.current?.waiting))
          if (!registration.current?.waiting) setIssue('The app files could not be downloaded. Try checking again.')
        }
      }
      worker.addEventListener('statechange', handleState)
      handleState()
    }

    async function check() {
      if (!registration.current || activeCheck.current || requestedWorker.current) return
      if (!navigator.onLine) {
        setIssue('Reconnect to check for updates.')
        return
      }
      activeCheck.current = true
      setChecking(true)
      setIssue('')
      try {
        await registration.current.update()
        if (!disposed) setWaiting(Boolean(registration.current.waiting && sw.controller))
      } catch {
        if (!disposed) setIssue('Could not check for updates. Try again when the connection is stable.')
      } finally {
        activeCheck.current = false
        if (!disposed) setChecking(false)
      }
    }

    function whenVisible() {
      if (document.visibilityState === 'visible' && navigator.onLine) void check()
    }

    const connect = async () => {
      // Reuse an existing registration on offline launches without requesting sw.js first.
      try {
        const matching = await sw.getRegistration(registrationUrl.href)
        const existing = matching?.scope === scopeUrl.href ? matching : undefined
        const current = existing ?? await sw.register(registrationUrl.href, { updateViaCache: 'none' })
        if (disposed) return
        registration.current = current
        current.addEventListener('updatefound', () => watchInstall(current.installing))
        watchInstall(current.installing)
        onControllerChange()
        if (existing) whenVisible()
      } catch {
        if (!disposed) setIssue('Offline setup could not finish. Reopen the app on a stable connection.')
      }
    }

    if (import.meta.env.PROD && sw) {
      sw.addEventListener('controllerchange', onControllerChange)
      document.addEventListener('visibilitychange', whenVisible)
      window.addEventListener('online', whenVisible)
      window.addEventListener('pageshow', whenVisible)
      const timer = window.setInterval(whenVisible, interval)
      checkRef.current = () => void check()
      void connect()
      return () => {
        disposed = true
        window.clearInterval(timer)
        window.clearTimeout(applyTimeout.current)
        sw.removeEventListener('controllerchange', onControllerChange)
        document.removeEventListener('visibilitychange', whenVisible)
        window.removeEventListener('pageshow', whenVisible)
        window.removeEventListener('online', whenVisible)
        window.removeEventListener('online', updateNetwork)
        window.removeEventListener('offline', updateNetwork)
      }
    }
    setIssue(import.meta.env.DEV ? 'Offline setup is available in production builds.' : 'This browser cannot set up offline launch here.')
    return () => {
      window.removeEventListener('online', updateNetwork)
      window.removeEventListener('offline', updateNetwork)
    }
  }, [])

  function apply() {
    const worker = registration.current?.waiting
    if (!worker || requestedWorker.current) return
    setApplying(true)
    requestedWorker.current = worker
    worker.postMessage({ type: 'SKIP_WAITING' })
    applyTimeout.current = window.setTimeout(() => {
      requestedWorker.current = undefined
      setApplying(false)
      setWaiting(Boolean(registration.current?.waiting))
      setIssue('The update did not finish. Close and reopen the app when you are ready.')
    }, 15000)
  }

  return { online, ready, waiting, checking, applying, issue, check: () => checkRef.current(), apply }
}

export type PwaState = ReturnType<typeof usePwa>

export async function storageStatus(request: boolean) {
  try {
    const storage = navigator.storage
    if (!storage?.persisted || !storage.persist) return 'Storage protection is unavailable on this browser.'
    const persistent = await storage.persisted() || (request && await storage.persist())
    return persistent ? 'Browser storage protection is on.' : 'Browser storage protection is off.'
  } catch {
    return 'Browser storage protection could not be checked.'
  }
}
