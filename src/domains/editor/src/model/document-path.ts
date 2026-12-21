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
 * Every character a destination cannot carry as written is percent-encoded —
 * spaces, parentheses, `#`, `?`, `%` — so a note named `Q&A (draft).md` still
 * makes a link that resolves.
 *
 * @param from - Document the link is written in.
 * @param to - Document the link points at.
 * @param extension - The target's file extension, `.md` unless it is another.
 * @returns A relative path to the target.
 */
export function inlineLinkBetween(from: DocumentId, to: DocumentId, extension = '.md'): string {
  const base = folderOf(from)
  const target = to.split('/')
  let shared = 0
  while (shared < base.length && shared < target.length - 1 && base[shared] === target[shared]) {
    shared += 1
  }
  const up = base.slice(shared).map(() => '..')
  return [...up, ...target.slice(shared)].map(encodeSegment).join('/') + extension
}

/** Encodes one path segment for a link destination, `..` and `.` kept as they are. */
function encodeSegment(segment: string): string {
  if (segment === '..' || segment === '.') {
    return segment
  }
  // Parentheses too: an unbalanced one would end the destination early.
  return encodeURIComponent(segment).replace(/[()]/gu, (bracket) =>
    bracket === '(' ? '%28' : '%29',
  )
}

/**
 * The Markdown extension a path is written with.
 *
 * @param path - File path or link target.
 * @returns `.md`, `.markdown` as written, or `.md` when it has neither.
 */
export function markdownExtensionOf(path: string): string {
  return MARKDOWN_EXTENSION.exec(path)?.[0] ?? '.md'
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
