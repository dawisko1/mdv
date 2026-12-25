// noinspection SpellCheckingInspection

import { MisspellingDictionary } from '@mdv/editor'
import { LanguageChecker } from '@mdv/editor'
import { ArticleRule, CapitalisationRule, RepeatedWordRule, SpellingRule } from './language-rules'
import { MarkdownParser } from './markdown-parser'

const parser = new MarkdownParser()
const checker = new LanguageChecker([
  new SpellingRule(new MisspellingDictionary()),
  new RepeatedWordRule(),
  new CapitalisationRule(),
  new ArticleRule(),
])

function check(source: string): readonly { code?: string; message: string }[] {
  return checker.check(parser.parse(source))
}

describe('LanguageChecker', () => {
  it('accepts well written prose', () => {
    expect(check('The editor opens a document. It highlights the heading.')).toEqual([])
  })

  it('flags a known misspelling and suggests the correction', () => {
    const [found] = check('Please seperate the sections.')

    expect(found?.code).toBe('spelling')
    expect(found?.message).toContain('seperate')
  })

  it('flags a repeated word', () => {
    expect(check('The the editor.').map((item) => item.code)).toContain('repeated-word')
  })

  it('flags a lower case sentence opening', () => {
    expect(check('this is fine.').map((item) => item.code)).toContain('capitalisation/sentence')
  })

  it('flags the lower case pronoun', () => {
    expect(check('Yesterday i wrote it.').map((item) => item.code)).toContain(
      'capitalisation/pronoun',
    )
  })

  it('flags a disagreeing indefinite article', () => {
    expect(check('Open a element now.').map((item) => item.code)).toContain('article-agreement')
    expect(check('Open an user list now.').map((item) => item.code)).toContain('article-agreement')
  })

  it('ignores code, link destinations and addresses', () => {
    expect(check('Fine `teh` text, see [the guide](seperate.md) or https://teh.example.')).toEqual(
      [],
    )
    expect(check('```\nteh seperate\n```\n')).toEqual([])
  })

  it('reads the label of a link as prose', () => {
    expect(check('Read [teh guide](guide.md).').map((item) => item.code)).toContain('spelling')
  })

  it('does not take a link for the end of a sentence', () => {
    // The masked link leaves blanks, not a full stop: what follows it is still
    // the same sentence and needs no capital.
    expect(check('See [[guide]] for more.')).toEqual([])
  })

  it('checks headings and list items', () => {
    expect(
      check('# Teh title\n\n- teh item\n').filter((item) => item.code === 'spelling'),
    ).toHaveLength(2)
  })

  it('reports positions that point at the offending word', () => {
    const source = 'Please seperate it.'
    const [found] = checker.check(parser.parse(source))

    expect(source.slice(found?.range.start ?? 0, found?.range.end ?? 0)).toBe('seperate')
  })
})

describe('words in other alphabets', () => {
  /*
   * “Łatwo” used to be read as the word “atwo”, and Fix all wrote “ŁAtwo”.
   */
  it('does not see a lower case sentence inside a word', () => {
    expect(check('Łatwo. Że tak. Środa jest.')).toEqual([])
  })

  it('capitalises a letter outside A to Z', () => {
    const [found] = checker.check(parser.parse('łatwo jest.'))

    expect(found?.suggestions).toEqual(['Łatwo'])
  })
})
