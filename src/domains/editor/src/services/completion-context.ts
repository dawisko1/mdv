import { range, type TextRange } from '@xmled/common'
import type { CompletionContext } from '../model'

const NAME_CHARACTER = /[-A-Za-z0-9_:.]/
const NAME_TAIL = /([-A-Za-z0-9_:.]*)$/
const TAG_HEAD = /^<([-A-Za-z0-9_:.]*)$/
const TAG_NAME = /^<([-A-Za-z0-9_:.]+)/
const ATTRIBUTE_BEFORE_QUOTE = /([-A-Za-z0-9_:.]+)\s*=\s*$/

interface CaretState {
  /** Offset of the `<` opening the tag the caret sits in, or -1. */
  readonly tagStart: number
  /** Offset of the quote opening the value the caret sits in, or -1. */
  readonly quoteStart: number
}

/**
 * Classifies a caret position against the XML grammar.
 *
 * The analysis is purely lexical so that it stays correct while the document
 * is syntactically broken, which is the normal state of a document being
 * typed into.
 *
 * @param source - Full document text.
 * @param offset - Caret offset.
 * @returns The grammatical context of the caret.
 */
export function analyzeCompletionContext(source: string, offset: number): CompletionContext {
  const caret = scanCaret(source, offset)
  if (caret.tagStart < 0) {
    return textContext(source, offset)
  }
  if (source.startsWith('</', caret.tagStart)) {
    return { kind: 'none' }
  }
  const head = source.slice(caret.tagStart, offset)
  const elementName = TAG_NAME.exec(head)?.[1]
  const openTag = TAG_HEAD.exec(head)
  if (openTag) {
    return {
      kind: 'element-name',
      prefix: openTag[1] ?? '',
      replaceRange: range(caret.tagStart + 1, offset),
    }
  }
  if (!elementName) {
    return { kind: 'none' }
  }
  if (caret.quoteStart >= 0) {
    return valueContext(source, offset, elementName, caret.quoteStart)
  }
  const prefix = NAME_TAIL.exec(head)?.[1] ?? ''
  const replaceRange = range(offset - prefix.length, offset)
  return {
    kind: 'attribute-name',
    element: elementName,
    prefix,
    replaceRange,
    present: attributesOn(source, caret.tagStart, replaceRange),
  }
}

/**
 * Reads the attribute names already written on one tag.
 *
 * Scanned rather than matched with a pattern because a value may contain
 * anything — `title="a=b"` would otherwise contribute an attribute named `a`.
 * The name being typed is skipped: it is what the proposals are answering.
 *
 * @param source - Full document text.
 * @param tagStart - Offset of the `<` opening the tag.
 * @param typing - Range the completion will replace.
 * @returns The attribute names present on the tag.
 */
function attributesOn(source: string, tagStart: number, typing: TextRange): readonly string[] {
  const names: string[] = []
  let index = tagStart + 1
  let quote = ''
  let nameStart = -1
  while (index < source.length) {
    const character = source[index] ?? ''
    if (quote) {
      if (character === quote) {
        quote = ''
      }
    } else if (character === '"' || character === "'") {
      quote = character
      nameStart = -1
    } else if (character === '>') {
      break
    } else if (character === '=') {
      if (nameStart >= 0 && nameStart !== typing.start) {
        names.push(source.slice(nameStart, index).trim())
      }
      nameStart = -1
    } else if (NAME_CHARACTER.test(character)) {
      nameStart = nameStart < 0 ? index : nameStart
    } else {
      nameStart = -1
    }
    index += 1
  }
  return names
}

/** Walks the document once, tracking tag and quote nesting up to the caret. */
function scanCaret(source: string, offset: number): CaretState {
  let tagStart = -1
  let quoteStart = -1
  let quote = ''
  for (let index = 0; index < offset && index < source.length; index += 1) {
    const character = source[index] ?? ''
    if (tagStart < 0) {
      if (character === '<') {
        tagStart = index
      }
      continue
    }
    if (quote) {
      if (character === quote) {
        quote = ''
        quoteStart = -1
      }
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      quoteStart = index
    } else if (character === '>') {
      tagStart = -1
    }
  }
  return { tagStart, quoteStart }
}

/** Builds the context for a caret inside an attribute value. */
function valueContext(
  source: string,
  offset: number,
  element: string,
  quoteStart: number,
): CompletionContext {
  const beforeQuote = source.slice(0, quoteStart)
  const attribute = ATTRIBUTE_BEFORE_QUOTE.exec(beforeQuote)?.[1]
  if (!attribute) {
    return { kind: 'none' }
  }
  return {
    kind: 'attribute-value',
    element,
    attribute,
    prefix: source.slice(quoteStart + 1, offset),
    replaceRange: range(quoteStart + 1, offset),
  }
}

/** Builds the context for a caret sitting in character data. */
function textContext(source: string, offset: number): CompletionContext {
  const prefix = NAME_TAIL.exec(source.slice(0, offset))?.[1] ?? ''
  return { kind: 'text', prefix, replaceRange: range(offset - prefix.length, offset) }
}
