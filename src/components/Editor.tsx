import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ClassicDemo, ClassicParams, type ClassicId } from '../core/classic'
import type { Desk } from '../app/useDesk'

export function Icon({ name }: { name: string }) {
  return <i aria-hidden="true" className={'icon i-' + name} />
}
type Open = (panel: string) => void
function Scrollbar({ area, value }: { area: RefObject<HTMLTextAreaElement | null>; value: string }) {
  const [y, setY] = useState(0)
  const [overflow, setOverflow] = useState(false)
  const drag = useRef<{ y: number; base: number } | null>(null)
  useLayoutEffect(() => {
    const t = area.current!
    const update = () => {
      setY(t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight))
      setOverflow(t.scrollHeight > t.clientHeight)
    }
    const observer = new ResizeObserver(update)
    observer.observe(t)
    t.addEventListener('scroll', update)
    update()
    return () => {
      t.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [area, value])
  const line = (dir: number) => area.current?.scrollBy({ top: dir * 56 })
  return (
    <div className="rail" aria-hidden="true">
      <button tabIndex={-1} title="上滚" onClick={() => line(-1)} />
      <div
        className={overflow ? 'track scrollable' : 'track'}
        onPointerDown={(e) => {
          const el = area.current!,
            rect = e.currentTarget.getBoundingClientRect()
          if (e.target === e.currentTarget)
            el.scrollTop = ((e.clientY - rect.y) / rect.height) * (el.scrollHeight - el.clientHeight)
          drag.current = { y: e.clientY, base: el.scrollTop }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const el = area.current!
          el.scrollTop =
            drag.current.base +
            ((e.clientY - drag.current.y) * (el.scrollHeight - el.clientHeight)) /
              (e.currentTarget.clientHeight * 0.65)
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div style={{ top: y * 65 + '%' }} />
      </div>
      <button tabIndex={-1} title="下滚" onClick={() => line(1)} />
    </div>
  )
}
function Pane({ d, out = false }: { d: Desk; out?: boolean }) {
  const { secure, decode } = d
  const code = out !== decode
  const id = out ? 'result' : 'source'
  const label = secure
    ? out
      ? decode
        ? '还原结果'
        : '生成的密文'
      : decode
        ? '收到的密文'
        : '要加密的原文'
    : code
      ? '暗号'
      : '原文'
  const value = out ? d.output : d.input
  const ref = out ? d.resultEl : d.inputEl
  const [focused, setFocused] = useState(false)
  const compact = secure && code && value.length > 15 && !focused
  return (
    <div className={'pane ' + (out ? 'right' : 'left')}>
      <header>
        <label htmlFor={id}>
          <Icon name={code ? 'mail' : 'pen'} />
          {label}
        </label>
        {secure && !out && (
          <button className="mobile-clear" onClick={d.clear}>
            <Icon name="clear" />
            清空
          </button>
        )}
        {secure && out && (d.output || d.password || (!d.decode && d.input)) && (
          <small className="mobile-timer">{d.seconds} 秒后清除</small>
        )}
        {!out && (
          <button className="mini-paste" onClick={d.paste}>
            <Icon name="mcopy" />
            粘贴
          </button>
        )}
      </header>
      <div className={'box ' + (code ? 'coded ' : '') + (compact ? 'compact' : '')}>
        <textarea
          id={id}
          ref={ref}
          value={value}
          readOnly={out}
          placeholder={
            out ? '' : secure ? (decode ? 'BB1.' : '请输入原文') : decode ? '请粘贴暗号' : '请输入原文'
          }
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          translate="no"
          aria-invalid={!out && !!d.problem}
          aria-describedby={d.problem ? 'feedback' : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={
            out ? undefined : (e) => d.edit(e.currentTarget.value, (e.nativeEvent as InputEvent).isComposing)
          }
          onCompositionStart={() => {
            if (!out) d.imeStart()
          }}
          onCompositionEnd={() => {
            if (!out) d.imeEnd()
          }}
          className={value.length > 60 ? 'long' : value.length > 22 ? 'medium' : ''}
        />
        {compact && (
          <span aria-hidden="true" className="short-code">
            {value.slice(0, 14)}...
          </span>
        )}
        <Scrollbar area={ref} value={value} />
      </div>
    </div>
  )
}
function Pass({ d }: { d: Desk }) {
  return (
    <div className="pass">
      <div className="pw-label">
        <label htmlFor="password">共享口令</label>
        {!d.decode && (
          <button className="generate" onClick={d.generate} disabled={!d.available}>
            随机生成
          </button>
        )}
      </div>
      <div className="pw-box">
        <input
          id="password"
          type={d.reveal ? 'text' : 'password'}
          value={d.password}
          onChange={(e) => d.editPassword(e.target.value)}
          autoComplete="new-password"
          autoCapitalize="off"
          spellCheck={false}
          autoCorrect="off"
          aria-describedby="pw-note"
          placeholder="请输入约定的口令"
        />
        <button
          aria-label={d.reveal ? '隐藏口令' : '显示口令'}
          aria-pressed={d.reveal}
          onClick={() => d.setReveal(!d.reveal)}
        >
          <Icon name="eye" />
        </button>
      </div>
      <span id="pw-note" className={d.weak || d.generated ? 'pw-warning' : 'sr'}>
        {d.weak
          ? '口令较弱，建议使用独一无二的长口令。'
          : d.generated
            ? '请另行保存口令，并通过其他渠道告知对方。'
            : '建议使用足够长、独一无二的口令。'}
      </span>
      <button className="primary" id="submit" onClick={d.submit} disabled={d.busy || !d.available}>
        {d.busy ? '处理中…' : d.decode ? '解密消息' : '加密消息'}
      </button>
    </div>
  )
}
function Direction({ d }: { d: Desk }) {
  const names = d.secure || d.classic ? ['加密', '解密'] : ['编码', '解码']
  return (
    <div
      className="directions"
      role="group"
      aria-label="方向"
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          d.direction(!d.decode)
          e.currentTarget.querySelectorAll('button')[+!d.decode].focus()
        }
      }}
    >
      {names.map((n, i) => (
        <button
          key={n}
          data-direction={i ? 'decode' : 'encode'}
          aria-pressed={!!i === d.decode}
          className={!!i === d.decode ? 'primary' : ''}
          onClick={() => d.direction(!!i)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
export function Editor({ d, open }: { d: Desk; open: Open }) {
  const { classic, options, secure, mode, decode, answer, notice, problem } = d
  const props = {
    id: mode as ClassicId,
    options: d.params,
    decode,
    result: answer?.demo ?? null,
    onChange: d.changeParams,
  }
  const message =
    problem ||
    notice ||
    (d.loading
      ? '本地转换中…'
      : secure
        ? !d.available
          ? '口令加密需要 HTTPS 或 localhost 及支持 Web Crypto 的浏览器。'
          : d.output && decode
            ? '原文将在无操作后清除，系统剪贴板可能同步。'
            : '只发送密文。请通过其他方式约定长口令，忘记后无法找回。'
        : answer?.warning || d.hint)
  return (
    <>
      <div className="tool">
        {!secure && (
          <>
            <div className="method">
              <label htmlFor="method">编码方式</label>
              <button
                className="select"
                id="method"
                data-open="methods"
                onClick={() => open('methods')}
                aria-haspopup="dialog"
              >
                {classic ? '古典密码 · ' : ''}
                {d.current.name}
              </button>
            </div>
            <button className="select variant" onClick={() => open('variant')} aria-haspopup="dialog">
              {classic
                ? '演示与说明'
                : mode === 'mojibake'
                  ? options.latin1
                    ? 'ISO-8859-1'
                    : 'GBK'
                  : mode === 'morse'
                    ? options.extended
                      ? 'M1 扩展'
                      : '标准摩斯'
                    : 'UTF-8'}
            </button>
            <span className="tool-divider" />
          </>
        )}
        <Direction d={d} />
      </div>
      {!secure && classic && <ClassicParams key={'params-' + mode} {...props} />}
      {d.locked ? (
        <div className="locked">
          <h2>私密草稿已遮蔽</h2>
          <p>{d.seconds} 秒后自动清除，恢复后请重新输入口令。</p>
          <button className="primary" onClick={d.restore}>
            恢复草稿
          </button>{' '}
          <button onClick={d.clear}>立即清除</button>
        </div>
      ) : (
        <div className="work">
          <Pane d={d} />
          {!secure && (
            <button aria-label="交换并反向转换" className="swap" disabled={!d.output} onClick={d.swap}>
              <Icon name="swap" />
            </button>
          )}
          {secure && <Pass d={d} />}
          <Pane d={d} out />
          <div className="edits">
            <button onClick={d.paste}>
              <Icon name="paste" />
              粘贴
            </button>
            <button onClick={d.clear}>
              <Icon name="clear" />
              清空
            </button>
          </div>
          <button
            id="copy"
            className="primary"
            title={secure && decode ? '系统剪贴板可能同步原文' : undefined}
            disabled={!d.output}
            onClick={d.copy}
          >
            <Icon name="copy" />
            复制{decode ? '原文' : secure ? '密文' : '暗号'}
          </button>
          <div
            id="feedback"
            className={
              'feedback ' +
              (problem ? 'invalid' : answer?.warning ? 'warning' : '') +
              (secure && d.available && !problem && (!notice || notice === '解密成功') ? ' hide-mobile' : '')
            }
          >
            <Icon name="info" />
            <span role="status">{message}</span>
            {!secure && (!d.input || mode === 'hex') && <button onClick={d.example}>试试示例</button>}
            {mode === 'morse' && !secure && !options.extended && (
              <button onClick={() => d.changeOptions({ ...options, extended: true })}>切到 M1 扩展</button>
            )}
            {!secure && (classic || mode === 'mojibake') && <button onClick={d.hex}>转到 UTF-8 HEX</button>}
          </div>
          {secure && !decode && (
            <div className="mobile-guide">只发送密文。口令请另行约定，忘记后无法找回。</div>
          )}
          {secure && (
            <div className="sr" role="status">
              {notice}
            </div>
          )}
        </div>
      )}
      {classic && !secure && <ClassicDemo key={'demo-' + mode} {...props} />}
    </>
  )
}
