import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdirSync, readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { evaluateLighthouse } from './pwa-floors.mjs'

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function run(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: true })
    child.on('close', (code) => resolve(code ?? 1))
  })
}

async function getFreePort() {
  return await new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      // Server not listening yet.
    }
    await sleep(200)
  }
  return false
}

const build = await run(npmCmd, ['run', 'build'])
if (build !== 0) process.exit(build)

const assert = await run(npmCmd, ['run', 'pwa:assert'])
if (assert !== 0) process.exit(assert)

const port = await getFreePort()
const url = `http://localhost:${port}`
const preview = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'],
  { stdio: 'inherit' }
)

let stopped = false
function stopPreview() {
  if (stopped) return
  stopped = true
  preview.kill('SIGTERM')
  if (process.platform === 'win32' && preview.pid) {
    spawnSync('taskkill', ['/pid', String(preview.pid), '/f'], { stdio: 'ignore' })
  }
}

process.on('exit', stopPreview)

if (!(await waitForServer(url))) {
  console.error(`pwa:audit: preview server did not start on ${url}`)
  stopPreview()
  process.exit(1)
}

mkdirSync('.lighthouse', { recursive: true })
const lighthouse = spawn(
  process.execPath,
  [
    'node_modules/lighthouse/cli/index.js',
    url,
    '--only-categories=performance,accessibility,best-practices,seo',
    '--output=json',
    '--output-path=.lighthouse/core.json',
    '--chrome-flags=--headless',
    '--quiet'
  ],
  { stdio: 'inherit' }
)

const code = await new Promise((resolve) => lighthouse.on('close', resolve))
stopPreview()

if (code !== 0) {
  console.error(`pwa:audit: Lighthouse exited with ${code}`)
  process.exit(code)
}

try {
  const lhr = JSON.parse(readFileSync('.lighthouse/core.json', 'utf8'))
  const result = evaluateLighthouse(lhr)

  for (const [key, score] of Object.entries(result.scores)) {
    console.log(`${key}: ${score}`)
  }

  if (result.missing.length > 0) {
    console.error(`pwa:audit: missing Lighthouse categories: ${result.missing.join(', ')}`)
    process.exit(1)
  }
  if (result.failures.length > 0) {
    console.error('pwa:audit: score floors FAILED:')
    for (const failure of result.failures) console.error(` - ${failure}`)
    process.exit(1)
  }

  console.log('pwa:audit: required categories present and above floors.')
} catch (error) {
  console.error('pwa:audit: could not read Lighthouse report.', error)
  process.exit(1)
}