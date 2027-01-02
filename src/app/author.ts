// Only public build-time values. No runtime lookups, device or editor state.
type PublicProfile = {
  authorName: string
  repoUrl?: string
  douyinProfileUrl?: string
  issuesUrl?: string
  repoStars?: number
  starsUpdatedAt?: string
}

export function publicProfile(input: PublicProfile) {
  const repoUrl = /^https:\/\/github\.com\/[\w-]+\/[\w-]+(?:\.[\w-]+)*$/.test(input.repoUrl ?? '')
    ? input.repoUrl!
    : ''
  const douyinProfileUrl = /^https:\/\/www\.douyin\.com\/user\/MS4wLj[A-Za-z0-9_-]{16,128}$/.test(
    input.douyinProfileUrl ?? '',
  )
    ? input.douyinProfileUrl!
    : ''
  const issuesUrl = repoUrl && input.issuesUrl === repoUrl + '/issues' ? input.issuesUrl : ''
  const date = input.starsUpdatedAt ?? ''
  const validSnapshot =
    !!repoUrl &&
    Number.isSafeInteger(input.repoStars) &&
    input.repoStars! >= 0 &&
    /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  return {
    authorName: input.authorName.trim(),
    repoUrl,
    douyinProfileUrl,
    issuesUrl,
    repoStars: validSnapshot ? input.repoStars : undefined,
    starsUpdatedAt: validSnapshot ? date : undefined,
  }
}

const repoUrl = 'https://github.com/SharkyTang/BlackBox'
export const author = publicProfile({
  authorName: 'Sharky',
  repoUrl,
  douyinProfileUrl: 'https://www.douyin.com/user/MS4wLjABAAAAz7MazCRkwNHJjazQ1ZY_JJ4BGJ2i66A0thya-NtlHUY',
  issuesUrl: repoUrl + '/issues',
  // Optional snapshot from the public repository metadata, UTC.
  repoStars: 0,
  starsUpdatedAt: '2027-01-01',
})
export const destinations = {
  repo: author.repoUrl,
  douyin: author.douyinProfileUrl,
  issues: author.issuesUrl,
}
export type Destination = keyof typeof destinations
