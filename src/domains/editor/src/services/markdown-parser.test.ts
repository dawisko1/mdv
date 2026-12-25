import { MarkdownParser } from './markdown-parser'

const parser = new MarkdownParser()

/** The text a range covers. */
function textAt(source: string, range: { start: number; end: number }): string {
  return source.slice(range.start, range.end)
}

describe('parsing Markdown', () => {
  it('reads ATX and setext headings, with slugs GitHub would give them', () => {
    const source =
      '# Getting started\n\nIntro.\n\nNext steps\n----------\n\n## Getting started ##\n'

    const headings = parser.parse(source).headings

    expect(headings.map((heading) => [heading.level, heading.text, heading.slug])).toEqual([
      [1, 'Getting started', 'getting-started'],
      [2, 'Next steps', 'next-steps'],
      [2, 'Getting started', 'getting-started-1'],
    ])
    expect(textAt(source, headings[0]!.textRange)).toBe('Getting started')
  })

  it('reads a heading on the first line of a file that starts with a byte order mark', () => {
    const source = '\uFEFF# Hello\n'

    const [heading] = new MarkdownParser().parse(source).headings

    expect(heading?.text).toBe('Hello')
    expect(source.slice(heading!.textRange.start, heading!.textRange.end)).toBe('Hello')
  })

  it('does not take `#tag` for a heading', () => {
    const tree = parser.parse('#tag at the start\n')

    expect(tree.headings).toEqual([])
    expect(tree.tags.map((tag) => tag.name)).toEqual(['tag'])
  })

  it('reads fenced code with its language and keeps it out of prose', () => {
    const source = 'Text.\n\n```ts\nconst teh = 1\n```\n'

    const tree = parser.parse(source)

    expect(tree.codeBlocks[0]).toMatchObject({ fence: '```', language: 'ts' })
    expect(textAt(source, tree.codeBlocks[0]!.contentRange)).toBe('const teh = 1\n')
    expect(tree.prose.map((stretch) => stretch.text)).toEqual(['Text.'])
  })

  it('reports a fence that never closes', () => {
    expect(parser.parse('```\ncode\n').diagnostics.map((item) => item.code)).toEqual([
      'unclosed-fence',
    ])
  })

  it('reads wiki links with anchors and labels', () => {
    const source = 'See [[notes/guide#Intro|the guide]].'

    const [link] = parser.parse(source).links

    expect(link).toMatchObject({
      style: 'wiki',
      target: 'notes/guide',
      anchor: 'Intro',
      label: 'the guide',
    })
    expect(textAt(source, link!.targetRange)).toBe('notes/guide')
  })

  it('reads inline links, images, definitions and autolinks', () => {
    const source = [
      'A [link](other.md#part "Title"), an ![image](pic.png) and <https://example.com>.',
      '',
      '[ref]: ../elsewhere.md',
    ].join('\n')

    const links = parser.parse(source).links

    expect(links.map((link) => [link.style, link.target, link.anchor])).toEqual([
      ['inline', 'other.md', 'part'],
      ['image', 'pic.png', undefined],
      ['autolink', 'https://example.com', undefined],
      ['definition', '../elsewhere.md', undefined],
    ])
  })

  it('does not read links inside code spans', () => {
    expect(parser.parse('Use `[[not a link]]` here.').links).toEqual([])
  })

  it('blanks syntax out of prose without moving any offset', () => {
    const source = '- Read [teh guide](guide.md) now'

    const [stretch] = parser.parse(source).prose

    expect(stretch!.text).toHaveLength(source.length)
    expect(stretch!.text.slice(source.indexOf('teh'), source.indexOf('teh') + 9)).toBe('teh guide')
    expect(stretch!.text).not.toContain('guide.md')
    expect(stretch!.text.startsWith('-')).toBe(false)
  })

  it('reads list items and quotes as blocks', () => {
    const kinds = parser.parse('- one\n- two\n\n> quoted\n> on\n').blocks.map((block) => block.kind)

    expect(kinds).toEqual(['list-item', 'list-item', 'quote'])
  })

  it('skips front matter', () => {
    const tree = parser.parse('---\ntitle: Teh\n---\n\n# Body\n')

    expect(tree.blocks[0]?.kind).toBe('front-matter')
    expect(tree.prose.map((stretch) => stretch.text)).toEqual(['Body'])
  })

  it('does not take a footnote for a link definition', () => {
    expect(parser.parse('Text.[^1]\n\n[^1]: Some text here.\n').links).toEqual([])
  })

  it('reports a heading that skips a level, offering the right one', () => {
    const [finding] = parser.parse('# One\n\n### Three\n').diagnostics

    expect(finding).toMatchObject({ code: 'heading-increment', suggestions: ['##'] })
  })

  it('reports a heading missing its space', () => {
    const [finding] = parser.parse('##Heading\n').diagnostics

    expect(finding).toMatchObject({ code: 'heading-space', suggestions: ['## '] })
  })

  it('reports a link to a heading this document does not have', () => {
    const codes = parser
      .parse('# Here\n\n[ok](#here) and [broken](#there)\n')
      .diagnostics.map((item) => item.code)

    expect(codes).toEqual(['unknown-local-anchor'])
  })
})

describe('characters that pass for a space or a line break', () => {
  /** The heading texts of a source. */
  const headings = (source: string): string[] =>
    parser.parse(source).headings.map((heading) => heading.text)

  it.each([
    ['a non-breaking space after the marker', '#\u00a0Zażółć\n'],
    ['a zero-width space before the marker', '\u200b# Zażółć\n'],
    ['an ideographic space after the marker', '#\u3000Zażółć\n'],
    ['old Mac line breaks', '# Zażółć\r\rtext\r'],
    ['a Unicode line separator', '# Zażółć\u2028text\n'],
  ])('reads a heading past %s', (_what, source) => {
    expect(headings(source)).toEqual(['Zażółć'])
  })

  it('points at the same characters in the source', () => {
    const source = 'x\r\r#\u00a0Zażółć\r'
    const [heading] = parser.parse(source).headings

    expect(textAt(source, heading!.textRange)).toBe('Zażółć')
  })

  it('leaves a date kept together alone', () => {
    expect(parser.parse('12.\u00a0maja\n').blocks[0]?.kind).toBe('paragraph')
  })

  it('reads tags and anchors in any alphabet', () => {
    const tree = parser.parse('# Żółć i\u0301\n\n#żółw #projekt-ź\n')

    expect(tree.tags.map((tag) => tag.name)).toEqual(['żółw', 'projekt-ź'])
    expect(tree.headings[0]?.slug).toBe('żółć-i\u0301')
  })
})
