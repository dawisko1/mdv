import { isErr, isOk } from '@xmled/common'
import { XmlFormatter } from '@xmled/editor'
import { XmlParser } from './xml-parser'

const formatter = new XmlFormatter(new XmlParser())

function format(source: string): string {
  const result = formatter.format(source)
  if (!isOk(result)) {
    throw result.error
  }
  return result.value
}

describe('XmlFormatter', () => {
  it('indents nested elements', () => {
    expect(format('<a><b><c>x</c></b></a>')).toBe('<a>\n  <b>\n    <c>x</c>\n  </b>\n</a>\n')
  })

  it('keeps short elements with a single text child inline', () => {
    expect(format('<title>\n   Hello   world\n</title>')).toBe('<title>Hello world</title>\n')
  })

  it('self-closes empty elements', () => {
    expect(format('<root><reference to="a#b"></reference></root>')).toBe(
      '<root>\n  <reference to="a#b" />\n</root>\n',
    )
  })

  it('breaks long attribute lists across lines', () => {
    const source = `<node alpha="${'a'.repeat(40)}" beta="${'b'.repeat(40)}">t</node>`
    const formatted = format(source)

    expect(formatted.split('\n')[0]).toBe('<node')
    expect(formatted).toContain('  alpha=')
    expect(formatted.split('\n').every((line) => line.length <= 100)).toBe(true)
  })

  it('preserves the prologue and comments', () => {
    const formatted = format('<?xml version="1.0"?><!-- hi --><root>x</root>')

    expect(formatted).toBe('<?xml version="1.0"?>\n<!-- hi -->\n<root>x</root>\n')
  })

  it('refuses to format a broken document', () => {
    const result = formatter.format('<root><child></root>')

    expect(isErr(result)).toBe(true)
  })

  it('is idempotent', () => {
    const once = format('<a><b id="1">text</b><c /></a>')
    expect(format(once)).toBe(once)
  })
})
