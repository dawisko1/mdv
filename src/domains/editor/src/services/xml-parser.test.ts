import { XmlParser } from './xml-parser'

const parser = new XmlParser()

describe('XmlParser', () => {
  it('builds a tree with attributes and nesting', () => {
    const tree = parser.parse('<note id="n1"><title>Hello</title></note>')

    expect(tree.diagnostics).toHaveLength(0)
    expect(tree.elements.map((element) => element.name)).toEqual(['note', 'title'])
    const [note] = tree.elements
    expect(note?.attributes[0]).toMatchObject({ name: 'id', value: 'n1', quote: '"' })
    expect(note?.closeTagRange).toBeDefined()
  })

  it('records self-closing elements', () => {
    const tree = parser.parse('<root><reference to="other#a" /></root>')
    const reference = tree.elements.find((element) => element.name === 'reference')

    expect(reference?.selfClosing).toBe(true)
    expect(reference?.attributes[0]?.value).toBe('other#a')
  })

  it('reports a missing closing tag but still returns a tree', () => {
    const tree = parser.parse('<root><child></root>')

    expect(tree.diagnostics.map((item) => item.code)).toContain('missing-close')
    expect(tree.elements.map((element) => element.name)).toEqual(['root', 'child'])
  })

  it('reports an unexpected closing tag', () => {
    const tree = parser.parse('<root></other></root>')

    expect(tree.diagnostics[0]).toMatchObject({ code: 'unexpected-close', severity: 'error' })
  })

  it('keeps comments, prologue and character data', () => {
    const tree = parser.parse('<?xml version="1.0"?>\n<!-- note --><root>text</root>')

    expect(tree.roots.map((node) => node.kind)).toEqual([
      'processing-instruction',
      'text',
      'comment',
      'element',
    ])
  })

  it('tolerates a half typed tag', () => {
    const tree = parser.parse('<root><chi')

    expect(tree.elements.map((element) => element.name)).toEqual(['root', 'chi'])
    expect(tree.diagnostics.some((item) => item.code === 'unterminated-tag')).toBe(true)
  })

  it('maps attribute value ranges to the text inside the quotes', () => {
    const source = '<a href="x">t</a>'
    const tree = parser.parse(source)
    const attribute = tree.elements[0]?.attributes[0]

    expect(source.slice(attribute?.valueRange?.start ?? 0, attribute?.valueRange?.end ?? 0)).toBe(
      'x',
    )
  })
})
