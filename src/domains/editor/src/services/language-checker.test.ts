// noinspection SpellCheckingInspection

import { MisspellingDictionary } from '@xmled/editor'
import { LanguageChecker } from '@xmled/editor'
import { ArticleRule, CapitalisationRule, RepeatedWordRule, SpellingRule } from './language-rules'
import { XmlParser } from './xml-parser'

const parser = new XmlParser()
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
    expect(check('<p>The editor opens a document. It highlights the closing tag.</p>')).toEqual([])
  })

  it('flags a known misspelling and suggests the correction', () => {
    const [found] = check('<p>Please seperate the sections.</p>')

    expect(found?.code).toBe('spelling')
    expect(found?.message).toContain('seperate')
  })

  it('flags a repeated word', () => {
    expect(check('<p>The the editor.</p>').map((item) => item.code)).toContain('repeated-word')
  })

  it('flags a lower case sentence opening', () => {
    expect(check('<p>this is fine.</p>').map((item) => item.code)).toContain(
      'capitalisation/sentence',
    )
  })

  it('flags the lower case pronoun', () => {
    expect(check('<p>Yesterday i wrote it.</p>').map((item) => item.code)).toContain(
      'capitalisation/pronoun',
    )
  })

  it('flags a disagreeing indefinite article', () => {
    expect(check('<p>Open a element now.</p>').map((item) => item.code)).toContain(
      'article-agreement',
    )
    expect(check('<p>Open an user list now.</p>').map((item) => item.code)).toContain(
      'article-agreement',
    )
  })

  it('ignores markup and attribute values', () => {
    expect(check('<seperate id="teh">Fine text.</seperate>')).toEqual([])
  })

  it('reports positions that point at the offending word', () => {
    const source = '<p>Please seperate it.</p>'
    const [found] = checker.check(parser.parse(source))

    expect(source.slice(found?.range.start ?? 0, found?.range.end ?? 0)).toBe('seperate')
  })
})
