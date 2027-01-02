import { useEffect, useMemo, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'
import { version } from '../../package.json'
import { author } from '../app/author'
import { Mascot, useMascot } from '../mascot'
import { Brand, CopyUrl, External } from './Links'
import '../themes/about.css'

type AboutProps = { close: () => void; reduced: boolean; theme: 'xp' | 'aqua' }

function Sky() {
  return (
    <div className="about-sky" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 56 21" shapeRendering="crispEdges">
          <path
            fill="#dcf0ff"
            d="M1 17v-4h3v-2h5V8h5V6h7V4h3V2h3V0h9v2h3v3h2v4h6v2h4v2h4v4h-5v2h-9v1H13v-1H5v-2z"
          />
          <path
            fill="#fff"
            d="M3 15v-3h2v-2h4v2h3V8h3V6h6V4h3V2h3V0h9v2h3v3h2v4h6v2h4v2h3v2h-6v-2h-5v1h-3V9h-4V7h-3V5h-3v2h-3v5h-5v2h-4v-3h-3v4h-4v-1H7v1z"
          />
          <path fill="#eff8ff" d="M20 11h4V7h2V5h8v2h2v3h3v4h-5v-2h-5v3h-8zm-5 5h4v2h-4z" />
          <path
            fill="#bde1ff"
            d="M1 16h5v1h7v-1h3v2h8v-2h5v1h10v-2h4v2h6v-1h6v2h-5v1h-9v1h-6v1H20v-1h-7v-1H5v-1H1z"
          />
        </svg>
      ))}
    </div>
  )
}

function ProfileCode() {
  const [expanded, setExpanded] = useState(false)
  const details = useRef<HTMLDetailsElement>(null)
  const image = useMemo(() => {
    if (!expanded) return null
    const code = qrcode(0, 'M')
    code.addData(author.douyinProfileUrl, 'Byte')
    code.make()
    // Four white modules on each side of the ordinary QR symbol.
    const size = (code.getModuleCount() + 8) * 4
    return { src: code.createDataURL(4, 16), size }
  }, [expanded])
  useEffect(() => {
    if (expanded) details.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded])
  return (
    <details className="about-scan" ref={details} onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>扫码访问抖音</summary>
      {image && (
        <div className="about-scan-body">
          <img
            className="about-qr"
            src={image.src}
            width={image.size}
            height={image.size}
            alt="抖音个人主页二维码"
          />
          <External to="douyin" className="about-qr-link">
            访问抖音主页 ↗
          </External>
        </div>
      )}
    </details>
  )
}

export function About({ close, reduced, theme }: AboutProps) {
  // This instance only blinks. It never receives editor or clipboard events.
  const { state } = useMascot(reduced)
  return (
    <div className="about-content">
      <div className="about-logo">
        <Sky />
        <span className="about-mascot">
          <Mascot state={state} theme={theme} />
        </span>
        <h2>BLACKBOX</h2>
      </div>
      <div className="about-intro">
        <p className="about-tagline">给朋友写一封只有你们懂的信。</p>
        <p className="about-note">
          <span>趣味编码与古典密码适合游戏和学习。</span>
          <span>私密消息请使用口令加密。</span>
        </p>
        {author.authorName && (
          <p className="about-credit" lang="en">
            Designed &amp; Developed by <strong>{author.authorName}</strong>
          </p>
        )}
      </div>
      <div className="about-sites">
        <External to="repo" className="about-site">
          <Brand to="repo" />
          <span>查看 GitHub 仓库 ↗</span>
        </External>
        <External to="douyin" className="about-site">
          <Brand to="douyin" />
          <span>访问抖音主页 ↗</span>
        </External>
      </div>
      <div className="about-actions">
        {author.douyinProfileUrl && (
          <CopyUrl to="douyin" className="about-copy">
            <i aria-hidden="true" className="icon i-copy" />
            复制主页链接
          </CopyUrl>
        )}
        {author.issuesUrl && (
          <External to="issues" className="about-issues">
            <i aria-hidden="true" className="icon i-mail" />
            反馈问题 ↗
          </External>
        )}
      </div>
      {author.douyinProfileUrl && <ProfileCode />}
      <footer className="about-footer">
        <span>
          {author.authorName && <>© {author.authorName} </>}
          <small>v{version}</small>
        </span>
        <button type="button" className="primary about-close" onClick={close}>
          关闭
        </button>
      </footer>
    </div>
  )
}
