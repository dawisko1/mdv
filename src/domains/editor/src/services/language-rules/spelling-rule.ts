import { range } from '@xmled/common'
import type { DictionaryPort, LanguageRule } from '@xmled/editor'
import type { Diagnostic } from '../../model'
import { readWords } from './words'

/**
 * Flags words the injected dictionary rejects.
 */
export class SpellingRule implements LanguageRule {
  /** {@inheritDoc LanguageRule.id} */
  public readonly id = 'spelling'

  /**
   * Creates the rule.
   *
   * @param dictionary - Word knowledge consulted for every word.
   */
  public constructor(private readonly dictionary: DictionaryPort) {}

  /** {@inheritDoc LanguageRule.apply} */
  public apply(text: string, offset: number): readonly Diagnostic[] {
    if (!this.dictionary.enabled) {
      return []
    }
    const found: Diagnostic[] = []
    for (const word of readWords(text, offset)) {
      const lower = word.text.toLowerCase()
      if (this.dictionary.isKnown(lower)) {
        continue
      }
      found.push({
        message: `“${word.text}” looks misspelled`,
        range: range(word.start, word.end),
        severity: 'warning',
        source: 'language',
        code: this.id,
        suggestions: this.dictionary.suggest(lower),
      })
    }
    return found
  }
}
