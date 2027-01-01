import { useEffect, useState } from 'react'
type Prompt = Event & { prompt: () => Promise<void> }
let pending: Prompt | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  pending = e as Prompt
})
export function usePwa() {
  const [installed, setInstalled] = useState(
    () =>
      matchMedia('(display-mode: standalone)').matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone,
  )
  const [ready, setReady] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [waiting, setWaiting] = useState<ServiceWorker>()
  useEffect(() => {
    const change = () => setOnline(navigator.onLine)
    const installed = () => setInstalled(true)
    window.addEventListener('appinstalled', installed)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          const update = () => {
            if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting)
          }
          update()
          const watch = () => reg.installing?.addEventListener('statechange', update)
          watch()
          reg.addEventListener('updatefound', watch)
          const check = () => {
            if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => {})
          }
          document.addEventListener('visibilitychange', check)
          return navigator.serviceWorker.ready
        })
        .then(async (reg) => {
          if (reg.scope !== new URL('.', location.href).href) return
          const channel = new MessageChannel()
          channel.port1.onmessage = (e) => {
            setReady(e.data === true)
            channel.port1.close()
          }
          reg.active?.postMessage('READY', [channel.port2])
        })
        .catch(() => setReady(false))
    }
    return () => {
      window.removeEventListener('appinstalled', installed)
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])
  function update() {
    if (!waiting) return
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
    waiting.postMessage('APPLY')
  }
  async function install() {
    if (!pending) return false
    const p = pending
    pending = undefined
    try {
      await p.prompt()
      return true
    } catch {
      return false
    }
  }
  return { online, ready, installed, install, waiting, update }
}
