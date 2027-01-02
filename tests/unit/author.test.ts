import { describe, it, expect } from 'vitest'
import { author, publicProfile } from '../../src/app/author'
describe('Public author links', () => {
  it('preserves a dated zero and rejects unknown counts', () => {
    const initial = { ...author, repoStars: 0, starsUpdatedAt: '2027-01-01' }
    expect(publicProfile(initial).repoStars).toBe(0)
    for (const count of [undefined, -1, 0.5, Infinity, NaN]) {
      expect(publicProfile({ ...initial, repoStars: count }).repoStars).toBeUndefined()
    }
    for (const date of ['', '2027-02-30', 'unknown', undefined]) {
      expect(publicProfile({ ...initial, starsUpdatedAt: date }).repoStars).toBeUndefined()
    }
  })
  it('disables placeholders and dependencies', () => {
    expect(publicProfile({ authorName: 'Sharky' })).toEqual({
      authorName: 'Sharky',
      repoUrl: '',
      douyinProfileUrl: '',
      issuesUrl: '',
      repoStars: undefined,
      starsUpdatedAt: undefined,
    })
    for (const repoUrl of [
      '',
      'https://github.com/author',
      'http://github.com/example/app',
      'https://example.org/x/y',
      'https://github.com/x/y?z',
      'https://user@github.com/x/y',
    ]) {
      const result = publicProfile({ ...author, repoUrl })
      expect([result.repoUrl, result.issuesUrl, result.repoStars]).toEqual(['', '', undefined])
    }
    expect(publicProfile({ ...author, issuesUrl: author.repoUrl + '/new' }).issuesUrl).toBe('')
  })
  it('allows public profile paths only', () => {
    for (const douyinProfileUrl of [
      '',
      'https://www.douyin.com/user/self',
      'https://www.douyin.com/user/Sharky',
      author.douyinProfileUrl + '?a',
      author.douyinProfileUrl + '#example',
      'https://www.douyin.com/video/12345',
    ]) {
      expect(publicProfile({ ...author, douyinProfileUrl }).douyinProfileUrl).toBe('')
    }
  })
})
