// noinspection SpellCheckingInspection

import { collapseWhitespace, editDistance, escapeXml, kebabCase } from './text'
import { offsetAt, positionAt } from './range'

describe('text helpers', () => {
  it('collapses runs of whitespace', () => {
    expect(collapseWhitespace('  a \n\t b  ')).toBe('a b')
  })

  it('kebab-cases mixed input', () => {
    expect(kebabCase('LinkViewerFacade')).toBe('link-viewer-facade')
    expect(kebabCase('open command palette')).toBe('open-command-palette')
  })

  it('escapes markup characters', () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;',
    )
  })

  it('computes bounded edit distance', () => {
    expect(editDistance('teh', 'the')).toBe(2)
    expect(editDistance('recieve', 'receive')).toBe(2)
    expect(editDistance('short', 'a-very-long-word')).toBe(4)
  })
})

describe('range helpers', () => {
  const source = 'line one\nline two\nline three'

  it('maps offsets to positions', () => {
    expect(positionAt(source, 0)).toEqual({ line: 0, column: 0 })
    expect(positionAt(source, 9)).toEqual({ line: 1, column: 0 })
    expect(positionAt(source, 14)).toEqual({ line: 1, column: 5 })
  })

  it('round-trips positions through offsets', () => {
    const position = { line: 2, column: 4 }
    expect(positionAt(source, offsetAt(source, position))).toEqual(position)
  })
})
