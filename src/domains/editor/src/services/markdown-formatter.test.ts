import { MarkdownFormatter } from './markdown-formatter'
import { MarkdownParser } from './markdown-parser'

const formatter = new MarkdownFormatter(new MarkdownParser())

/** Formats a source, failing the test when formatting is refused. */
function format(source: string): string {
  const result = formatter.format(source)
  if (!result.ok) {
    throw result.error
  }
  return result.value
}

describe('formatting Markdown', () => {
  it('normalises headings', () => {
    expect(format('#   Title   ##\n##Next')).toBe('# Title\n\n## Next\n')
  })

  it('puts a blank line around headings and code blocks', () => {
    expect(format('Intro.\n# Title\nText.\n```\ncode\n```\nAfter.')).toBe(
      'Intro.\n\n# Title\n\nText.\n\n```\ncode\n```\n\nAfter.\n',
    )
  })

  it('collapses runs of blank lines', () => {
    expect(format('One.\n\n\n\nTwo.\n\n\n')).toBe('One.\n\nTwo.\n')
  })

  it('uses one bullet marker throughout', () => {
    expect(format('* one\n+ two\n  * nested\n')).toBe('- one\n- two\n  - nested\n')
  })

  it('leaves a thematic break alone', () => {
    expect(format('Above.\n\n* * *\n\nBelow.')).toBe('Above.\n\n* * *\n\nBelow.\n')
  })

  it('strips trailing whitespace but keeps a hard line break', () => {
    expect(format('Line one  \nLine two   \nLine three \n')).toBe(
      'Line one  \nLine two  \nLine three\n',
    )
  })

  it('reproduces code byte for byte', () => {
    const code = '```py\n*  not a list   \n\n\n\n#not a heading\n```\n'

    expect(format(code)).toBe(code)
  })

  it('keeps a byte order mark and formats the heading after it', () => {
    expect(format('\uFEFF#  Hello')).toBe('\uFEFF# Hello\n')
  })

  it('reproduces an HTML block as written', () => {
    const html = '<pre>\n*  keep   \n</pre>\n'

    expect(format(html)).toBe(html)
  })

  it('refuses a document whose code block never closes', () => {
    expect(formatter.format('# Title\n\n```\ncode').ok).toBe(false)
  })

  it('writes the line ending it is asked for', () => {
    const result = formatter.format('# A\nB', { endOfLine: '\r\n' })

    expect(result.ok && result.value).toBe('# A\r\n\r\nB\r\n')
  })
})

describe('formatting without changing what kind of file it is', () => {
  it('keeps Windows line endings', () => {
    expect(format('#  A\r\ntext\r\n')).toBe('# A\r\n\r\ntext\r\n')
  })

  it('writes ordinary spaces where the marker needs them', () => {
    expect(format('#\u00a0A\n')).toBe('# A\n')
  })

  it('leaves odd spaces in code as they are', () => {
    const code = '```\n#\u00a0x\u2028y\n```\n'

    expect(format(code)).toBe(code)
  })
})
