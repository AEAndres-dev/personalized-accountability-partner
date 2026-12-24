import { readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'

const excludedDirs = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '.lighthouse',
  '.vite',
  'test-results',
  'playwright-report'
])
const excludedExtensions = new Set([
  '.png',
  '.ico',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.webp',
  '.woff',
  '.woff2'
])

const patterns = [
  {
    name: 'literal secret/key assignment',
    regex: /\b([A-Z0-9_]*(?:API[_-]?KEY|SECRET|TOKEN|PASSWORD|PASSWD)[A-Z0-9_]*)\b\s*[:=]\s*["']([^"'\n]{16,})["']/gi
  },
  { name: 'AWS access key', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'OpenAI key', regex: /sk-[A-Za-z0-9_-]{20,}/g },
  { name: 'GitHub token', regex: /ghp_[A-Za-z0-9]{30,}/g }
]

const hits = []

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (excludedDirs.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(path)
      continue
    }
    if (!entry.isFile()) continue
    if (excludedExtensions.has(extname(entry.name))) continue
    if (entry.name === 'package-lock.json') continue
    if (entry.name.startsWith('.env')) continue

    let text
    try {
      text = readFileSync(path, 'utf8')
    } catch {
      continue
    }
    if (text.includes('\0')) continue

    text.split(/\r?\n/).forEach((line, index) => {
      if (line.includes('${{') || line.includes('?:')) return
      for (const { name, regex } of patterns) {
        regex.lastIndex = 0
        const match = regex.exec(line)
        if (match) hits.push(`${path}:${index + 1}: ${name} -> ${match[0].slice(0, 80)}`)
      }
    })
  }
}

walk('.')

if (hits.length > 0) {
  console.error('Secret scan FAILED:')
  for (const hit of hits) console.error(` - ${hit}`)
  process.exit(1)
}

console.log('Secret scan PASSED: no literal key/secret assignments found.')