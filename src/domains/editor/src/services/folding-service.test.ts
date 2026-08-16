import { FoldingService, XmlParser, XmlScanner } from '@xmled/editor'

const parser = new XmlParser(new XmlScanner())
const service = new FoldingService()

const DOCUMENT = ['<root>', '  <item>', '    <name>Ada</name>', '  </item>', '</root>'].join('\n')

/** Offsets of a line, counted from one. */
function line(source: string, number: number): { start: number; end: number } {
  const lines = source.split('\n')
  const start = lines.slice(0, number - 1).reduce((total, text) => total + text.length + 1, 0)
  return { start, end: start + (lines[number - 1]?.length ?? 0) }
}

describe('folding an element', () => {
  it('hides the children of the element opened on the line', () => {
    const first = line(DOCUMENT, 2)

    const region = service.foldableAt(parser.parse(DOCUMENT), first.start, first.end)

    expect(DOCUMENT.slice(region!.start, region!.end)).toBe('\n    <name>Ada</name>\n  ')
  })

  it('keeps both tags visible', () => {
    const first = line(DOCUMENT, 1)

    const region = service.foldableAt(parser.parse(DOCUMENT), first.start, first.end)

    expect(DOCUMENT.slice(region!.start - 1, region!.start)).toBe('>')
    expect(DOCUMENT.slice(region!.end)).toBe('</root>')
  })

  it('offers nothing on a line that opens no element', () => {
    const third = line(DOCUMENT, 4)

    expect(service.foldableAt(parser.parse(DOCUMENT), third.start, third.end)).toBeNull()
  })

  it('offers nothing for a self-closed element', () => {
    const source = '<root>\n  <item />\n</root>'
    const second = line(source, 2)

    expect(service.foldableAt(parser.parse(source), second.start, second.end)).toBeNull()
  })

  it('offers nothing for an empty element', () => {
    const source = '<root>\n  <item></item>\n</root>'
    const second = line(source, 2)

    expect(service.foldableAt(parser.parse(source), second.start, second.end)).toBeNull()
  })

  it('lists every collapsible region of a document', () => {
    expect(service.regions(parser.parse(DOCUMENT))).toHaveLength(3)
  })
})
