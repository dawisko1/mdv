import { Registry } from '@xmled/ioc'
import type { IndexContributor, IndexedResource, ResourceSource } from '@xmled/indexer'
import { InMemoryIndexStore, IndexingService } from '@xmled/indexer'

/** Corpus held in a plain map, keyed by locator. */
class MapSource implements ResourceSource {
  public reads = 0

  public constructor(private readonly documents: Record<string, string>) {}

  public list(): Promise<readonly IndexedResource[]> {
    return Promise.resolve(Object.keys(this.documents).map((locator) => this.describe(locator)))
  }

  public read(resource: IndexedResource): Promise<string> {
    this.reads += 1
    const content = this.documents[resource.locator]
    return content === undefined
      ? Promise.reject(new Error(`unreadable: ${resource.locator}`))
      : Promise.resolve(content)
  }

  public describe(locator: string): IndexedResource {
    return { id: locator, locator, label: locator }
  }
}

/** Indexes each word of a resource. */
const words: IndexContributor = {
  id: 'words',
  extract: (_resource, content) =>
    content
      .split(/\s+/)
      .filter((word) => word.length > 0)
      .map((word) => ({ kind: 'word', term: word })),
}

function service(documents: Record<string, string>): {
  indexing: IndexingService
  source: MapSource
} {
  const source = new MapSource(documents)
  const contributors = new Registry<IndexContributor>()
  contributors.add(words)
  return { indexing: new IndexingService(source, new InMemoryIndexStore(), contributors), source }
}

describe('indexing a corpus', () => {
  it('reads every resource of the corpus', async () => {
    const { indexing } = service({ a: 'alpha beta', b: 'beta gamma' })

    const status = await indexing.scan()

    expect(status.resources).toBe(2)
    expect(status.lastScan).toBe(2)
  })

  it('answers with the terms of the whole corpus, most frequent first', async () => {
    const { indexing } = service({ a: 'alpha beta', b: 'beta gamma' })
    await indexing.scan()

    expect(indexing.query({ kind: 'word' }).map((found) => found.term)).toEqual([
      'beta',
      'alpha',
      'gamma',
    ])
  })

  it('narrows an answer by prefix', async () => {
    const { indexing } = service({ a: 'alpha album beta' })
    await indexing.scan()

    expect(indexing.query({ kind: 'word', prefix: 'al' }).map((found) => found.term)).toEqual([
      'album',
      'alpha',
    ])
  })

  it('joins a scan already in flight instead of starting a second one', async () => {
    const { indexing, source } = service({ a: 'alpha', b: 'beta' })

    await Promise.all([indexing.scan(), indexing.scan(), indexing.scan()])

    expect(source.reads).toBe(2)
  })

  it('replaces what a resource contributed when it is re-indexed', async () => {
    const { indexing } = service({ a: 'alpha' })
    await indexing.scan()

    indexing.refresh('a', 'omega')

    expect(indexing.query({ kind: 'word' }).map((found) => found.term)).toEqual(['omega'])
  })

  it('drops what a forgotten resource contributed', async () => {
    const { indexing } = service({ a: 'alpha', b: 'beta' })
    await indexing.scan()

    indexing.forget('a')

    expect(indexing.query({ kind: 'word' }).map((found) => found.term)).toEqual(['beta'])
    expect(indexing.status().resources).toBe(1)
  })

  it('announces every change', async () => {
    const { indexing } = service({ a: 'alpha' })
    const seen: string[] = []
    indexing.changes.subscribe((event) => seen.push(event.resourceId))

    await indexing.scan()
    indexing.refresh('a', 'omega')

    expect(seen).toEqual(['a', 'a'])
  })

  it('keeps the rest of the corpus when one resource cannot be read', async () => {
    const { indexing, source } = service({ a: 'alpha' })
    jest.spyOn(source, 'list').mockResolvedValue([
      { id: 'a', locator: 'a', label: 'a' },
      { id: 'gone', locator: 'gone', label: 'gone' },
    ])

    const status = await indexing.scan()

    expect(status.failed).toBe(1)
    expect(indexing.query({ kind: 'word' }).map((found) => found.term)).toEqual(['alpha'])
  })
})
