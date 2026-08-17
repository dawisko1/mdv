import type { CompletionItem } from '../model'
import type { ReferenceIndexPort, SchemaProvider } from '../contracts'
import { CompletionService } from '@xmled/editor'
import { IndexedSchemaProvider } from './indexed-schema-provider'
import { NullReferenceIndex } from './null-reference-index'
import { XmlParser } from './xml-parser'

const parser = new XmlParser()

const corpus = `
<note id="a" status="draft">
  <title>Existing</title>
  <body kind="prose">text</body>
  <section id="s1"><title>Nested</title></section>
</note>`

function schemaOfCorpus(): SchemaProvider {
  const provider = new IndexedSchemaProvider()
  provider.learn('corpus', parser.parse(corpus))
  return provider
}

/** Proposes at the `|` marker of the given source. */
function propose(
  withCaret: string,
  references: ReferenceIndexPort = new NullReferenceIndex(),
): readonly CompletionItem[] {
  const offset = withCaret.indexOf('|')
  const source = withCaret.replace('|', '')
  const service = new CompletionService(parser, schemaOfCorpus(), references)
  return service.propose({ documentId: 'doc', source, offset })
}

const labelsOf = (items: readonly CompletionItem[]): string[] => items.map((item) => item.label)

describe('CompletionService', () => {
  it('proposes elements seen inside the same parent first', () => {
    const labels = labelsOf(propose('<note><|</note>'))

    expect(labels).toEqual(expect.arrayContaining(['title', 'body', 'section']))
    expect(labels.indexOf('title')).toBeLessThan(labels.indexOf('note'))
  })

  it('filters element proposals by the typed prefix', () => {
    expect(labelsOf(propose('<note><sec|</note>'))).toEqual(['section'])
  })

  it('proposes attributes of the element being edited', () => {
    const items = propose('<note |>')

    expect(labelsOf(items)).toEqual(['id', 'status'])
    expect(items[0]).toMatchObject({ insertText: 'id=""', cursorOffset: 4, kind: 'attribute' })
  })

  it('does not propose an attribute the tag already carries', () => {
    // An attribute may appear once per element, so proposing one that is
    // already written is proposing something invalid.
    expect(labelsOf(propose('<note id="a" |>'))).toEqual(['status'])
  })

  it('ignores an attribute written after the caret', () => {
    expect(labelsOf(propose('<note | status="draft">'))).toEqual(['id'])
  })

  it('still proposes the attribute being retyped', () => {
    // The name under the caret is what the proposals are answering; excluding
    // it would empty the list the moment the user typed its first letter.
    expect(labelsOf(propose('<note st|>'))).toEqual(['status'])
  })

  it('does not mistake an equals sign inside a value for an attribute', () => {
    expect(labelsOf(propose('<note status="a=b" |>'))).toEqual(['id'])
  })

  it('proposes values already used for the attribute', () => {
    expect(labelsOf(propose('<note status="|">'))).toEqual(['draft'])
  })

  it('proposes documents and anchors inside reference targets', () => {
    const references: ReferenceIndexPort = {
      documents: () => [{ id: 'guide', path: '/w/guide.xml', title: 'Guide' }],
      anchors: () => ['intro'],
    }

    expect(labelsOf(propose('<reference to="|" />', references))).toEqual(['guide', 'guide#intro'])
  })

  it('offers the reference snippet with the caret inside the quotes', () => {
    const snippet = propose('<note><|</note>').find((item) => item.kind === 'snippet')

    expect(snippet?.insertText).toBe('reference to="" />')
    expect(snippet?.cursorOffset).toBe('reference to="'.length)
  })

  it('stays silent in character data', () => {
    expect(propose('<note>plain text|</note>')).toEqual([])
  })

  it('stays silent inside a closing tag', () => {
    expect(propose('<note></no|te>')).toEqual([])
  })
})
