import { range } from '@mdv/common'
import type { LanguageRule } from '../../contracts'
import type { Diagnostic } from '../../model'
import { capitalise } from './casing'
import { readWords } from './words'

/**
 * Flags sentences opening in lower case and the pronoun “i”.
 */
export class CapitalisationRule implements LanguageRule {
  /** {@inheritDoc LanguageRule.id} */
  public readonly id = 'capitalisation'

  /** {@inheritDoc LanguageRule.apply} */
  public apply(text: string, offset: number): readonly Diagnostic[] {
    const found: Diagnostic[] = []
    for (const word of readWords(text, offset)) {
      if (word.text === 'i') {
        found.push({
          message: 'The pronoun “I” is written in upper case',
          range: range(word.start, word.end),
          severity: 'warning',
          source: 'language',
          code: `${this.id}/pronoun`,
          suggestions: ['I'],
        })
        continue
      }
      if (word.sentenceStart && word.text.length > 1 && isLowerCaseLetter(word.text.charAt(0))) {
        found.push({
          message: 'A sentence starts with a capital letter',
          range: range(word.start, word.end),
          severity: 'warning',
          source: 'language',
          code: `${this.id}/sentence`,
          suggestions: [capitalise(word.text)],
        })
      }
    }
    return found
  }
}

/** Tests whether a character is a lower case letter. */
function isLowerCaseLetter(character: string): boolean {
  return character !== character.toUpperCase() && character === character.toLowerCase()
}
