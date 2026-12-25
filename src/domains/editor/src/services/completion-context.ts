import { range } from '@mdv/common'
import type { CompletionContext } from '../model'

const OPENING_FENCE = /^ {0,3}(`{3,}|~{3,})([\w+#.-]*)$/u
const ANY_FENCE = /^ {0,3}(?:`{3,}|~{3,})/u
const WIKI = /\[\[([^\]|\n]*)$/u
const INLINE = /\]\(([^)\s]*)$/u
const TAG = /(?:^|[\s(])#(\p{L}[\p{L}\p{M}\p{N}_/-]*)$/u

/**
 * Classifies a caret position against the Markdown syntax.
 *
 * The analysis is lexical and looks at the line the caret is on, so it stays
 * correct while the document is half written, which is the normal state of a
 * document being typed into. The one thing it looks further back for is
 * whether the caret sits inside a code block, where nothing is proposed.
 *
 * @param source - Full document text.
 * @param offset - Caret offset.
 * @returns The context of the caret.
 */
export function analyzeCompletionContext(source: string, offset: number): CompletionContext {
  const lineStart = source.lastIndexOf('\n', offset - 1) + 1
  const before = source.slice(lineStart, offset)
  const insideCode = fencesBefore(source, lineStart) % 2 === 1

  const fence = OPENING_FENCE.exec(before)
  if (fence && !insideCode) {
    const prefix = fence[2] ?? ''
    return { kind: 'language', prefix, replaceRange: range(offset - prefix.length, offset) }
  }
  if (insideCode) {
    return { kind: 'none' }
  }
  return linkContext(before, offset) ?? tagContext(before, offset) ?? { kind: 'none' }
}

/** The context of a caret inside a link destination being typed. */
function linkContext(before: string, offset: number): CompletionContext | null {
  const wiki = WIKI.exec(before)
  if (wiki) {
    const prefix = wiki[1] ?? ''
    return {
      kind: 'document',
      style: 'wiki',
      prefix,
      replaceRange: range(offset - prefix.length, offset),
    }
  }
  const inline = INLINE.exec(before)
  if (!inline) {
    return null
  }
  const written = inline[1] ?? ''
  if (written.startsWith('#')) {
    const prefix = written.slice(1)
    return { kind: 'local-anchor', prefix, replaceRange: range(offset - prefix.length, offset) }
  }
  return {
    kind: 'document',
    style: 'inline',
    prefix: written,
    replaceRange: range(offset - written.length, offset),
  }
}

/** The context of a caret at the end of a `#tag` being typed. */
function tagContext(before: string, offset: number): CompletionContext | null {
  const tag = TAG.exec(before)
  if (!tag) {
    return null
  }
  const prefix = tag[1] ?? ''
  return { kind: 'tag', prefix, replaceRange: range(offset - prefix.length, offset) }
}

/** Counts the fence lines above a line, to tell whether it sits in a code block. */
function fencesBefore(source: string, lineStart: number): number {
  let count = 0
  for (const line of source.slice(0, lineStart).split('\n')) {
    if (ANY_FENCE.test(line)) {
      count += 1
    }
  }
  return count
}
