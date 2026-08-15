import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parse } from 'dotenv'

/**
 * What a call to {@link loadEnvironment} did.
 */
export interface LoadedEnvironment {
  /** Files that were found and read, nearest first. */
  readonly files: readonly string[]
  /** Names that were applied to the process environment. */
  readonly applied: readonly string[]
}

/**
 * Reads `.env` files into the process environment.
 *
 * Node-only, and deliberately kept out of the package barrel: a browser bundle
 * that imported it would drag `node:fs` in, which is the failure ADR 014
 * records. Import it as `@xmled/app-config/environment` from an entry point.
 *
 * Two rules, both of which match what people expect of a cascade:
 *
 * - **The real environment wins.** A variable already set — by the shell, by
 *   Docker Compose, by CI — is never overwritten by a file.
 * - **The nearest file wins.** Searching runs from the working directory
 *   upwards, so an app-level `.env` overrides the one at the repository root.
 *
 * @param options - Where to start searching and which file names to read.
 * @returns The files read and the names applied.
 */
export function loadEnvironment(
  options: { readonly cwd?: string; readonly fileNames?: readonly string[] } = {},
): LoadedEnvironment {
  const fileNames = options.fileNames ?? ['.env.local', '.env']
  const files: string[] = []
  const applied: string[] = []

  for (const directory of ancestorsOf(resolve(options.cwd ?? process.cwd()))) {
    for (const fileName of fileNames) {
      const path = join(directory, fileName)
      if (!existsSync(path)) {
        continue
      }
      files.push(path)
      applied.push(...apply(readFileSync(path, 'utf8')))
    }
  }

  return { files, applied }
}

/**
 * Lists a directory and every ancestor, nearest first.
 *
 * @param start - Directory to begin at.
 * @returns The directory chain up to the filesystem root.
 */
function ancestorsOf(start: string): string[] {
  const chain: string[] = []
  let current = start
  for (;;) {
    chain.push(current)
    const parent = dirname(current)
    if (parent === current) {
      return chain
    }
    current = parent
  }
}

/**
 * Applies parsed values without overwriting anything already set.
 *
 * @param contents - Raw contents of an environment file.
 * @returns The names that were applied.
 */
function apply(contents: string): string[] {
  const applied: string[] = []
  for (const [name, value] of Object.entries(parse(contents))) {
    if (process.env[name] === undefined) {
      process.env[name] = value
      applied.push(name)
    }
  }
  return applied
}
