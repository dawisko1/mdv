/**
 * How much of a document there is, in the units people ask about.
 */
export interface DocumentMetrics {
  /** Characters, including markup and whitespace. */
  readonly characters: number
  /** Characters of the prose only, with the markup taken out. */
  readonly textCharacters: number
  /** Words of prose, ignoring markup. */
  readonly words: number
  /** Lines, counting from one. */
  readonly lines: number
  /** Elements, counting an opening tag or a self-closing tag as one. */
  readonly tags: number
  /** Distinct element names used. */
  readonly elementNames: number
  /** Attributes written across every tag. */
  readonly attributes: number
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
  tags: 0,
  elementNames: 0,
  attributes: 0,
  estimatedTokens: 0,
}

/**
 * Characters per token, averaged over English prose and XML markup.
 *
 * Byte-pair encoders land near four characters a token on English, and lower on
 * markup, where angle brackets and quotes break runs up. Three and a half is the
 * middle of what the common encoders do on documents shaped like these — close
 * enough to budget with, and never close enough to quote as a fact.
 */
const CHARACTERS_PER_TOKEN = 3.5

const TAG = /<([A-Za-z_:][-A-Za-z0-9_:.]*)/gu
const ATTRIBUTE = /[-A-Za-z0-9_:.]+\s*=\s*(["'])[^"']*\1/gu
const MARKUP = /<[^>]*>/gu
const WORD = /[^\s]+/gu

/**
 * Measures a document.
 *
 * Counted lexically rather than from the parse tree, because the answer has to
 * exist for a document that does not parse — which is the normal state of one
 * being typed into, and exactly when someone glances at a word count.
 *
 * @param source - Document text.
 * @returns What there is of it.
 */
export function measureDocument(source: string): DocumentMetrics {
  if (source.length === 0) {
    return { ...EMPTY_METRICS, lines: 1 }
  }
  const names = new Set<string>()
  let tags = 0
  for (const match of source.matchAll(TAG)) {
    tags += 1
    names.add(match[1] ?? '')
  }
  const prose = source.replace(MARKUP, ' ')
  return {
    characters: source.length,
    textCharacters: prose.replace(/\s+/gu, ' ').trim().length,
    words: [...prose.matchAll(WORD)].length,
    lines: countLines(source),
    tags,
    elementNames: names.size,
    attributes: [...source.matchAll(ATTRIBUTE)].length,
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
