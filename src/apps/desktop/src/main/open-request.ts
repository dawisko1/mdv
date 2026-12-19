import { statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { OpenRequest } from '../shared/bridge'

const MARKDOWN = /\.(?:md|markdown|mdown|mkd|mdx)$/iu

/**
 * Finds the Markdown file the app was asked to open on its command line.
 *
 * Windows passes it as an argument when a `.md` is double-clicked or opened
 * with the app; the other arguments are Electron's own and the app path.
 *
 * @param argv - The process arguments.
 * @returns The absolute path of the file, or `null` when none was given.
 */
export function documentArgument(argv: readonly string[]): string | null {
  for (const argument of argv.slice(1)) {
    if (argument.startsWith('-') || !MARKDOWN.test(argument)) {
      continue
    }
    const path = resolve(argument)
    try {
      if (statSync(path).isFile()) {
        return path
      }
    } catch {
      // Not there: keep looking.
    }
  }
  return null
}

/**
 * Decides where a document is opened.
 *
 * Inside the workspace already open, it is opened there; anywhere else, its
 * folder becomes the workspace, so its links and its neighbours are what the
 * graph and the file tree show.
 *
 * @param file - Absolute path of the document.
 * @param currentRoot - Workspace open now, empty when none.
 * @returns The request the renderer carries out.
 */
export function openRequestFor(file: string, currentRoot: string): OpenRequest {
  const path = slashes(file)
  const root = slashes(currentRoot)
  const inside = root.length > 0 && path.toLowerCase().startsWith(`${root.toLowerCase()}/`)
  return { path, root: inside ? root : slashes(dirname(file)) }
}

/** A path with forward slashes, the form the renderer uses throughout. */
function slashes(path: string): string {
  return path.replace(/\\/gu, '/')
}
