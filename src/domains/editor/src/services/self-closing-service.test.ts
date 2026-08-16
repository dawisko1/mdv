import { SelfClosingService, XmlParser, XmlScanner } from '@xmled/editor'
import type { SelfCloseEdit } from '@xmled/editor'

const parser = new XmlParser(new XmlScanner())
const service = new SelfClosingService()

/** Applies an edit the way the view would, in one pass. */
function apply(source: string, edit: SelfCloseEdit, caret: number): string {
  const [first, ...rest] = edit.removals
  const ranges = [...rest].sort((left, right) => right.start - left.start)
  let result = source
  for (const removal of ranges) {
    result = result.slice(0, removal.start) + result.slice(removal.end)
  }
  return first
    ? result.slice(0, first.start) + edit.insert + result.slice(first.end)
    : result.slice(0, caret) + edit.insert + result.slice(caret)
}

/** Resolves the edit for a source marked with `|` at the caret. */
function resolve(marked: string): { edit: SelfCloseEdit | null; source: string; caret: number } {
  const caret = marked.indexOf('|')
  const source = marked.replace('|', '')
  return { edit: service.resolve(parser.parse(source), caret), source, caret }
}

describe('typing a slash inside an open tag', () => {
  it('closes the element and removes the closing tag', () => {
    const { edit, source, caret } = resolve('<root><item|></item></root>')

    expect(edit).not.toBeNull()
    expect(apply(source, edit!, caret)).toBe('<root><item/></root>')
  })

  it('closes an element that has attributes', () => {
    const { edit, source, caret } = resolve('<root><item id="a"|></item></root>')

    expect(apply(source, edit!, caret)).toBe('<root><item id="a"/></root>')
  })

  it('puts the caret after the inserted bracket', () => {
    const { edit, caret } = resolve('<root><item|></item></root>')

    expect(edit?.caret).toBe(caret + 2)
  })

  it('refuses inside an attribute value, where a slash is a slash', () => {
    const { edit } = resolve('<root><item path="a|b"></item></root>')

    expect(edit).toBeNull()
  })

  it('refuses when the element holds content that collapsing would delete', () => {
    const { edit } = resolve('<root><item|>text</item></root>')

    expect(edit).toBeNull()
  })

  it('refuses when the element holds child elements', () => {
    const { edit } = resolve('<root><item|><child /></item></root>')

    expect(edit).toBeNull()
  })

  it('refuses in the middle of the attribute list', () => {
    const { edit } = resolve('<root><item | id="a"></item></root>')

    expect(edit).toBeNull()
  })

  it('refuses just after the opening bracket, where a closing tag is meant', () => {
    const { edit } = resolve('<root><|item></item></root>')

    expect(edit).toBeNull()
  })

  it('refuses outside any tag', () => {
    const { edit } = resolve('<root>text | more</root>')

    expect(edit).toBeNull()
  })

  it('refuses on an element that is already self-closed', () => {
    const { edit } = resolve('<root><item |/></root>')

    expect(edit).toBeNull()
  })
})
