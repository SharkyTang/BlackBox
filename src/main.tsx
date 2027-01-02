import mini from './assets/mini.png'
import { createRoot } from 'react-dom/client'
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode, type KeyboardEvent } from 'react'
import { useDesk, type Mode } from './app/useDesk'
import { Editor, Icon } from './components/Editor'
import { useMascot, Mascot } from './mascot'
import { usePwa } from './platform/pwa'
import { codecModes } from './core/codecs'
import { classicModes } from './core/classic'
import './themes/base.css'
import './themes/desktop.css'
import './themes/mobile.css'
import { About } from './components/About'
import { StartMenu, Shortcuts } from './components/XP'
import { Dock, LinkActions, MobileLinks, OfflineLink, StatusLinks } from './components/Links'
import type { Destination } from './app/author'
import './themes/links.css'

function pref(key: string) {
  try {
    return localStorage.getItem('blackbox.' + key)
  } catch {
    return null
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('blackbox.' + key, value)
  } catch {
    /* preferences optional */
  }
}
function media(query: string) {
  const [yes, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const q = matchMedia(query)
    const sync = () => set(q.matches)
    q.addEventListener('change', sync)
    return () => q.removeEventListener('change', sync)
  }, [query])
  return yes
}
const initial = pref('theme')
const natural =
  /Macintosh|iPad|iPhone|iPod/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
    ? 'aqua'
    : 'xp'
const choices = { auto: '跟随设备', xp: 'Windows XP', aqua: 'Mac OS X Aqua' }
type Skin = keyof typeof choices
const titles: Record<string, string> = {
  skin: '换肤',
  settings: '设置',
  methods: '编码方式',
  variant: '转换说明',
  help: '使用帮助',
  install: '安装 BLACKBOX',
  shortcuts: '快捷键',
  about: '关于 BLACKBOX',
  update: '发现新版本',
  close: '关闭窗口',
  new: '新建消息',
  trash: '清空当前内容',
  offline: '复制链接',
  reset: '恢复默认外观',
}
function moveChoice(e: KeyboardEvent<HTMLElement>) {
  if (
    !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) ||
    !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
  )
    return
  const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]'))
  const index = buttons.indexOf(e.target)
  if (index < 0) return
  e.preventDefault()
  buttons[
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? buttons.length - 1
        : (index + buttons.length + (['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1)) % buttons.length
  ].focus()
}
function Modal({ kind, close, children }: { kind: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>(
      kind === 'about' ? 'header button' : 'section button:not(:disabled)',
    )?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={kind === 'about' ? 'panel about-panel' : 'panel'}
      aria-label={titles[kind]}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={kind === 'about' ? undefined : moveChoice}
    >
      <div>
        <header>
          {titles[kind]}
          <button onClick={close} aria-label="关闭对话框">
            ×
          </button>
        </header>
        <section>{children}</section>
      </div>
    </dialog>
  )
}
function Clock() {
  const [now, set] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 10000)
    return () => clearInterval(id)
  }, [])
  return <time>{now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</time>
}

function App() {
  const [skin, setSkin] = useState<Skin>(initial === 'xp' || initial === 'aqua' ? initial : 'auto')
  const theme = skin === 'auto' ? natural : skin
  const xp = theme === 'xp'
  const mobile = media('(max-width:699.98px)')
  const [reduce, setReduce] = useState(pref('reduce') === 'true')
  const reduced = media('(prefers-reduced-motion: reduce)') || reduce
  const { state, fire } = useMascot(reduced)
  const d = useDesk(fire),
    pwa = usePwa()
  const [panel, setPanel] = useState(''),
    [menu, setMenu] = useState('')
  const [hidden, setHidden] = useState(false),
    [max, setMax] = useState(false)
  const [pos, position] = useState({ x: 0, y: 0 })
  const win = useRef<HTMLElement>(null)
  const prior = useRef<HTMLElement | null>(null)
  const drag = useRef<{ x: number; y: number; w: number; h: number; l: number; t: number }>(null)
  const count = d.answer?.count
  const exposed = xp && !mobile && (hidden || pos.y > 35 || pos.x > 30)
  const [offlineTo, setOfflineTo] = useState<Destination>()
  const parentSettings = useRef<number | null>(null)
  const lastField = useRef<HTMLElement | null>(null)
  const focusField = () => {
    const field = lastField.current
    if (field?.isConnected && !field.closest('[hidden]')) field.focus({ preventScroll: true })
    else d.inputEl.current?.focus({ preventScroll: true })
  }
  const closePanel = () => {
    setOfflineTo(undefined)
    if (panel === 'about' && parentSettings.current !== null) {
      const top = parentSettings.current
      parentSettings.current = null
      setPanel('settings')
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLDialogElement>('dialog.panel[aria-label="设置"]')
        if (el) {
          el.querySelector<HTMLButtonElement>('[data-about]')?.focus({ preventScroll: true })
          el.scrollTop = top
        }
      })
      return
    }
    setPanel('')
    const trigger = prior.current
    requestAnimationFrame(() => {
      if (!document.querySelector('dialog[open]') && trigger?.isConnected)
        trigger.focus({ preventScroll: true })
    })
  }
  const open = (kind: string) => {
    if (!panel) {
      parentSettings.current = null
      const active = document.activeElement as HTMLElement | null
      if (menu)
        prior.current = document.querySelector<HTMLElement>(
          '.sysmenu [aria-expanded=true],.start[aria-expanded=true]',
        )
      else if (
        active?.matches('button,a,input,textarea') &&
        !(kind === 'skin' && active.matches('.palette') && prior.current?.matches('textarea,input'))
      )
        prior.current = active
      if (kind === 'about' && (active?.closest('.dock') || prior.current?.closest('.dock')) && !hidden)
        prior.current = lastField.current?.isConnected ? lastField.current : d.inputEl.current
    }
    if (kind === 'about' && panel === 'settings') {
      parentSettings.current = document.querySelector('dialog.panel')?.scrollTop ?? 0
    }
    setOfflineTo(undefined)
    setMenu('')
    setPanel(kind)
  }
  function offlineLink(to: Destination) {
    if (!panel) open('offline')
    setOfflineTo(to)
  }
  useLayoutEffect(() => {
    if (offlineTo) document.querySelector<HTMLButtonElement>('.offline-link button')?.focus()
  }, [offlineTo])
  const pickSkin = (s: Skin) => {
    setSkin(s)
    save('theme', s)
    closePanel()
  }
  const show = () => {
    setHidden(false)
    setMenu('')
    position({ x: 0, y: 0 })
    window.scrollTo(0, 0)
  }
  function restore() {
    if (hidden) show()
    else setMenu('')
    requestAnimationFrame(focusField)
  }
  function dismiss() {
    d.wipe()
    setHidden(true)
    setMenu('')
    setPanel('')
    position({ x: 0, y: 0 })
  }
  function close() {
    if (d.dirty && !d.secure) open('close')
    else dismiss()
  }
  function minimize() {
    setMenu('')
    if (d.secure) d.wipe()
    setHidden(true)
  }
  function maximize() {
    setMenu('')
    position({ x: 0, y: 0 })
    setMax(!max)
    window.scrollTo(0, 0)
  }
  function fresh() {
    d.clear()
    d.switchTab(false)
    d.select('hex')
    d.direction(false)
    setPanel('')
    show()
  }
  function method(m: Mode) {
    d.select(m)
    setPanel('')
    show()
    requestAnimationFrame(() => d.inputEl.current?.focus({ preventScroll: true }))
  }
  function demo() {
    setPanel('')
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLDetailsElement>('.cb-demo')
      if (el) {
        el.open = true
        el.scrollIntoView({ block: 'nearest' })
        el.querySelector('summary')?.focus()
      }
    })
  }
  function jump(id: string) {
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }
  useLayoutEffect(() => {
    const onResize = () => {
      position({ x: 0, y: 0 })
      setMenu('')
      if (matchMedia('(max-width:699.98px)').matches) setHidden(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return
      const action = e.target.closest<HTMLElement>('button,a')
      if (action && !action.closest('dialog,.popup')) {
        prior.current =
          action.matches('.palette') && document.activeElement?.matches('main input,main textarea')
            ? (document.activeElement as HTMLElement)
            : action
      }
      if (!e.target.closest('.sysmenu,.start,.popup')) setMenu('')
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.matches('[data-open=skin]'))
        prior.current = document.activeElement as HTMLElement
      if (e.isComposing || e.keyCode === 229 || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape' && menu) {
        setMenu('')
        document.querySelector<HTMLButtonElement>('[aria-expanded=true]')?.focus()
        return
      }
      if (hidden) return
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && d.secure && !d.composing) {
        e.preventDefault()
        void d.submit()
      }
      if (e.altKey && xp && ['f', 'e', 'v', 't', 'h'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        setMenu(['文件', '编辑', '查看', '工具', '帮助']['fevth'.indexOf(e.key.toLowerCase())])
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useLayoutEffect(() => {
    if (menu) document.querySelector<HTMLButtonElement>('.popup button:not(:disabled)')?.focus()
  }, [menu])
  useEffect(() => {
    const dismiss = () => {
      if (document.hidden) {
        setOfflineTo(undefined)
        parentSettings.current = null
        setMenu('')
        setPanel('')
      }
    }
    document.addEventListener('visibilitychange', dismiss)
    return () => document.removeEventListener('visibilitychange', dismiss)
  }, [])
  async function install() {
    setMenu('')
    setPanel('')
    if (!(await pwa.install())) open('install')
  }
  const installButton = !pwa.installed && <button onClick={install}>安装 BLACKBOX</button>
  const help = (
    <>
      <button onClick={() => open('help')}>使用帮助</button>
      <button onClick={() => open('shortcuts')}>快捷键</button>
      <button data-about onClick={() => open('about')}>
        关于 BLACKBOX
      </button>
    </>
  )
  const tools = (
    <>
      <button
        onClick={() => {
          show()
          open('methods')
        }}
      >
        编码方式
      </button>
      <button onClick={() => method('caesar')}>古典密码</button>
      <button
        onClick={() => {
          show()
          d.switchTab(true)
          setPanel('')
        }}
      >
        口令加密
      </button>
    </>
  )
  const settings = (
    <>
      <button onClick={() => open('skin')}>换肤</button>
      <button onClick={() => open('settings')}>设置</button>
    </>
  )
  const newMessage = () => (d.dirty ? open('new') : fresh())
  const menus: Record<string, ReactNode> = {
    开始: <StartMenu show={restore} open={open} />,
    BLACKBOX: (
      <>
        {settings}
        {installButton}
        <button data-about onClick={() => open('about')}>
          关于 BLACKBOX
        </button>
      </>
    ),
    文件: (
      <>
        <button onClick={newMessage}>新建消息</button>
        {installButton}
        <button onClick={close}>关闭窗口</button>
      </>
    ),
    编辑: (
      <>
        <button disabled={hidden || d.locked} onClick={d.paste}>
          粘贴
        </button>
        <button disabled={!d.output || hidden} onClick={d.copy}>
          复制结果
        </button>
        <button disabled={hidden} onClick={d.clear}>
          清空
        </button>
        {!d.secure && (
          <button disabled={hidden} onClick={d.example}>
            试试示例
          </button>
        )}
      </>
    ),
    查看: (
      <>
        {settings}
        <button onClick={maximize}>{max ? '还原' : '最大化'}</button>
      </>
    ),
    显示: (
      <>
        {settings}
        {tools}
      </>
    ),
    窗口: (
      <>
        {hidden ? (
          <button onClick={show}>重新打开</button>
        ) : (
          <>
            <button onClick={minimize}>最小化</button>
            <button onClick={maximize}>{max ? '还原' : '最大化'}</button>
            <button onClick={close}>关闭窗口</button>
          </>
        )}
      </>
    ),
    工具: tools,
    帮助: help,
  }
  const popup = (key: string) =>
    menu === key && (
      <div
        className={key === '开始' ? 'popup start-popup' : 'popup'}
        role="group"
        aria-label={key}
        onKeyDown={moveChoice}
        onClick={() => setMenu('')}
      >
        {menus[key]}
      </div>
    )
  const bar = (
    <nav className="sysmenu" aria-label="菜单">
      {!xp && (
        <button className="apple" onClick={() => open('about')} aria-label="关于 BLACKBOX">
          <Icon name="system" />
        </button>
      )}
      {(xp
        ? ['文件', '编辑', '查看', '工具', '帮助']
        : ['BLACKBOX', '文件', '编辑', '显示', '窗口', '帮助']
      ).map((key, i) => (
        <div key={key}>
          <button
            aria-expanded={menu === key}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setMenu(key)
              }
            }}
            onClick={() => setMenu(menu === key ? '' : key)}
          >
            {key}
            {xp ? '(' + 'FEVTH'[i] + ')' : ''}
          </button>
          {popup(key)}
        </div>
      ))}
    </nav>
  )
  const themes = Object.entries(choices).map(([s, name]) => (
    <button key={s} data-skin={s} aria-pressed={s === skin} onClick={() => pickSkin(s as Skin)}>
      {name}
      {skin === s ? ' ✓' : ''}
    </button>
  ))
  const variant = d.mode === 'mojibake' ? 'latin1' : d.mode === 'morse' ? 'extended' : null
  function options() {
    if (d.classic)
      return (
        <>
          <p>{d.current.hint} 仅供学习与娱乐。</p>
          <button onClick={demo}>打开逐步演示</button>
          <button
            onClick={() => {
              setPanel('')
              d.example()
            }}
          >
            试试示例
          </button>
        </>
      )
    if (!variant)
      return (
        <>
          <p>{d.hint}</p>
          <p>使用 UTF-8 处理文字。字节编码与 Unicode 码点都保留大小写和空格。</p>
          <button
            onClick={() => {
              setPanel('')
              d.example()
            }}
          >
            试试示例
          </button>
        </>
      )
    return (
      <>
        <p>{d.hint}</p>
        {variant === 'extended' ? (
          <p>标准模式支持 A–Z、0–9 和 . , : ? ' - / ( ) " = + @。中文请选扩展。</p>
        ) : (
          <p>每次转换均验证能否原样还原。无法保证所有历史乱码都能恢复。</p>
        )}
        {(variant === 'latin1' ? ['GBK', 'ISO-8859-1'] : ['标准摩斯', 'M1 扩展']).map((s, i) => (
          <button
            key={s}
            aria-pressed={d.options[variant] === !!i}
            onClick={() => {
              d.changeOptions({ ...d.options, [variant]: !!i })
              closePanel()
            }}
          >
            {variant === 'latin1' ? (d.decode ? s + ' → UTF-8' : 'UTF-8 → ' + s) : s}
          </button>
        ))}
      </>
    )
  }
  const panels: Record<string, ReactNode> = {
    skin: (
      <>
        <h3>换肤</h3>
        {themes}
        {mobile && (
          <>
            <h3>工具</h3>
            {tools}
            <button
              onClick={() => {
                d.clear()
                setPanel('')
              }}
            >
              清空
            </button>
            <button onClick={() => open('settings')}>设置</button>
            {installButton}
            <button onClick={() => open('shortcuts')}>快捷键</button>
            <h3>快捷方式</h3>
            <button onClick={() => open('help')}>使用帮助</button>
            <button data-about onClick={() => open('about')}>
              关于 BLACKBOX
            </button>
            <MobileLinks />
          </>
        )}
      </>
    ),
    settings: (
      <>
        <h3>外观</h3>
        {themes}
        <label>
          <input
            type="checkbox"
            checked={reduce}
            onChange={(e) => {
              setReduce(e.target.checked)
              save('reduce', String(e.target.checked))
            }}
          />{' '}
          减少动态（始终尊重系统设置）
        </label>
        <button onClick={() => open('reset')}>恢复默认外观</button>
        <h3>离线与安装</h3>
        <p>
          {pwa.ready ? '可离线使用' : '尚未确认离线缓存'} · {pwa.online ? '网络已连接' : '当前离线'}
        </p>
        {installButton}
        {help}
      </>
    ),
    reset: (
      <>
        <p>将跟随设备皮肤和系统动态偏好。编辑内容会保留。</p>
        <button
          onClick={() => {
            pickSkin('auto')
            setReduce(false)
            save('reduce', 'false')
          }}
        >
          恢复默认外观
        </button>
      </>
    ),
    methods: (
      <>
        <div className="jump">
          <button onClick={() => jump('fun-list')}>趣味编码</button>
          <button onClick={() => jump('classic-list')}>古典密码</button>
        </div>
        {([codecModes, classicModes] as const).map((group, i) => (
          <div className="mode-list" key={i} id={i ? 'classic-list' : 'fun-list'}>
            <h3>{i ? '古典密码 · 仅供学习与娱乐' : '趣味编码'}</h3>
            {group.map((m) => (
              <button
                key={m.id}
                data-mode={m.id}
                aria-pressed={!d.secure && m.id === d.mode}
                onClick={() => method(m.id)}
              >
                {m.name}
              </button>
            ))}
          </div>
        ))}
      </>
    ),
    variant: options(),
    help: (
      <>
        <h3>传递文字</h3>
        <p>
          选择编码方式，输入原文后复制暗号。接收方选择相同方式和参数，切到解码再粘贴。交换键可就地反向转换。浏览器输入框可能把
          CRLF 统一为 LF。
        </p>
        <h3>古典密码</h3>
        <p>
          从编码方式选择工具，在编辑区下方展开逐步演示。{d.classic ? d.current.hint : ''}{' '}
          趣味编码和古典密码仅供学习与娱乐，不能保护隐私。
        </p>
        <h3>口令加密</h3>
        <p>
          和对方通过其他方式约定一条足够长、独一无二的口令。只发送密文。忘记口令无法找回。请留意剪贴板、截图和已解锁的设备。
        </p>
        <p>
          切后台时删除口令和解密结果，待加密草稿最多保留 60
          秒。清空、切换加解密方向、最小化或离开口令页会清除私密内容。系统剪贴板、浏览器及密码管理器可能保留副本。
        </p>
        <p>
          BB1 只保护消息内容，无法隐藏联系人和时间，也不能防范受控设备或不可信网页。项目未经独立安全审计。
        </p>
        {installButton}
      </>
    ),
    shortcuts: (
      <p>
        Tab 依次聚焦，方向键切换页签、方向和菜单项，Enter 确认，Esc 返回。Ctrl / ⌘ + Enter
        提交口令操作。使用系统快捷键正常复制与粘贴。
      </p>
    ),
    about: <About close={closePanel} reduced={reduced} theme={theme} />,
    trash: (
      <>
        <p>将清除当前工作区的输入、结果和临时口令。此操作无法撤销，外观设置和离线缓存会保留。</p>
        <button onClick={closePanel}>取消</button>
        <button
          onClick={() => {
            setPanel('')
            d.clear()
          }}
        >
          确认清空
        </button>
      </>
    ),
    offline: <button onClick={closePanel}>关闭</button>,
    install: (
      <>
        <h3>添加到主屏幕</h3>
        <p>iPhone 或 iPad 请在 Safari 打开，点分享，再选“添加到主屏幕”。</p>
        <p>
          在支持安装的电脑或 Android
          浏览器里，通过地址栏或菜单选择安装应用或添加到主屏幕。若没有此项，可继续使用网页版。
        </p>
        <p>
          {pwa.ready ? '离线缓存已就绪，可离线使用。' : '请联网首次加载，在设置中确认可离线使用后再断网。'}
        </p>
      </>
    ),
    new: (
      <>
        <p>新建将清除当前内容。</p>
        <button onClick={fresh}>清除并新建</button>
      </>
    ),
    close: (
      <>
        <p>关闭将丢弃当前草稿。</p>
        <button onClick={dismiss}>丢弃并关闭</button>
      </>
    ),
    update: (
      <>
        <p>刷新会清空所有编辑内容。请先处理草稿。</p>
        <button onClick={pwa.update}>更新并刷新</button>
        <button onClick={closePanel}>稍后</button>
      </>
    ),
  }
  return (
    <LinkActions.Provider value={offlineLink}>
      <div
        data-reduced={reduced}
        className={
          'desktop ' +
          theme +
          (hidden ? ' window-hidden' : '') +
          (max ? ' max' : '') +
          (d.secure ? ' secure' : d.classic ? ' classic' : '')
        }
        data-ready={pwa.ready}
      >
        <aside className="wall" aria-hidden="true">
          <div />
          {exposed && (
            <div className="cloud-field">
              {Array.from({ length: 15 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          )}
        </aside>
        {exposed && <Shortcuts />}
        {!xp && bar}
        <main
          className="window"
          onFocusCapture={(e) => {
            if (e.target.matches('textarea,input')) lastField.current = e.target
          }}
          hidden={hidden && !mobile}
          ref={win}
          style={{ transform: pos.x || pos.y ? 'translate(' + pos.x + 'px,' + pos.y + 'px)' : undefined }}
        >
          <header
            className="titlebar"
            onDoubleClick={(e) => {
              if (!(e.target as Element).closest('button')) maximize()
            }}
            onPointerDown={(e) => {
              if (max || e.button !== 0 || (e.target as Element).closest('button')) return
              const r = win.current!.getBoundingClientRect()
              drag.current = {
                x: e.clientX - pos.x,
                y: e.clientY - pos.y,
                w: r.width,
                h: r.height,
                l: r.left - pos.x,
                t: r.top - pos.y,
              }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              const a = drag.current
              if (!a) return
              position({
                x: Math.round(Math.max(-a.l, Math.min(innerWidth - a.l - a.w, e.clientX - a.x))),
                y: Math.round(
                  Math.max((xp ? 0 : 32) - a.t, Math.min(innerHeight - a.t - 100, e.clientY - a.y)),
                ),
              })
            }}
            onLostPointerCapture={() => (drag.current = null)}
          >
            <b>{xp && <img src={mini} alt="" />}BLACKBOX</b>
            <div className="win-buttons">
              {(xp ? ['min', 'max', 'close'] : ['close', 'min', 'max']).map((k) => (
                <button
                  key={k}
                  className={'win-' + k}
                  onClick={k === 'min' ? minimize : k === 'max' ? maximize : close}
                  aria-label={k === 'min' ? '最小化' : k === 'max' ? (max ? '还原' : '最大化') : '关闭窗口'}
                />
              ))}
            </div>
          </header>
          {xp && bar}
          <div className="hero">
            <div className="brand">
              <span className="mascot">
                <Mascot state={state} theme={theme} />
              </span>
              <h1>BLACKBOX</h1>
            </div>
            <div className="banner" role="img" aria-label="两台笑脸电脑在云间传递信封" />
            <button className="palette" data-open="skin" onClick={() => open('skin')} aria-label="换肤">
              <Icon name="palette" />
              <span>换肤</span>
            </button>
            <button className="gear" onClick={() => open('settings')}>
              <Icon name="settings" />
              设置
            </button>
          </div>
          <div
            className="tabs"
            role="tablist"
            aria-label="功能"
            onKeyDown={(e) => {
              if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
                e.preventDefault()
                d.switchTab(!d.secure)
                e.currentTarget.querySelectorAll('button')[+!d.secure].focus()
              }
            }}
          >
            {['趣味编码', '口令加密'].map((t, i) => (
              <button
                role="tab"
                data-tab={i ? 'secure' : 'fun'}
                aria-selected={!!i === d.secure}
                tabIndex={!!i === d.secure ? 0 : -1}
                key={t}
                onClick={() => d.switchTab(!!i)}
              >
                <Icon name={i ? 'lock' : 'fun'} />
                {t}
              </button>
            ))}
          </div>
          <Editor d={d} open={open} />
          <footer className="status">
            <span title={pwa.ready ? '离线缓存已就绪' : '仅在本机处理'}>
              <i />
              本地模式
            </span>
            {count && (
              <>
                <span>
                  {count.chars} 个{count.han ? '汉字' : '字符'}
                </span>
                <span>{count.bytes} 字节</span>
              </>
            )}
            {d.secure && !mobile && (d.output || d.password || (!d.decode && d.input)) && (
              <span>{d.seconds} 秒后清除</span>
            )}
            {!pwa.online && <span>离线</span>}
            {pwa.waiting && (
              <button data-update onClick={() => open('update')}>
                有更新
              </button>
            )}
            <StatusLinks online={pwa.online} about={() => open('about')} />
          </footer>
        </main>
        {hidden && !xp && (
          <button className="reopen" onClick={restore}>
            <img src={mini} alt="" />
            重新打开 BLACKBOX
          </button>
        )}
        {xp ? (
          <div className="taskbar">
            <button
              className="start"
              aria-expanded={menu === '开始'}
              onKeyDown={(e) => {
                if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault()
                  setMenu('开始')
                }
              }}
              onClick={() => setMenu(menu === '开始' ? '' : '开始')}
            >
              <Icon name="system" />
              开始
            </button>
            {popup('开始')}
            <button
              className={hidden ? 'task reopen' : 'task'}
              aria-label={hidden ? '重新打开 BLACKBOX' : '最小化 BLACKBOX'}
              onClick={hidden ? restore : minimize}
            >
              <img src={mini} alt="" />
              BLACKBOX
            </button>
            <span>中</span>
            <Icon name="sound" />
            <Clock />
          </div>
        ) : (
          <Dock empty={!d.dirty && !d.busy} restore={restore} open={open} />
        )}
        {panel && (
          <Modal kind={panel} key={panel} close={closePanel}>
            {offlineTo && <OfflineLink key={offlineTo} to={offlineTo} />}
            {panels[panel]}
          </Modal>
        )}
      </div>
    </LinkActions.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
