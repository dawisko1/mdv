/**
 * Fetches the native SQLite binding built for Electron's ABI.
 *
 * `npm install` gives us a binding compiled for the Node that ran it, which
 * Electron refuses to load (NODE_MODULE_VERSION mismatch). `electron-rebuild`
 * walks the dependency tree of the package it runs in, and in this monorepo
 * the module is hoisted to the repository root, so it finds nothing — hence
 * this script, which asks prebuild-install for the Electron build directly.
 *
 * Failure is not fatal: the application reports a clear error at start-up, and
 * a developer who never opens the desktop app should not have a broken install.
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../../../..')
const moduleDir = join(repoRoot, 'node_modules', 'better-sqlite3')

if (!existsSync(moduleDir)) {
  console.warn('[desktop] better-sqlite3 is not installed yet, skipping the native rebuild')
  process.exit(0)
}

const electronVersion = require('electron/package.json').version
const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    'prebuild-install',
    '--runtime=electron',
    `--target=${electronVersion}`,
    '--dist-url=https://electronjs.org/headers',
  ],
  { cwd: moduleDir, stdio: 'inherit', shell: process.platform === 'win32' },
)

if (result.status === 0) {
  console.warn(`[desktop] better-sqlite3 is ready for Electron ${electronVersion}`)
} else {
  console.warn(
    `[desktop] could not fetch the Electron ${electronVersion} build of better-sqlite3.\n` +
      '          Run "npm run rebuild --workspace=@xmled/desktop" once you are online,\n' +
      '          or install build tools to compile it from source.',
  )
}

process.exit(0)
