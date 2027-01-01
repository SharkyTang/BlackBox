import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const site = 'dist/'
const html = readFileSync(site + 'index.html', 'utf8').replace(
  '<head>',
  `<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">`,
)
writeFileSync(site + 'index.html', html)
const files = readdirSync(site, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath.replace(/^dist\/?/, '') + '/' + f.name)
  .map((f) => f.replace(/^\//, ''))
  .sort()
if (
  files.some((f) => !/^((assets|icons)\/[\w.-]+\.(png|svg|woff|css|js)|app.webmanifest|index.html)$/.test(f))
)
  throw Error('Unexpected file in dist')
const worker = readFileSync('src/platform/sw.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const f of files) hash.update(f).update(readFileSync(site + f))
const key = hash.digest('hex').slice(0, 16)
writeFileSync(site + 'sw.js', `const version='${key}', files=${JSON.stringify(files)};\n` + worker)
console.log(files.length, 'static files, version', key)
