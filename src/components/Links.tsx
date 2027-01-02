import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { author, destinations, type Destination } from '../app/author'
import gitMark from '../assets/github.svg'
import douyinMark from '../assets/douyin.svg'
import { Icon } from './Editor'

const names = { repo: 'GitHub 仓库', douyin: '抖音主页', issues: '反馈问题' }
const tips = {
  repo: '在新窗口打开 BLACKBOX 仓库',
  douyin: '打开 ' + author.authorName + ' 的抖音主页',
  issues: '在新窗口打开 BLACKBOX 的问题反馈页',
}
type LinkProps = { to: Destination; className?: string; children: ReactNode }
export const LinkActions = createContext<(target: Destination) => void>(() => {})
const recent = new Map<Destination, number>()
export function External({
  to,
  className,
  children,
  desktopShortcut = false,
  label,
  title,
}: LinkProps & { desktopShortcut?: boolean; label?: string; title?: string }) {
  const offline = useContext(LinkActions)
  const href = destinations[to]
  const touch = useRef(false)
  if (!href)
    return (
      <button
        type="button"
        disabled
        className={className}
        title="待配置"
        aria-label={names[to] + ' · 待配置'}
      >
        {children}
        <small className="unavailable">待配置</small>
      </button>
    )
  function follow(e: MouseEvent<HTMLAnchorElement>) {
    const selectOnly = desktopShortcut && e.detail === 1 && e.button === 0 && !touch.current
    touch.current = false
    if (selectOnly) {
      e.preventDefault()
      e.currentTarget.focus({ preventScroll: true })
      return
    }
    if (e.button > 1) return
    if (!navigator.onLine) {
      e.preventDefault()
      offline(to)
      return
    }
    const now = performance.now()
    if (now - (recent.get(to) ?? -Infinity) < 650) e.preventDefault()
    else recent.set(to, now)
  }
  return (
    <a
      className={className}
      data-link={to}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      aria-label={label}
      title={title ?? tips[to]}
      onPointerDown={(e) => {
        touch.current = e.pointerType === 'touch' || e.pointerType === 'pen'
      }}
      onAuxClick={follow}
      onClick={follow}
    >
      {children}
    </a>
  )
}

export function Brand({ to }: { to: 'repo' | 'douyin' }) {
  return <img alt="" draggable={false} className="brand-icon" src={to === 'repo' ? gitMark : douyinMark} />
}
export function CopyUrl({ to, className, children }: LinkProps) {
  const [feedback, setFeedback] = useState<'manual' | 'done' | ''>('')
  const field = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (feedback === 'manual') {
      field.current?.focus()
      field.current?.select()
    }
    if (feedback === 'done') {
      const timer = window.setTimeout(() => setFeedback(''), 2400)
      return () => clearTimeout(timer)
    }
  }, [feedback])
  async function copy() {
    try {
      await navigator.clipboard.writeText(destinations[to])
      setFeedback('done')
    } catch {
      setFeedback('manual')
      field.current?.select()
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={!destinations[to]}
        onClick={copy}
        className={className}
        data-copy-url={to}
      >
        {children}
      </button>
      {feedback === 'done' && (
        <output role="status" className="link-done">
          已复制{names[to]}链接
        </output>
      )}
      {feedback === 'manual' && (
        <label className="manual-copy">
          请手动复制{names[to]}链接
          <input
            className="manual-url"
            value={destinations[to]}
            ref={field}
            readOnly
            onClick={(e) => e.currentTarget.select()}
          />
        </label>
      )}
    </>
  )
}
export function OfflineLink({ to }: { to: Destination }) {
  return (
    <div className="offline-link" role="status">
      <p>当前离线，可复制链接稍后访问</p>
      <CopyUrl to={to}>复制{names[to]}链接</CopyUrl>
    </div>
  )
}
export function StatusLinks({ online, about }: { online: boolean; about: () => void }) {
  const stars = online && author.repoStars !== undefined
  const snapshot = stars ? 'Star 快照 · ' + author.starsUpdatedAt + ' UTC' : ''
  return (
    <nav className="author-links" aria-label="作者与项目">
      <External to="repo" label={names.repo}>
        <Brand to="repo" />
        <b>{names.repo}</b>
        {stars && (
          <small className="star-counter" title={snapshot} aria-hidden="true">
            ★ {author.repoStars}
          </small>
        )}
        {stars && <em className="star-note">{snapshot}</em>}
      </External>
      <External to="douyin" label={names.douyin}>
        <Brand to="douyin" />
        <b>{names.douyin}</b>
      </External>
      {author.authorName && (
        <button className="byline" title="关于 BLACKBOX" aria-label="关于 BLACKBOX" onClick={about}>
          © {author.authorName}
        </button>
      )}
    </nav>
  )
}
export function MobileLinks() {
  return (
    <>
      {(['repo', 'douyin'] as const).map((to) => (
        <External key={to} to={to} className="quick-link">
          <Brand to={to} />
          {names[to]} ↗
        </External>
      ))}
    </>
  )
}

export function Dock({
  restore,
  open,
  empty,
}: {
  restore: () => void
  open: (kind: string) => void
  empty: boolean
}) {
  const slots = [
    { icon: 'finder', label: '返回 BLACKBOX', click: restore },
    { icon: 'safari', label: '使用帮助', click: () => open('help') },
    { icon: 'stamp', label: '作者名片 · 关于 BLACKBOX', click: () => open('about') },
    { icon: 'douyin', label: '抖音主页 ↗', to: 'douyin' },
    { icon: 'github', label: 'GitHub 仓库 ↗', to: 'repo' },
    { icon: 'trash', label: '清空当前内容', click: () => open('trash') },
  ] as const
  return (
    <nav className="dock" aria-label="Dock">
      {slots.map((item) => {
        const visual = (
          <>
            <Icon name={item.icon} />
            <span className="dock-tip" aria-hidden="true">
              {item.label}
            </span>
          </>
        )
        return 'to' in item ? (
          <External key={item.icon} to={item.to} className="dock-item" label={item.label} title="">
            {visual}
          </External>
        ) : (
          <button
            key={item.icon}
            onClick={item.click}
            className="dock-item"
            aria-label={item.label}
            disabled={item.icon === 'trash' && empty}
          >
            {visual}
          </button>
        )
      })}
    </nav>
  )
}
