import { it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { About } from '../../src/components/About'
import { Shortcuts, StartMenu } from '../../src/components/XP'
import { Dock, MobileLinks, StatusLinks } from '../../src/components/Links'

vi.mock('../../src/app/author', () => ({
  author: { authorName: 'Sharky', repoUrl: '', douyinProfileUrl: '', issuesUrl: '' },
  destinations: { repo: '', douyin: '', issues: '' },
}))

it('renders disabled unpublished actions and omits QR, copy, issues and stars when not configured', () => {
  const idle = () => {}
  for (const element of [
    <About theme="xp" reduced close={idle} />,
    <About theme="aqua" reduced close={idle} />,
    <StatusLinks online about={idle} />,
    <MobileLinks />,
    <Dock empty open={idle} restore={idle} />,
    <StartMenu open={idle} show={idle} />,
    <Shortcuts />,
  ]) {
    const markup = renderToStaticMarkup(element)
    expect(markup.match(/<button[^>]*disabled[^>]*待配置/g)?.length).toBe(2)
    expect(markup).not.toMatch(/<a\s|扫码访问抖音|反馈问题|复制主页链接|star-counter/)
  }
})
