import { MarkdownRenderer } from './markdown-renderer'

const renderer = new MarkdownRenderer()

describe('rendering a document for the preview', () => {
  it('gives headings the anchors the parser derives', () => {
    const html = renderer.render('# Getting started\n\n## Getting started\n', 'doc')

    expect(html).toContain('<h1 id="getting-started">')
    expect(html).toContain('<h2 id="getting-started-1">')
  })

  it('turns a wiki link into a link to a document of the workspace', () => {
    const html = renderer.render('See [[notes/guide#Intro|the guide]].', 'doc')

    expect(html).toContain(
      '<a href="#" class="wikilink" data-mdv-document="notes/guide" data-mdv-anchor="intro">the guide</a>',
    )
  })

  it('resolves a relative Markdown link from the document it is written in', () => {
    const html = renderer.render('[up](../guide.md#part)', 'notes/today')

    expect(html).toContain('data-mdv-document="guide"')
    expect(html).toContain('data-mdv-anchor="part"')
  })

  it('marks a link to the outside world as external', () => {
    expect(renderer.render('[site](https://example.com)', 'doc')).toContain(
      '<a href="https://example.com" data-mdv-external="true">site</a>',
    )
  })

  it('numbers task boxes in document order', () => {
    const html = renderer.render('- [ ] one\n- [x] two\n', 'doc')

    expect(html).toContain('data-mdv-task="0"')
    expect(html).toContain('data-mdv-task="1" checked')
  })

  it('renders a file that starts with a byte order mark', () => {
    expect(renderer.render('\uFEFF# Hello\n', 'doc')).toContain('<h1 id="hello">Hello</h1>')
  })

  it('escapes what a wiki link label says', () => {
    expect(renderer.render('[[a|<b>]]', 'doc')).toContain('&lt;b&gt;')
  })
})

describe('characters that pass for a space or a line break', () => {
  it('renders the heading and the bold the author sees', () => {
    for (const source of [
      '#\u00a0Zażółć\n\n**gęślą**\n',
      '\u200b# Zażółć\n\n**gęślą**\n',
      '# Zażółć\u2028\u2028**gęślą**\n',
      '# Zażółć\r\r**gęślą**\r',
      '# Zażółć\r\n\r\n**gęślą**\n',
    ]) {
      const html = renderer.render(source, 'doc')

      expect(html).toContain('<h1 id="zażółć">Zażółć</h1>')
      expect(html).toContain('<strong>gęślą</strong>')
    }
  })
})
