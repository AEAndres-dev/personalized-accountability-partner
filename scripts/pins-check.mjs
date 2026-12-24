import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const expected = {
  '@eslint/js': '9.39.5',
  '@testing-library/jest-dom': '6.9.1',
  '@testing-library/react': '16.3.3',
  '@types/react': '19.3.4',
  '@types/react-dom': '19.3.0',
  '@vitejs/plugin-react': '4.7.0',
  '@vitest/coverage-v8': '3.2.7',
  'axe-core': '4.14.1',
  'date-fns': '4.4.0',
  eslint: '9.39.5',
  globals: '14.0.0',
  idb: '8.0.4',
  jsdom: '25.0.1',
  lighthouse: '13.9.1',
  'lucide-react': '0.460.0',
  prettier: '3.10.3',
  react: '19.3.1',
  'react-dom': '19.3.1',
  'react-router-dom': '7.18.8',
  typescript: '5.9.3',
  'typescript-eslint': '8.77.0',
  vite: '6.4.6',
  'vite-plugin-pwa': '0.21.2',
  vitest: '3.2.7',
  'workbox-precaching': '7.4.1',
  'workbox-routing': '7.4.1',
  'workbox-strategies': '7.4.1',
  zod: '4.6.7',
  zustand: '5.1.1'
}

const failures = []
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const declared = { ...pkg.dependencies, ...pkg.devDependencies }

for (const [name, version] of Object.entries(expected)) {
  const actualDeclared = declared[name]
  if (actualDeclared !== version) {
    failures.push(`${name} declared ${actualDeclared ?? 'missing'}, expected ${version}`)
  }
  const actualLocked = lock.packages?.[`node_modules/${name}`]?.version
  if (actualLocked !== version) {
    failures.push(`${name} locked ${actualLocked ?? 'missing'}, expected ${version}`)
  }
}

const isWindows = process.platform === 'win32'
const npmCommand = isWindows ? 'npm.cmd' : 'npm'

const npmLs = spawnSync(npmCommand, ['ls', '--depth=0', '--json'], {
  encoding: 'utf8',
  shell: isWindows
})
if (npmLs.status !== 0) {
  failures.push(`npm ls exited ${npmLs.status ?? 'unknown'}: ${(npmLs.stderr ?? '').trim()}`)
}

if (failures.length > 0) {
  console.error('Pin gate FAILED:')
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}

console.log(`Pin gate PASSED: ${Object.keys(expected).length} packages at locked versions.`)