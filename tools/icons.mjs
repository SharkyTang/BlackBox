// Regenerate the local installation icons directly from the production artwork.
import ts from 'typescript'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { mkdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'
const source = await readFile('src/mascot/Artwork.tsx', 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
  },
})
const moduleText = outputText.replace(
  /from ['"](react(?:\/jsx-runtime)?)['"]/g,
  (_, specifier) => 'from ' + JSON.stringify(import.meta.resolve(specifier)),
)
const { Artwork } = await import('data:text/javascript;base64,' + Buffer.from(moduleText).toString('base64'))
const mascot = renderToStaticMarkup(createElement(Artwork, { model: 'mobile' }))
await mkdir('public/icons', { recursive: true })
for (const file of ['180', '192', '512', 'maskable']) {
  const size = file === 'maskable' ? 512 : Number(file)
  const inset = file === 'maskable' ? 105 : 52
  const icon = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="#0365e2"/><stop offset=".42" stop-color="#68c8ff"/><stop offset=".75" stop-color="#d6edff"/><stop offset="1" stop-color="#81b7ff"/></linearGradient></defs>
    <rect width="512" height="512" fill="url(#sky)"/>
    <path fill="#fff" opacity=".7" d="M0 314h34v-30h31v-24h24v24h24v30h25v22H0zM512 242h-32v-23h-30v-20h-37v32h-12v31h111z"/>
    <g transform="translate(${inset} ${inset + 10}) scale(${1 - inset / 256})">${mascot}</g>
  </svg>`
  await sharp(Buffer.from(icon), { density: 216 }).resize(size, size).png().toFile(`public/icons/${file}.png`)
}
const mini = renderToStaticMarkup(createElement(Artwork, { model: 'xp' }))
await sharp(Buffer.from(mini), { density: 200 })
  .resize(96, 96, { fit: 'contain', background: '#0000' })
  .png()
  .toFile('src/assets/mini.png')
