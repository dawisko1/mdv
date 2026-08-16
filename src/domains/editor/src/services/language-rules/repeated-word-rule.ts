import { range } from '@xmled/common'
import type { LanguageRule } from '../../contracts'
import type { Diagnostic } from '../../model'
import { readWords } from './words'

/**
 * Flags a word typed twice in a row, the most common copy-paste artifact.
 */
export class RepeatedWordRule implements LanguageRule {
  /** {@inheritDoc LanguageRule.id} */
  public readonly id = 'repeated-word'

  /** {@inheritDoc LanguageRule.apply} */
  public apply(text: string, offset: number): readonly Diagnostic[] {
    const words = readWords(text, offset)
    const found: Diagnostic[] = []
    for (let index = 1; index < words.length; index += 1) {
      const previous = words[index - 1]
      const current = words[index]
      if (!previous || !current || current.sentenceStart) {
        continue
      }
      if (previous.text.toLowerCase() === current.text.toLowerCase()) {
        found.push({
          message: `Repeated word “${current.text}”`,
          range: range(previous.start, current.end),
          severity: 'warning',
          source: 'language',
          code: this.id,
          suggestions: [current.text],
        })
      }
    }
    return found
  }
}
