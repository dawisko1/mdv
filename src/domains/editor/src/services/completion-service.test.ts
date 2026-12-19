import type { CompletionItem } from '../model'
import type { ReferenceIndexPort, SchemaProvider } from '../contracts'
import { CompletionService } from '@mdv/editor'
import { IndexedSchemaProvider } from './indexed-schema-provider'
import { NullReferenceIndex } from './null-reference-index'
import { MarkdownParser } from './markdown-parser'

const parser = new MarkdownParser()

const corpus = `# Corpus

Tagged #project and #project/alpha and #reading.

\`\`\`python
print("hi")
\`\`\`

\`\`\`python
print("again")
\`\`\`
`

function schemaOfCorpus(): SchemaProvider {
  const provider = new IndexedSchemaProvider()
  provider.learn('corpus', parser.parse(corpus))
  return provider
}

const references: ReferenceIndexPort = {
  documents: () => [
    { id: 'guide', path: '/w/guide.md', title: 'Guide' },
    { id: 'notes/daily', path: '/w/notes/daily.md', title: 'daily' },
  ],
  anchors: (id) => (id === 'guide' ? ['intro'] : []),
}

/** Proposes at the `|` marker of the given source. */
function propose(
  withCaret: string,
  index: ReferenceIndexPort = references,
  documentId = 'notes/today',
): readonly CompletionItem[] {
  const offset = withCaret.indexOf('|')
  const source = withCaret.replace('|', '')
  const service = new CompletionService(parser, schemaOfCorpus(), index)
  return service.propose({ documentId, source, offset })
}

const labelsOf = (items: readonly CompletionItem[]): string[] => items.map((item) => item.label)

describe('CompletionService', () => {
  it('proposes documents and their headings inside a wiki link', () => {
    expect(labelsOf(propose('See [[|'))).toEqual(['guide', 'notes/daily', 'guide#intro'])
  })

  it('closes the link unless it is already closed', () => {
    expect(propose('See [[gui|')[0]?.insertText).toBe('guide]]')
    expect(propose('See [[gui|]]')[0]?.insertText).toBe('guide')
    expect(propose('See [it](../gui|')[0]?.insertText).toBe('../guide.md)')
  })

  it('filters wiki link proposals by what is typed', () => {
    expect(labelsOf(propose('See [[dai|'))).toEqual(['notes/daily'])
  })

  it('writes inline link targets relative to the document being edited', () => {
    const labels = labelsOf(propose('See [the guide](|'))

    expect(labels).toEqual(['../guide.md', 'daily.md', '../guide.md#intro'])
  })

  it('proposes the headings of this document after `](#`', () => {
    const items = propose('# Getting started\n\n## Next steps\n\nJump to [it](#|')

    expect(labelsOf(items)).toEqual(['getting-started', 'next-steps'])
    expect(items[0]?.detail).toBe('Getting started')
  })

  it('proposes code languages after an opening fence, the corpus first', () => {
    const labels = labelsOf(propose('```py|'))

    expect(labels[0]).toBe('python')
  })

  it('proposes nothing inside a code block', () => {
    expect(propose('```\n[[|\n```')).toEqual([])
  })

  it('proposes tags seen in the workspace', () => {
    expect(labelsOf(propose('Filed under #proj|'))).toEqual(['project', 'project/alpha'])
  })

  it('does not take a heading for a tag', () => {
    expect(propose('# |')).toEqual([])
  })

  it('stays silent in plain prose', () => {
    expect(propose('plain text|', new NullReferenceIndex())).toEqual([])
  })
})
