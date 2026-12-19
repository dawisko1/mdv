/**
 * How much of a document there is, in the units people ask about.
 */
export interface DocumentMetrics {
  /** Characters, including syntax and whitespace. */
  readonly characters: number
  /** Characters of the prose only, with the syntax taken out. */
  readonly textCharacters: number
  /** Words of prose, ignoring syntax. */
  readonly words: number
  /** Lines, counting from one. */
  readonly lines: number
  /** Headings written with `#`. */
  readonly headings: number
  /** Links, wiki and inline, images excluded. */
  readonly links: number
  /** Fenced code blocks. */
  readonly codeBlocks: number
  /**
   * Roughly how many tokens a language model would spend on the document.
   *
   * An estimate, and labelled one everywhere it is shown. Every model tokenises
   * differently and none of them will say how without being asked, so a number
   * presented as exact would be a lie that costs money when someone budgets
   * against it (ADR 038).
   */
  readonly estimatedTokens: number
}

/** Nothing measured, for a document that is not open. */
export const EMPTY_METRICS: DocumentMetrics = {
  characters: 0,
  textCharacters: 0,
  words: 0,
  lines: 0,
  headings: 0,
  links: 0,
  codeBlocks: 0,
  estimatedTokens: 0,
}

/**
 * Characters per token, averaged over English prose and Markdown.
 *
 * Byte-pair encoders land near four characters a token on English, a little
 * lower on Markdown, where punctuation breaks runs up. Three and three quarters
 * is close enough to budget with, and never close enough to quote as a fact.
 */
const CHARACTERS_PER_TOKEN = 3.75

const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/gmu
const LINK = /\[\[[^\]\n]+\]\]|(?<!!)\[[^\]\n]*\]\([^)\n]*\)/gu
const FENCE = /^ {0,3}(?:`{3,}|~{3,})/gmu
const DESTINATION = /\]\([^)\n]*\)/gu
const LIST_MARKER = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]/gmu
const SYNTAX = /[#>*_~`|[\]]/gu
const WORD = /[\p{L}\p{N}][^\s]*/gu

/**
 * Measures a document.
 *
 * Counted lexically rather than from the parse tree, because the answer has to
 * exist for a document being typed into, which is exactly when someone glances
 * at a word count — and because a sweep over a large document measures it a
 * piece at a time, and lexical counts add up.
 *
 * @param source - Document text.
 * @returns What there is of it.
 */
export function measureDocument(source: string): DocumentMetrics {
  if (source.length === 0) {
    return { ...EMPTY_METRICS, lines: 1 }
  }
  const prose = source.replace(DESTINATION, ' ').replace(LIST_MARKER, ' ').replace(SYNTAX, ' ')
  return {
    characters: source.length,
    textCharacters: prose.replace(/\s+/gu, ' ').trim().length,
    words: [...prose.matchAll(WORD)].length,
    lines: countLines(source),
    headings: [...source.matchAll(HEADING)].length,
    links: [...source.matchAll(LINK)].length,
    codeBlocks: Math.ceil([...source.matchAll(FENCE)].length / 2),
    estimatedTokens: Math.round(source.length / CHARACTERS_PER_TOKEN),
  }
}

/** Lines in a stretch of text, counting the last one even without a break. */
function countLines(source: string): number {
  let lines = 1
  let at = source.indexOf('\n')
  while (at !== -1) {
    lines += 1
    at = source.indexOf('\n', at + 1)
  }
  return source.endsWith('\n') ? lines - 1 : lines
}
