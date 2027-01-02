import { author } from '../app/author'
import mailbox from '../assets/mini.png'
import palette from '../assets/xp-palette.png'
import settings from '../assets/xp-settings.png'
import github from '../assets/xp-short-repo.png'
import douyin from '../assets/xp-short-douyin.png'
import { External } from './Links'
import '../themes/xp.css'

const destinations = [
  { to: 'repo', label: 'GitHub 仓库', icon: github },
  { to: 'douyin', label: '抖音主页', icon: douyin },
] as const

function ShortcutEmblem({ src }: { src: string }) {
  return (
    <span className="xp-emblem" aria-hidden="true">
      <img src={src} draggable={false} alt="" />
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
        <rect x="1.5" y="1.5" width="27" height="27" rx="2" fill="#fafafa" stroke="#354369" strokeWidth="2" />
        <path d="M10 6H23V19L19 15L12 22L14 25H10L7 22V18L14 10Z" fill="#034abc" />
      </svg>
    </span>
  )
}

export function Shortcuts() {
  return (
    <nav className="xp-shortcuts" aria-label="桌面快捷方式">
      {destinations.map((item) => (
        <External key={item.to} to={item.to} className="xp-shortcut" desktopShortcut>
          <ShortcutEmblem src={item.icon} />
          <span className="xp-shortcut-name">{item.label}</span>
        </External>
      ))}
    </nav>
  )
}

function Letter() {
  return (
    <svg className="xp-letter" viewBox="0 0 64 44" aria-hidden="true">
      <rect x="2" y="2" width="60" height="39" rx="2" fill="#fff9e9" stroke="#271f17" strokeWidth="2.5" />
      <path d="M4 38L31 17L60 38" fill="#fff0d4" stroke="#d6b287" strokeWidth="2" />
      <path d="M4 4L32 25L60 4" fill="#fffdf5" stroke="#785331" strokeWidth="2" />
      <path d="M26 20H28V18H31L33 20L35 18H38V20H39V24L33 29L26 24Z" fill="#e81005" />
    </svg>
  )
}

export function StartMenu({ show, open }: { show: () => void; open: (kind: string) => void }) {
  return (
    <>
      <div className="xp-start-author">
        <img src={mailbox} alt="" draggable={false} />
        <strong>{author.authorName}</strong>
      </div>
      <div className="xp-start-columns">
        <div className="xp-start-programs">
          <button type="button" className="xp-entry" onClick={show}>
            <img src={mailbox} alt="" draggable={false} />
            BLACKBOX
          </button>
          <hr />
          {destinations.map((item) => (
            <External key={item.to} to={item.to} className="xp-entry">
              <img src={item.icon} alt="" draggable={false} />
              {item.label}
            </External>
          ))}
          <button type="button" className="xp-entry" onClick={() => open('about')}>
            <Letter />
            关于 BLACKBOX
          </button>
        </div>
        <div className="xp-start-tools">
          <button type="button" className="xp-entry" onClick={() => open('skin')}>
            <img src={palette} alt="" draggable={false} />
            换肤
          </button>
          <button type="button" className="xp-entry" onClick={() => open('settings')}>
            <img src={settings} alt="" draggable={false} />
            设置
          </button>
          <button type="button" className="xp-entry" onClick={() => open('help')}>
            <span className="xp-help-emblem" aria-hidden="true">
              ?
            </span>
            使用帮助
          </button>
        </div>
      </div>
    </>
  )
}
