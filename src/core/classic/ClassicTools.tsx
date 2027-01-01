import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, KeyboardEvent } from 'react'
import { alphabet, classicModes, wheelNames } from './engine'
import type { ClassicResult, ClassicOptions, ClassicId, ClassicStep } from './engine'
import './classic.css'

type Props = {
  id: ClassicId
  options: ClassicOptions
  onChange: (next: ClassicOptions) => void
  decode: boolean
  result: ClassicResult | null
}
const labels = Array.from(alphabet)
const wrap = (n: number) => ((n % 26) + 26) % 26
const part = (text: string) =>
  text === ' '
    ? '空格'
    : text === '\n'
      ? '换行'
      : text === '\t'
        ? '制表符'
        : text.length > 32
          ? '长字素'
          : text

export function ClassicParams({ id, options: o, decode, result, onChange }: Props) {
  const [pick, setPick] = useState('A')
  const edit = (patch: Partial<ClassicOptions>) => onChange({ ...o, ...patch })
  const setShift = (value: number) => edit({ shift: value })
  const textField = (key: 'key' | 'start' | 'rings' | 'plugboard', label: string) => (
    <label>
      {label}
      <input
        type="text"
        lang="en"
        value={o[key]}
        onChange={(event) => edit({ [key]: event.target.value })}
        className={'cb-field cb-' + key}
        placeholder={key === 'plugboard' ? '可留空，如 AB CD' : key === 'key' ? 'A–Z' : 'AAA'}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
      />
    </label>
  )
  return (
    <section aria-label="古典密码参数" className="cb-zone cb-params">
      <strong>古典密码 · {classicModes.find((mode) => mode.id === id)?.name}</strong>
      {id === 'caesar' && (
        <>
          <label>
            位移
            <select value={o.shift} onChange={(event) => setShift(Number(event.target.value))}>
              {labels.map((letter, n) => (
                <option key={letter} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <input
            type="range"
            min={0}
            max={25}
            value={o.shift}
            aria-label="调整位移"
            onChange={(event) => setShift(Number(event.target.value))}
          />
          <strong className="cb-pair">A → {alphabet[wrap(decode ? -o.shift : o.shift)]}</strong>
        </>
      )}
      {id === 'vigenere' && (
        <>
          {textField('key', '密钥')}
          <span>仅 A–Z，循环使用，忽略大小写。</span>
        </>
      )}
      {id === 'atbash' && (
        <>
          <label>
            镜像配对
            <select value={pick} onChange={(event) => setPick(event.target.value)}>
              {labels.map((letter) => (
                <option key={letter}>{letter}</option>
              ))}
            </select>
          </label>
          <strong className="cb-pair">
            {pick} ↔ {alphabet[25 - alphabet.indexOf(pick)]}
          </strong>
        </>
      )}
      {id === 'rail-fence' && (
        <>
          <label>
            轨数
            <select value={o.rails} onChange={(event) => edit({ rails: Number(event.target.value) })}>
              {Array.from({ length: 31 }, (_, n) => (
                <option key={n}>{n + 2}</option>
              ))}
            </select>
          </label>
          <span>从第一轨向下，抵达末轨后折返。</span>
        </>
      )}
      {id === 'bacon26' && <span>26 字母版 · A 表示 0，B 表示 1。每组五位，用 / 分词。</span>}
      {id === 'enigma' && (
        <>
          <div className="cb-wheel-select">
            转子
            {o.rotors.map((rotor, i) => (
              <select
                key={i}
                value={rotor}
                aria-label={'左中右'[i] + '转子'}
                onChange={(event) =>
                  edit({ rotors: o.rotors.map((r, j) => (j === i ? event.target.value : r)) })
                }
              >
                {wheelNames.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            ))}
          </div>
          <label>
            反射器
            <select value={o.reflector} onChange={(event) => edit({ reflector: event.target.value })}>
              <option>B</option>
              <option>C</option>
            </select>
          </label>
          {textField('rings', '环位')}
          {textField('start', '初始窗位')}
          {textField('plugboard', '插线')}
          <span>
            末窗 <strong className="cb-pair">{result?.end ?? '—'}</strong>
          </span>
        </>
      )}
      <span className="cb-notice">仅供学习与娱乐</span>
    </section>
  )
}

function Dial({
  shift,
  decode,
  setShift,
}: {
  shift: number
  decode: boolean
  setShift: (n: number) => void
}) {
  const start = useRef<{ angle: number; shift: number } | null>(null)
  const sign = decode ? -1 : 1
  const angle = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2)
  }
  const keyMove = (event: KeyboardEvent) => {
    const values: Record<string, number> = {
      ArrowRight: wrap(shift + 1),
      ArrowUp: wrap(shift + 1),
      ArrowLeft: wrap(shift - 1),
      ArrowDown: wrap(shift - 1),
      Home: 0,
      End: 25,
    }
    if (Object.hasOwn(values, event.key)) {
      event.preventDefault()
      setShift(values[event.key])
    }
  }
  return (
    <figure className="cb-dial">
      <svg
        viewBox="-130 -130 260 260"
        role="slider"
        tabIndex={0}
        aria-label="双层字母盘"
        aria-valuemin={0}
        aria-valuemax={25}
        aria-valuenow={shift}
        aria-valuetext={'位移 ' + shift + '，A 对应 ' + alphabet[wrap(sign * shift)]}
        onKeyDown={keyMove}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          start.current = { angle: angle(event), shift }
        }}
        onLostPointerCapture={() => {
          start.current = null
        }}
        onPointerMove={(event) => {
          if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
          const delta = Math.round(((angle(event) - start.current.angle) * 13) / Math.PI)
          setShift(wrap(start.current.shift - sign * delta))
        }}
      >
        <circle r="128" stroke="#123257" fill="#315b98" strokeWidth="2" />
        <circle r="102" stroke="#143968" fill="#f6faff" strokeWidth="2" />
        <circle r="72" stroke="#8a9fc1" fill="#dcecff" strokeWidth="2" />
        <path d="M-14 -126 L14 -126 8 -73 -8 -73Z" fill="#ffbd39" />
        {labels.map((letter, i) => (
          <g transform={'rotate(' + (i * 360) / 26 + ')'} key={letter}>
            <text y="-109" fill={i === 0 ? '#162c4d' : 'white'}>
              {letter}
            </text>
            <text y="-82" fill="#142e57">
              {alphabet[wrap(i + sign * shift)]}
            </text>
          </g>
        ))}
        <text y="9" fill="#16325b" fontSize="28">
          A → {alphabet[wrap(sign * shift)]}
        </text>
      </svg>
      <figcaption>拖动内盘或按方向键调整位移</figcaption>
    </figure>
  )
}

function MirrorPairs({ current }: { current?: ClassicStep }) {
  const [manual, setManual] = useState<string>()
  useEffect(() => setManual(undefined), [current])
  const selected = manual
    ? manual
    : current && /^[A-Za-z]$/.test(current.from)
      ? current.from.toUpperCase()
      : 'A'
  const pair = alphabet[25 - alphabet.indexOf(selected)]
  return (
    <div className="cb-mirror">
      <strong>
        {selected} ↔ {pair}
      </strong>
      <div>
        {labels.map((letter) => (
          <button
            type="button"
            key={letter}
            aria-pressed={letter === selected}
            onClick={() => setManual(letter)}
            className={letter === selected ? 'primary' : letter === pair ? 'cb-partner' : ''}
          >
            {letter}
          </button>
        ))}
      </div>
    </div>
  )
}

function Table({ steps, active, keyRow }: { steps: ClassicStep[]; active: number; keyRow: boolean }) {
  const start = Math.max(0, active - 4)
  const visible = steps.slice(start, start + 7)
  const rows = (keyRow ? ['from', 'key', 'to'] : ['from', 'to']) as ('from' | 'key' | 'to')[]
  return (
    <table className="cb-align">
      <tbody>
        {rows.map((row) => (
          <tr key={row}>
            <th scope="row">{{ from: '输入', key: '密钥', to: '结果' }[row]}</th>
            {visible.map((s, i) => (
              <td key={i} className={start + i === active ? 'cb-hit' : ''}>
                {s[row] ? part(s[row]!) : '·'}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Rails({ rails, current, steps }: { rails: number; current?: ClassicStep; steps: ClassicStep[] }) {
  const begin = Math.max(0, (current?.column ?? 0) - 5)
  const firstRail = Math.max(0, Math.min(rails - 6, (current?.row ?? 0) - 2))
  const visible = steps.filter((s) => s.column! >= begin && s.column! < begin + 10)
  return (
    <div className="cb-rails">
      {Array.from({ length: Math.min(6, rails) }, (_, i) => firstRail + i).map((row) => (
        <div key={row}>
          <b>{row + 1}</b>
          {visible
            .filter((s) => s.row === row)
            .map((s) => (
              <span
                style={{ gridColumn: s.column! - begin + 2 }}
                className={s === current ? 'cb-hit' : ''}
                key={s.column}
              >
                {s.from === ' ' ? '␣' : part(s.from)}
              </span>
            ))}
        </div>
      ))}
    </div>
  )
}

function RotorTrace({ current, options }: { current?: ClassicStep; options: ClassicOptions }) {
  const [left, middle, right] = options.rotors
  const parts = [
    '按键',
    '插线',
    right,
    middle,
    left,
    '反射 ' + options.reflector,
    left,
    middle,
    right,
    '插线',
  ]
  const visible = current?.windows ?? options.start.toUpperCase()
  return (
    <div className="cb-machine">
      <div className="cb-windows">
        当前窗位
        {options.rotors.map((rotor, i) => (
          <span key={i}>
            <small>{rotor}</small>
            <strong key={visible[i]} data-moving={!!current}>
              {visible[i]}
            </strong>
          </span>
        ))}
      </div>
      <div className="cb-path" aria-label="信号路径，依次经过各转子和反射器，再经转子返回">
        {parts.map((partName, i) => (
          <div key={i}>
            <small>{partName}</small>
            <b>{current?.path?.[i] ?? '·'}</b>
          </div>
        ))}
      </div>
      <div className="cb-lamps" aria-label="按键灯">
        {['QWERTZUIO', 'ASDFGHJK', 'PYXCVBNML'].map((row) => (
          <div key={row}>
            {Array.from(row, (letter) => (
              <span key={letter} className={current?.to === letter ? 'cb-lit' : ''}>
                {letter}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ClassicDemo(props: Props) {
  const { id, result, options, decode, onChange } = props
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [full, setFull] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const steps = result?.steps ?? []
  const total = steps.length
  const current = steps[position - 1]
  const name = classicModes.find((m) => m.id === id)?.name
  const progress = Math.min(position, total)
  const seek = (next: number) => {
    setPlaying(false)
    setPosition(Math.max(0, Math.min(total, next)))
  }
  useEffect(() => {
    setPlaying(false)
    setPosition(0)
  }, [id, options, decode, result?.text])
  useEffect(() => {
    if (!playing) return
    if (position >= total) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setPosition(position + 1), 750)
    return () => clearTimeout(timer)
  }, [position, playing, total])
  useEffect(() => {
    function pause() {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  useEffect(() => {
    if (full) modal.current?.showModal()
  }, [full])
  const content = (
    <div className="cb-presentation">
      <div className="cb-controls">
        <button type="button" disabled={!progress} onClick={() => seek(progress - 1)}>
          上一步
        </button>
        <button
          type="button"
          disabled={!total}
          className="primary"
          onClick={() => {
            if (!playing && progress >= total) setPosition(0)
            setPlaying(!playing)
          }}
        >
          {playing ? '暂停' : '播放'}
        </button>
        <button type="button" disabled={progress >= total} onClick={() => seek(progress + 1)}>
          下一步
        </button>
        <button type="button" disabled={!progress && !playing} onClick={() => seek(0)}>
          复位
        </button>
        <span>
          {progress} / {total}
          {result && result.total > total ? '（仅演示前 ' + total + ' 步）' : ''}
        </span>
        {!full && (
          <button ref={expand} type="button" onClick={() => setFull(true)}>
            全屏
          </button>
        )}
      </div>
      <div className="cb-scene">
        {id === 'caesar' && (
          <Dial
            shift={options.shift}
            decode={decode}
            setShift={(shift) => {
              if (options.shift !== shift) onChange({ ...options, shift })
            }}
          />
        )}
        <div className="cb-lesson">
          <div className="cb-event">
            {current ? (
              <>
                <strong>
                  {part(current.from)} → {part(current.to)}
                </strong>{' '}
                {current.detail}
              </>
            ) : total ? (
              '点击播放或下一步，查看每一步的变换。'
            ) : (
              '输入有效内容后可逐步演示。'
            )}
          </div>
          {id === 'atbash' && <MirrorPairs current={current} />}
          {id === 'enigma' && result && <RotorTrace current={current} options={options} />}
          {id === 'rail-fence' && total > 0 && (
            <Rails steps={steps} current={current} rails={options.rails} />
          )}
          {id === 'bacon26' && current && (
            <div className="cb-bits">
              {Array.from(decode ? current.from : current.to, (ch, i) => (
                <span key={i}>
                  {ch}
                  <b>{ch === 'A' ? '0' : '1'}</b>
                </span>
              ))}
            </div>
          )}
          {(id === 'vigenere' || id === 'caesar') && total > 0 && (
            <Table steps={steps} active={position - 1} keyRow={id === 'vigenere'} />
          )}
        </div>
      </div>
    </div>
  )
  return (
    <details
      className="cb-zone cb-demo"
      onToggle={(event) => {
        if (!event.currentTarget.open) setPlaying(false)
      }}
    >
      <summary>
        {name} · 逐步演示{id === 'caesar' ? '与字母盘' : ''}
      </summary>
      {full ? (
        <dialog
          className="cb-full"
          ref={modal}
          aria-label={name + '演示'}
          onClose={() => {
            setPlaying(false)
            setFull(false)
            requestAnimationFrame(() => expand.current?.focus())
          }}
        >
          <div className="cb-bar">
            <strong>{name} · 逐步演示</strong>
            <button type="button" autoFocus onClick={() => modal.current?.close()}>
              退出全屏
            </button>
          </div>
          {content}
        </dialog>
      ) : (
        content
      )}
    </details>
  )
}
