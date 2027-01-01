import { useEffect, useState, useSyncExternalStore } from 'react'
import { Mailbox, type Frame } from './machine'
import { Artwork } from './Artwork'
import './mascot.css'

export function useMascot(reduced: boolean) {
  const [state, setState] = useState<Frame>({ action: 'idle', finish: false, revision: 0, reduced })
  const [mailbox] = useState(() => new Mailbox(setState, reduced))
  useEffect(() => {
    const sync = () => mailbox.setVisible(!document.hidden)
    const hide = () => mailbox.setVisible(false)
    sync()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', sync)
      mailbox.dispose()
    }
  }, [mailbox])
  useEffect(() => {
    mailbox.setReduced(reduced)
  }, [mailbox, reduced])
  return { state, fire: mailbox.fire }
}

const narrow = '(max-width: 699.98px)'
function subscribe(update: () => void) {
  const query = window.matchMedia(narrow)
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}
const read = () => window.matchMedia(narrow).matches
const labels = {
  idle: '',
  blink: '',
  input: '正在输入',
  encrypt: '正在加密',
  decrypting: '正在解密',
  decrypted: '解密成功',
  copy: '复制成功',
  error: '无法解密',
}

export function Mascot({ state, theme }: { state: Frame; theme: 'xp' | 'aqua' }) {
  const mobile = useSyncExternalStore(subscribe, read, () => false)
  const text = state.finish ? '加密成功' : labels[state.action]
  return (
    <span
      className="bb-mascot"
      data-action={state.action}
      data-finish={state.finish}
      data-still={state.reduced}
      aria-hidden="true"
    >
      <Artwork key={state.revision} model={mobile ? 'mobile' : theme} />
      {state.reduced && text && <span className="bb-caption">{text}</span>}
    </span>
  )
}
