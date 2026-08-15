import { range } from '@xmled/common'
import type { LanguageRule } from '@xmled/editor'
import type { Diagnostic } from '../../model'
import { readWords } from './words'

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u'])
const SILENT_H = new Set(['hour', 'honest', 'honour', 'honor', 'heir'])
const SOUNDED_U = new Set(['user', 'unit', 'union', 'university', 'unique', 'useful', 'usual'])

/**
 * Flags the indefinite article that disagrees with the sound of the next word.
 */
export class ArticleRule implements LanguageRule {
  /** {@inheritDoc LanguageRule.id} */
  public readonly id = 'article-agreement'

  /** {@inheritDoc LanguageRule.apply} */
  public apply(text: string, offset: number): readonly Diagnostic[] {
    const words = readWords(text, offset)
    const found: Diagnostic[] = []
    for (let index = 0; index < words.length - 1; index += 1) {
      const article = words[index]
      const next = words[index + 1]
      if (!article || !next) {
        continue
      }
      const lower = article.text.toLowerCase()
      if (lower !== 'a' && lower !== 'an') {
        continue
      }
      const expected = startsWithVowelSound(next.text.toLowerCase()) ? 'an' : 'a'
      if (expected !== lower) {
        found.push({
          message: `Write “${expected} ${next.text}” instead of “${article.text} ${next.text}”`,
          range: range(article.start, article.end),
          severity: 'warning',
          source: 'language',
          code: this.id,
          suggestions: [article.text[0] === 'A' ? capitalise(expected) : expected],
        })
      }
    }
    return found
  }
}

/** Approximates whether a word is pronounced starting with a vowel. */
function startsWithVowelSound(word: string): boolean {
  if (SILENT_H.has(word)) {
    return true
  }
  if (SOUNDED_U.has(word)) {
    return false
  }
  return VOWELS.has(word[0] ?? '')
}

/** Upper-cases the first character of a word. */
function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}
