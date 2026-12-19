import { FoldingService, MarkdownParser } from '@mdv/editor'

const parser = new MarkdownParser()
const service = new FoldingService()

const DOCUMENT = [
  '# Title',
  '',
  'Intro.',
  '',
  '## Part',
  '',
  '```js',
  'const a = 1',
  '```',
  '',
  '# Next',
  '',
  'Body.',
].join('\n')

/** Offsets of a line, counted from one. */
function line(source: string, number: number): { start: number; end: number } {
  const lines = source.split('\n')
  const start = lines.slice(0, number - 1).reduce((total, text) => total + text.length + 1, 0)
  return { start, end: start + (lines[number - 1]?.length ?? 0) }
}

/** The text a fold on a line hides. */
function hidden(source: string, number: number): string | null {
  const at = line(source, number)
  const region = service.foldableAt(parser.parse(source), at.start, at.end)
  return region ? source.slice(region.start, region.end) : null
}

describe('folding a Markdown document', () => {
  it('folds a heading down to the next heading of its level', () => {
    expect(hidden(DOCUMENT, 1)).toBe('\n\nIntro.\n\n## Part\n\n```js\nconst a = 1\n```')
  })

  it('folds a sub-heading inside its parent section', () => {
    expect(hidden(DOCUMENT, 5)).toBe('\n\n```js\nconst a = 1\n```')
  })

  it('folds a code block, keeping both fences visible', () => {
    expect(hidden(DOCUMENT, 7)).toBe('\nconst a = 1')
  })

  it('folds the last section to the end of the document', () => {
    expect(hidden(DOCUMENT, 11)).toBe('\n\nBody.')
  })

  it('offers nothing on a line that opens nothing', () => {
    expect(hidden(DOCUMENT, 3)).toBeNull()
  })

  it('offers nothing for a heading with nothing under it', () => {
    expect(hidden('# One\n# Two', 1)).toBeNull()
  })

  it('lists every collapsible region of a document', () => {
    expect(service.regions(parser.parse(DOCUMENT))).toHaveLength(4)
  })
})
