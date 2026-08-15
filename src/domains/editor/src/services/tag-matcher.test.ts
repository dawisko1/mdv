import { TagMatcher } from './tag-matcher'
import { XmlParser } from './xml-parser'

const parser = new XmlParser()
const matcher = new TagMatcher()

describe('TagMatcher', () => {
  const source = '<root><child id="a">text</child></root>'

  it('pairs the tags of the innermost element under the caret', () => {
    const match = matcher.match(parser.parse(source), source.indexOf('child') + 2)

    expect(match?.name).toBe('child')
    expect(source.slice(match?.open.start ?? 0, match?.open.end ?? 0)).toBe('child')
    expect(source.slice(match?.close.start ?? 0, match?.close.end ?? 0)).toBe('child')
  })

  it('pairs from the closing tag too', () => {
    expect(matcher.match(parser.parse(source), source.indexOf('</child>') + 3)?.name).toBe('child')
  })

  it('returns nothing inside character data', () => {
    expect(matcher.match(parser.parse(source), source.indexOf('text') + 1)).toBeNull()
  })

  it('returns nothing for a self-closing element', () => {
    const selfClosed = '<root><reference to="a" /></root>'
    expect(matcher.match(parser.parse(selfClosed), selfClosed.indexOf('reference') + 1)).toBeNull()
  })
})
