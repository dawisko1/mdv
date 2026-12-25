/**
 * A word of prose together with its position in the document.
 */
export interface Word {
  /** Word as written. */
  readonly text: string
  /** Absolute start offset in the document. */
  readonly start: number
  /** Absolute end offset in the document. */
  readonly end: number
  /** True when the word opens a sentence. */
  readonly sentenceStart: boolean
}

// Any alphabet: an A-Z pattern reads “Łatwo” as the word “atwo”, and correcting
// that word's capital writes “ŁAtwo”.
const WORD_PATTERN = /\p{L}[\p{L}\p{M}'’-]*/gu
const SENTENCE_END = /[.!?]/

/**
 * Splits prose into positioned words and marks sentence openings.
 *
 * @param text - Character data of one node.
 * @param offset - Offset of the text inside the document.
 * @returns The words in reading order.
 */
export function readWords(text: string, offset: number): Word[] {
  const words: Word[] = []
  let sentenceStart = true
  let cursor = 0
  WORD_PATTERN.lastIndex = 0
  for (let match = WORD_PATTERN.exec(text); match; match = WORD_PATTERN.exec(text)) {
    const gap = text.slice(cursor, match.index)
    if (SENTENCE_END.test(gap)) {
      sentenceStart = true
    }
    words.push({
      text: match[0],
      start: offset + match.index,
      end: offset + match.index + match[0].length,
      sentenceStart,
    })
    sentenceStart = false
    cursor = match.index + match[0].length
  }
  return words
}
