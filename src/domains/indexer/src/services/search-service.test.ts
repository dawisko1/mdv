import type { ResourceSource } from '../contracts'
import type { IndexedResource } from '../model'
import { SearchService } from './search-service'

/** A corpus held in a map, keyed by locator. */
function corpus(documents: Record<string, string>): ResourceSource {
  const resources = Object.keys(documents).map((locator) => ({
    id: locator,
    locator,
    label: locator.split('/').pop() ?? locator,
  }))
  return {
    list: async () => resources,
    read: async (resource: IndexedResource) => documents[resource.locator] ?? '',
    describe: (locator: string) => ({
      id: locator,
      locator,
      label: locator.split('/').pop() ?? locator,
    }),
  }
}

const WORKSPACE = {
  '/w/guide.xml': '<guide>\n  <title>Guide</title>\n  <para>read the guide</para>\n</guide>',
  '/w/notes/one.xml': '<one>\n  <para>a guide to nothing</para>\n</one>',
  '/w/notes/two.xml': '<two>\n  <para>unrelated</para>\n</two>',
}

function service(documents: Record<string, string> = WORKSPACE): SearchService {
  return new SearchService(corpus(documents))
}

describe('searching the whole corpus', () => {
  it('finds every occurrence, in every resource', async () => {
    const found = await service().search({ text: 'guide' })

    expect(found.hits.map((hit) => hit.resource.label)).toEqual(['guide.xml', 'one.xml'])
    expect(found.matched).toBe(5)
  })

  it('reports where each occurrence is', async () => {
    const found = await service().search({ text: 'title' })

    expect(found.hits[0]?.matches[0]).toMatchObject({ line: 2, column: 4 })
  })

  it('hands back the whole line, so a result reads without opening the file', async () => {
    const found = await service().search({ text: 'unrelated' })

    expect(found.hits[0]?.matches[0]?.preview).toBe('  <para>unrelated</para>')
  })

  it('ignores case by default and respects it when asked', async () => {
    expect((await service().search({ text: 'GUIDE' })).matched).toBe(5)
    expect((await service().search({ text: 'GUIDE', caseSensitive: true })).matched).toBe(0)
  })

  it('matches a whole word only when asked', async () => {
    const documents = { '/w/a.xml': 'guide guidebook' }

    expect((await service(documents).search({ text: 'guide' })).matched).toBe(2)
    expect((await service(documents).search({ text: 'guide', wholeWord: true })).matched).toBe(1)
  })

  it('treats the text literally unless it is told otherwise', async () => {
    const documents = { '/w/a.xml': 'a.b and axb' }

    expect((await service(documents).search({ text: 'a.b' })).matched).toBe(1)
    expect((await service(documents).search({ text: 'a.b', regex: true })).matched).toBe(2)
  })

  it('finds nothing for an empty query rather than everything', async () => {
    expect((await service().search({ text: '   ' })).hits).toEqual([])
  })

  it('says nothing rather than throwing on a half-typed expression', async () => {
    // A search box spends most of its life holding an invalid pattern.
    expect((await service().search({ text: '(unclosed', regex: true })).hits).toEqual([])
  })

  it('does not hang on an expression that can match nothing', async () => {
    expect((await service().search({ text: 'x*', regex: true })).matched).toBeLessThan(1000)
  })
})

describe('searching inside a subset of the corpus', () => {
  it('narrows to resources whose address contains the filter', async () => {
    const found = await service().search({ text: 'para', include: 'notes' })

    expect(found.hits.map((hit) => hit.resource.label)).toEqual(['one.xml', 'two.xml'])
  })

  it('finds nothing when the filter matches no resource', async () => {
    expect((await service().search({ text: 'para', include: 'archive' })).hits).toEqual([])
  })
})

describe('searching for files by name', () => {
  it('lists the resources whose name contains the text', async () => {
    const found = await service().searchFiles({ text: 'one' })

    expect(found.map((hit) => hit.resource.label)).toEqual(['one.xml'])
  })

  it('puts a name that starts with the text first', async () => {
    const found = await service({
      '/w/one.xml': '',
      '/w/someone.xml': '',
    }).searchFiles({ text: 'one' })

    expect(found.map((hit) => hit.resource.label)).toEqual(['one.xml', 'someone.xml'])
  })

  it('ignores the contents entirely', async () => {
    expect(await service().searchFiles({ text: 'unrelated' })).toEqual([])
  })
})

describe('planning a replacement', () => {
  it('rewrites every occurrence, and says how many', async () => {
    const { plans } = await service().planReplacement({ text: 'guide' }, 'manual')

    expect(plans.map((plan) => plan.resource.label)).toEqual(['guide.xml', 'one.xml'])
    expect(plans[0]?.contents).toContain('<manual>')
    expect(plans.reduce((sum, plan) => sum + plan.replaced, 0)).toBe(5)
  })

  it('leaves resources without a match out of the plan', async () => {
    const { plans } = await service().planReplacement({ text: 'unrelated' }, 'related')

    expect(plans).toHaveLength(1)
    expect(plans[0]?.resource.label).toBe('two.xml')
  })

  it('does not write anything itself', async () => {
    const documents = { ...WORKSPACE }

    await service(documents).planReplacement({ text: 'guide' }, 'manual')

    // Replacing text is a storage intent; this domain reads the corpus and
    // hands back what the result would be (ADR 024).
    expect(documents['/w/guide.xml']).toContain('<guide>')
  })

  it('honours the include filter', async () => {
    const { plans } = await service().planReplacement({ text: 'para', include: 'notes' }, 'p')

    expect(plans.map((plan) => plan.resource.label)).toEqual(['one.xml', 'two.xml'])
  })
})

describe('a search that would return too much', () => {
  it('stops at the limit and says so', async () => {
    const documents = { '/w/a.xml': 'x '.repeat(50) }

    const found = await service(documents).search({ text: 'x', limit: 10 })

    expect(found.matched).toBe(10)
    expect(found.truncated).toBe(true)
  })
})

describe('a resource too large to hold', () => {
  /** A corpus whose one document is bigger than the chunking threshold. */
  function enormous(body: string): {
    source: ResourceSource
    reads: () => number
  } {
    let wholeReads = 0
    const resource = { id: 'huge', locator: '/w/huge.xml', label: 'huge.xml' }
    return {
      reads: () => wholeReads,
      source: {
        list: async () => [resource],
        read: async () => {
          wholeReads += 1
          return body
        },
        measure: async () => Buffer.byteLength(body, 'utf8'),
        readRange: async (_resource, start, end) =>
          Buffer.from(body, 'utf8').subarray(Math.max(0, start), Math.max(0, end)).toString('utf8'),
        describe: () => resource,
      },
    }
  }

  /** Filler with one needle planted well past the first chunk. */
  function withNeedleAt(bytes: number): string {
    const line = '<line>filler</line>\n'
    const head = line.repeat(Math.ceil(bytes / line.length))
    return `${head}<line>NEEDLE</line>\n${line.repeat(1000)}`
  }

  it('finds a match far beyond what it could hold in one read', async () => {
    const held = enormous(withNeedleAt(6 * 1024 * 1024))

    const found = await new SearchService(held.source).search({ text: 'NEEDLE' })

    // Reading the whole document would defeat the exercise; searching only the
    // part that happened to fit would answer the wrong question in silence.
    expect(found.matched).toBe(1)
    expect(held.reads()).toBe(0)
  })

  it('reports the position in the document, not in the chunk', async () => {
    const body = withNeedleAt(6 * 1024 * 1024)
    const held = enormous(body)

    const found = await new SearchService(held.source).search({ text: 'NEEDLE' })

    expect(found.hits[0]?.matches[0]?.start).toBe(body.indexOf('NEEDLE'))
  })

  it('reports the line in the document, not in the chunk', async () => {
    const body = withNeedleAt(6 * 1024 * 1024)
    const held = enormous(body)

    const found = await new SearchService(held.source).search({ text: 'NEEDLE' })

    // Counting newlines per chunk and forgetting the ones before it would put
    // every match on a line near the top of the file.
    const expected = body.slice(0, body.indexOf('NEEDLE')).split('\n').length
    expect(found.hits[0]?.matches[0]?.line).toBe(expected)
  })

  it('reports a match only once despite the overlap between chunks', async () => {
    const held = enormous(withNeedleAt(6 * 1024 * 1024))

    const found = await new SearchService(held.source).search({ text: 'NEEDLE' })

    expect(found.hits[0]?.matches).toHaveLength(1)
  })

  it('refuses to plan a replacement it would have to truncate', async () => {
    const held = enormous(withNeedleAt(6 * 1024 * 1024))

    const { plans, skipped } = await new SearchService(held.source).planReplacement(
      { text: 'NEEDLE' },
      'FOUND',
    )

    // A plan is the resource's whole new text and the caller writes it as such,
    // so a resource that cannot be read whole would be cut down to the part
    // that was read.
    expect(plans).toEqual([])
    expect(skipped.map((resource) => resource.label)).toEqual(['huge.xml'])
  })
})
