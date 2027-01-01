import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { codecModes, type CodecId } from '../core/codecs'
import { classicModes, defaultClassic, type ClassicId } from '../core/classic/engine'
import { canSecure, generatePassword, validateSecure, runSecure } from '../core/secure'
import { type Answer, transform } from './transform'
import type { useMascot } from '../mascot'

export type Mode = CodecId | ClassicId
const ttl = 60_000
export function useDesk(fire: ReturnType<typeof useMascot>['fire']) {
  const [secure, setSecure] = useState(false)
  const [mode, setMode] = useState<Mode>('hex')
  const [params, setParams] = useState(defaultClassic)
  const [options, setOptions] = useState({ extended: false, latin1: false })
  const [input, setInput] = useState('')
  const [decode, setDecode] = useState(false)
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locked, setLocked] = useState(false)
  const [seconds, setSeconds] = useState(60)
  const [notice, setNotice] = useState('')
  const [composing, setComposing] = useState(false)
  const [generated, setGenerated] = useState(false)
  const ticket = useRef(0),
    inFlight = useRef(false),
    deadline = useRef(0),
    clipboard = useRef(0)
  const feedbackTimer = useRef<number>(0)
  const inputEl = useRef<HTMLTextAreaElement>(null),
    resultEl = useRef<HTMLTextAreaElement>(null)
  const classic = classicModes.some((m) => m.id === mode)
  const current = [...codecModes, ...classicModes].find((m) => m.id === mode)!
  const available = canSecure()
  const job = useMemo(
    () => (secure || composing ? null : { input, decode, params, options, id: mode, classic }),
    [secure, composing, input, decode, params, options, mode, classic],
  )
  const [asyncAnswer, setAsyncAnswer] = useState<{ job: typeof job; answer: Answer }>()
  const large = job && job.input.length > 4096
  const sync = useMemo(() => (job && !large ? transform(job) : null), [job, large])
  useEffect(() => {
    setAsyncAnswer(undefined)
    if (!job || !large) return
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => setAsyncAnswer({ job, answer: e.data })
    worker.onerror = () =>
      setAsyncAnswer({ job, answer: { text: '', error: '本地转换线程不可用，请重新加载。' } })
    worker.postMessage(job)
    return () => worker.terminate()
  }, [job, large])
  const answer = sync ?? (asyncAnswer?.job === job ? asyncAnswer?.answer : undefined)
  const output = secure ? result : (answer?.text ?? '')
  const problem = error || answer?.error
  const notify = useCallback((message: string, ms = 2700) => {
    clearTimeout(feedbackTimer.current)
    setNotice(message)
    if (message && ms) feedbackTimer.current = window.setTimeout(() => setNotice(''), ms)
  }, [])
  const cancel = useCallback(
    (reset = true) => {
      ticket.current++
      clipboard.current++
      inFlight.current = false
      setResult('')
      setError('')
      setBusy(false)
      notify('')
      if (reset) fire('reset')
    },
    [notify, fire],
  )
  const wipe = useCallback(() => {
    cancel()
    setInput('')
    setPassword('')
    setReveal(false)
    setLocked(false)
    setGenerated(false)
    setComposing(false)
    deadline.current = 0
  }, [cancel])
  function focus() {
    requestAnimationFrame(() => inputEl.current?.focus())
  }
  function clear() {
    wipe()
    if (classic) setParams(defaultClassic)
    focus()
  }
  function switchTab(value: boolean) {
    if (secure === value) return
    wipe()
    setDecode(false)
    setSecure(value)
    setParams(defaultClassic)
  }
  function select(id: Mode, keep = false) {
    const nextClassic = classicModes.some((m) => m.id === id)
    if (secure || (classic !== nextClassic && !keep)) {
      wipe()
      setDecode(false)
    } else cancel()
    if (mode !== id) setParams(defaultClassic)
    setMode(id)
    setSecure(false)
  }
  function hex() {
    select('hex', true)
    setDecode(false)
  }
  function direction(next: boolean) {
    if (decode === next) return
    if (secure) wipe()
    else cancel()
    setDecode(next)
  }
  function swap() {
    if (!output || secure) return
    cancel()
    setInput(output)
    setDecode(!decode)
    focus()
  }
  function example() {
    if (secure) return
    if (input && !window.confirm('使用示例替换当前输入？')) return
    cancel()
    setParams(defaultClassic)
    setDecode(false)
    setInput(current.example)
    fire('input')
    focus()
  }
  function edit(value: string, ime = false) {
    cancel(secure && inFlight.current)
    setInput(value)
    if (!ime && !composing) fire('input')
  }
  function editPassword(value: string) {
    cancel(inFlight.current || !!error || !!result)
    setPassword(value)
    setGenerated(false)
  }
  function generate() {
    if (password && !confirm('用新的随机口令替换现有口令？')) return
    editPassword(generatePassword())
    setReveal(true)
    setGenerated(true)
  }
  const touch = useCallback(() => {
    deadline.current = Date.now() + ttl
    setSeconds(60)
  }, [])
  const expire = useCallback(() => {
    wipe()
    notify('已自动清除私密内容。', 5000)
  }, [wipe, notify])
  function restore() {
    if (Date.now() >= deadline.current) {
      expire()
      return
    }
    setLocked(false)
    touch()
  }
  useLayoutEffect(() => {
    if (!secure) {
      const invalidate = () => {
        if (document.hidden) clipboard.current++
      }
      document.addEventListener('visibilitychange', invalidate)
      return () => document.removeEventListener('visibilitychange', invalidate)
    }
    const hide = () => {
      // Invalidate immediately, including pending clipboard and Web Crypto callbacks.
      flushSync(() => {
        cancel()
        setReveal(false)
        setPassword('')
        setGenerated(false)
        setComposing(false)
        if (!decode && input) {
          if (!locked) touch()
          setLocked(true)
        }
      })
    }
    function resume() {
      if (locked && Date.now() >= deadline.current) expire()
    }
    const change = () => (document.hidden ? hide() : resume())
    document.addEventListener('visibilitychange', change)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', change)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', resume)
    }
  }, [secure, decode, input, locked, cancel, touch, expire])
  useEffect(() => {
    if (!secure || (!password && !input && !result)) return
    const timed = !!password || !!result || (!decode && !!input)
    if (!timed) return
    if (!locked) touch()
    function tick() {
      const rest = deadline.current - Date.now()
      if (rest <= 0) {
        expire()
        return
      }
      setSeconds(Math.ceil(rest / 1000))
    }
    function activity(e: Event) {
      if (!locked && !document.hidden && e.isTrusted) {
        if (Date.now() >= deadline.current) expire()
        else touch()
      }
    }
    const clock = window.setInterval(tick, 500)
    document.addEventListener('keydown', activity)
    document.addEventListener('pointerdown', activity)
    return () => {
      clearInterval(clock)
      document.removeEventListener('keydown', activity)
      document.removeEventListener('pointerdown', activity)
    }
  }, [secure, decode, locked, password, input, result, touch, expire])
  useEffect(
    () => () => {
      ticket.current++
      clipboard.current++
      clearTimeout(feedbackTimer.current)
    },
    [],
  )
  async function submit() {
    if (!secure || locked || inFlight.current || composing || document.hidden) return
    cancel()
    const task = ticket.current
    try {
      validateSecure(input, password, decode)
      inFlight.current = true
      setBusy(true)
      fire(decode ? 'decrypting' : 'encrypt')
      const value = await runSecure(input, password, decode)
      if (ticket.current !== task || document.hidden) return
      if (Date.now() >= deadline.current) {
        expire()
        return
      }
      setResult(value)
      setReveal(false)
      touch()
      fire(decode ? 'decrypted' : 'encrypted')
      notify(decode ? '解密成功' : '加密成功')
    } catch (e) {
      if (ticket.current !== task) return
      const reason = e instanceof Error ? e.message : '操作失败，请重试。'
      setError(reason)
      fire(reason === '口令不正确或消息已损坏' ? 'error' : 'reset')
    } finally {
      if (ticket.current === task) {
        inFlight.current = false
        setBusy(false)
      }
    }
  }
  async function paste() {
    if (locked) return
    const n = ++clipboard.current
    try {
      const value = await navigator.clipboard.readText()
      if (n !== clipboard.current || document.hidden) return
      if (!value) {
        notify('剪贴板里没有文字。')
        return
      }
      edit(value)
      focus()
    } catch {
      if (n !== clipboard.current) return
      inputEl.current?.focus()
      inputEl.current?.select()
      notify('无法读取剪贴板，请长按或用系统粘贴。', 5000)
    }
  }
  async function copy() {
    if (!output || locked) return
    const n = ++clipboard.current
    const message = secure && decode ? '复制成功。系统剪贴板可能同步原文。' : '复制成功'
    try {
      await navigator.clipboard.writeText(output)
      if (n !== clipboard.current || document.hidden) return
      notify(message)
      fire('copy')
    } catch {
      if (n !== clipboard.current) return
      resultEl.current?.focus()
      resultEl.current?.select()
      fire('reset')
      notify('无法写入剪贴板，已选中结果，请手动复制。', 5000)
    }
  }
  const weak =
    password.length > 0 &&
    (Array.from(password.slice(0, 64)).length < 12 || new Set(password.slice(0, 100)).size < 5)
  const hint =
    mode === 'morse' && options.extended
      ? 'M1. 是 BLACKBOX 自定义扩展，按 UTF-8 HEX 转为摩斯，可逆。'
      : current.hint
  return {
    input,
    output,
    decode,
    secure,
    classic,
    params,
    options,
    mode,
    current,
    password,
    reveal,
    generated,
    locked,
    seconds,
    available,
    weak,
    problem,
    notice,
    busy,
    composing,
    answer,
    hint,
    loading: large && !answer,
    inputEl,
    resultEl,
    dirty: !!(input || password || output),
    select,
    hex,
    swap,
    clear,
    wipe,
    example,
    edit,
    editPassword,
    generate,
    restore,
    submit,
    paste,
    copy,
    direction,
    switchTab,
    notify,
    setReveal,
    imeStart: () => {
      cancel(false)
      setComposing(true)
    },
    imeEnd: () => {
      setComposing(false)
      fire('input')
    },
    changeParams: (p: typeof params) => {
      cancel()
      setParams(p)
    },
    changeOptions: (o: typeof options) => {
      cancel()
      setOptions(o)
    },
  }
}
export type Desk = ReturnType<typeof useDesk>
