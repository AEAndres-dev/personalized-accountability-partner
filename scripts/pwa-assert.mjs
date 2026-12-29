import { existsSync, readFileSync } from 'node:fs'

const failures = []
const check = (ok, message) => {
  if (!ok) failures.push(message)
}

function pngSize(file) {
  const buf = readFileSync(file)
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

function icoHasRealSize(file) {
  const buf = readFileSync(file)
  if (buf.toString('hex', 0, 4) !== '00000100') return false
  const count = buf.readUInt16LE(4)
  for (let i = 0; i < count; i++) {
    const offset = 6 + 16 * i
    let width = buf[offset]
    let height = buf[offset + 1]
    if (width === 0) width = 256
    if (height === 0) height = 256
    if (width > 1 && height > 1) return true
  }
  return false
}

const icons = [
  ['public/icons/icon-192.png', 192],
  ['public/icons/icon-512.png', 512]
]

for (const [file, size] of icons) {
  if (!existsSync(file)) {
    failures.push(`missing ${file}`)
    continue
  }
  const dim = pngSize(file)
  if (!dim) failures.push(`${file} is not a PNG`)
  else if (dim.width !== size || dim.height !== size) {
    failures.push(`${file} is ${dim.width}x${dim.height}, expected ${size}x${size}`)
  }
}

const favicon = 'public/favicon.ico'
if (!existsSync(favicon)) failures.push('missing public/favicon.ico')
else if (!icoHasRealSize(favicon)) failures.push('public/favicon.ico has no icon larger than 1x1')

if (!existsSync('public/offline.html')) {
  failures.push('missing public/offline.html (navigateFallback target)')
} else if (readFileSync('public/offline.html', 'utf8').trim().length === 0) {
  failures.push('public/offline.html is empty')
}

const manifestPath = 'dist/manifest.webmanifest'
if (!existsSync(manifestPath)) {
  failures.push(`missing ${manifestPath} (run npm run build)`)
} else {
  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch {
    failures.push(`${manifestPath} is not valid JSON`)
  }
  if (manifest) {
    check(manifest.display === 'standalone', 'manifest display is not standalone')
    check(manifest.start_url === '/', 'manifest start_url is not /')
    for (const [file, size] of icons) {
      const url = file.replace(/^public\//, '/')
      const icon = (manifest.icons ?? []).find((entry) => entry.src === url || entry.src === file)
      if (!icon) failures.push(`manifest does not list ${file}`)
      else {
        check(icon.sizes === `${size}x${size}`, `manifest ${file} sizes is ${icon.sizes}, expected ${size}x${size}`)
        const purpose = String(icon.purpose ?? 'any')
        check(purpose.split(/\s+/).includes('maskable'), `manifest ${file} purpose is "${purpose}", expected any maskable`)
        check(existsSync(file), `manifest lists ${file} but the public file is missing`)
      }
    }
  }
}

if (!existsSync('dist/sw.js')) {
  failures.push('missing dist/sw.js (run npm run build)')
} else if (!readFileSync('dist/sw.js', 'utf8').includes('offline.html')) {
  failures.push('dist/sw.js precache does not include offline.html')
}

if (failures.length > 0) {
  console.error('PWA assertions FAILED:')
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}

console.log('PWA assertions PASSED: manifest, icons, offline fallback, precache.')