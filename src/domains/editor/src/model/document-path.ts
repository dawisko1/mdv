import type { DocumentId } from './document'

/** File names a Markdown document may carry. */
export const MARKDOWN_EXTENSION = /\.(?:md|markdown)$/iu

const SCHEME = /^[a-z][a-z0-9+.-]*:/iu

/**
 * Reads the document a `[[wiki link]]` names.
 *
 * A wiki link names a document by its workspace-relative path, with or without
 * the extension: `[[guide]]`, `[[notes/guide.md]]`.
 *
 * @param target - Target as written, anchor excluded.
 * @returns The identifier, or `null` when the link names nothing.
 */
export function wikiTargetOf(target: string): DocumentId | null {
  const cleaned = normalise(
    target
      .trim()
      .replace(/^\.?\//u, '')
      .replace(MARKDOWN_EXTENSION, ''),
  )
  return cleaned && cleaned.length > 0 ? cleaned : null
}

/**
 * Reads the document an inline link `[label](target)` names.
 *
 * Only a relative or root-relative path to a Markdown file is a document: an
 * address with a scheme is somewhere else, and a link to an image or a PDF is
 * an attachment, not a node of the graph.
 *
 * @param from - Document the link is written in.
 * @param target - Destination as written, anchor excluded.
 * @returns The identifier, or `null` when the link is not to a document.
 */
export function inlineTargetOf(from: DocumentId, target: string): DocumentId | null {
  const path = decode(target.split('?')[0] ?? '').trim()
  if (path.length === 0 || SCHEME.test(path) || path.startsWith('//')) {
    return null
  }
  if (!MARKDOWN_EXTENSION.test(path)) {
    return null
  }
  const joined = path.startsWith('/') ? path.slice(1) : [...folderOf(from), path].join('/')
  return normalise(joined.replace(MARKDOWN_EXTENSION, ''))
}

/**
 * Writes the destination of an inline link from one document to another.
 *
 * @param from - Document the link is written in.
 * @param to - Document the link points at.
 * @returns A relative path with the `.md` extension, spaces encoded.
 */
export function inlineLinkBetween(from: DocumentId, to: DocumentId): string {
  const base = folderOf(from)
  const target = to.split('/')
  let shared = 0
  while (shared < base.length && shared < target.length - 1 && base[shared] === target[shared]) {
    shared += 1
  }
  const up = base.slice(shared).map(() => '..')
  return [...up, ...target.slice(shared)].join('/').replace(/ /gu, '%20') + '.md'
}

/** The folders of a document identifier, without the name. */
function folderOf(id: DocumentId): string[] {
  return id.split('/').slice(0, -1)
}

/** Resolves `.` and `..` segments, returning null for a path that climbs out. */
function normalise(path: string): string | null {
  const parts: string[] = []
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') {
      continue
    }
    if (segment === '..') {
      if (parts.length === 0) {
        return null
      }
      parts.pop()
      continue
    }
    parts.push(segment)
  }
  return parts.join('/')
}

/** Decodes `%20` and friends, leaving text that is not valid encoding alone. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
