/**
 * The licence text of everything the application ships.
 *
 *   npm run licenses
 *
 * electron-builder runs it too, before packing. It is a megabyte that changes
 * with every update, so it goes in the application and not in the repository.
 *
 * MIT, BSD, ISC and Apache all ask that their notice goes wherever the code
 * goes. The packages' own files do not reach the interface, which is bundled
 * and minified, so the notices are gathered here instead.
 *
 * Read from the lockfile rather than from what is installed, so the answer does
 * not depend on the machine. Packages for another system are left out.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const OUT = 'licenses/THIRD-PARTY-LICENSES.txt'
const NOTICE = /^(licen[cs]e|copying|notice|unlicense|third-?party)/i

function texts(folder) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && NOTICE.test(entry.name))
    .map((entry) => readFileSync(join(folder, entry.name), 'utf-8').replace(/\r\n?/g, '\n').trim())
}

function named(person) {
  return typeof person === 'string' ? person.replace(/\s*<[^>]*>/, '') : person?.name
}

function licenceOf({ license, licenses }) {
  const given = license ?? licenses
  const list = Array.isArray(given) ? given : [given]
  return list.map((l) => (typeof l === 'string' ? l : l?.type)).join(' OR ') || 'see text'
}

/** Every npm package that ships. */
export function packagesShipped() {
  const found = []
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf-8'))
  for (const [folder, entry] of Object.entries(packages)) {
    if (!folder || entry.dev || !existsSync(join(folder, 'package.json'))) continue
    const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf-8'))
    const source = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
    found.push({
      id: `${pkg.name} ${pkg.version}`,
      licence: licenceOf(pkg),
      // Some publish no licence file. What they do say is better than nothing.
      texts: texts(folder),
      author: named(pkg.author),
      source: source?.replace(/^git\+/, '').replace(/\.git$/, '')
    })
  }
  return found
}

/** Every crate in the sidecar. */
function cratesShipped() {
  const found = []
  const meta = JSON.parse(
    execFileSync('cargo', ['metadata', '--format-version', '1', '--locked'], {
      cwd: 'native',
      encoding: 'utf-8',
      maxBuffer: 1 << 28
    })
  )
  for (const crate of meta.packages) {
    if (!crate.source) continue
    found.push({
      id: `${crate.name} ${crate.version} (Rust)`,
      licence: crate.license,
      texts: texts(join(crate.manifest_path, '..')),
      author: crate.authors.map(named).join(', '),
      source: crate.repository
    })
  }
  return found
}

/** One file from many, with each text given once. */
export function listOf(found) {
  // Hundreds of packages share a few dozen texts, word for word.
  const groups = new Map()
  for (const item of found) {
    const text =
      item.texts.join('\n\n') ||
      `No licence file is published with this package. It declares: ${item.licence}.` +
        `${item.author ? `\nAuthor: ${item.author}` : ''}${item.source ? `\nSource: ${item.source}` : ''}`
    const group = groups.get(text) ?? new Set()
    group.add(`${item.id}: ${item.licence}`)
    groups.set(text, group)
  }

  const rule = '='.repeat(78)
  const sections = [...groups]
    .map(([text, ids]) => ({ text, ids: [...ids].sort() }))
    .sort((a, b) => (a.ids[0] < b.ids[0] ? -1 : 1))
    .map(({ text, ids }) => `${rule}\n${ids.join('\n')}\n${rule}\n\n${text}\n`)

  return `Licences of the packages and crates in Orrery.\nWritten by scripts/make-licenses.mjs. Do not edit.\n\n${sections.join('\n')}`
}

/** electron-builder's `beforePack`, and the command. */
export default function makeLicenses() {
  // No sidecar means no Rust on this machine, and nothing of it in the package.
  const crates = existsSync('resources/sidecar') ? cratesShipped() : []
  const found = [...packagesShipped(), ...crates]
  writeFileSync(OUT, listOf(found))
  console.log(`${OUT}: ${found.length} packages and crates`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) makeLicenses()
