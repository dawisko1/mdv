import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { RangedStorage, WorkProgress } from '../contracts'
import { PASS_CHUNK_BYTES, DocumentPassService } from './document-pass-service'
import { DocumentSearchService, MATCH_LIMIT } from './document-search-service'

const PATH = '/w/huge.xml'

/** A handle that reports nowhere and never stops. */
function quietly(): WorkProgress {
  return { advance: () => undefined, stopped: false, pause: () => Promise.resolve() }
}

/** Searches a document held in memory. */
async function search(
  text: string,
  query: string,
  options?: { readonly caseSensitive?: boolean },
): Promise<Awaited<ReturnType<DocumentSearchService['find']>>> {
  const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
  const service = new DocumentSearchService(new DocumentPassService(storage))
  return service.find(
    { path: PATH, totalBytes: text.length, query, ...(options ? { options } : {}) },
    quietly(),
  )
}

/** Filler long enough to push what follows past a chunk boundary. */
function filler(bytes: number): string {
  const line = '<line>nothing to see here</line>\n'
  return line.repeat(Math.ceil(bytes / line.length))
}

describe('searching a document the editor is not holding all of', () => {
  /*
   * The report: search and replace only work within the loaded window. On a
   * two-gigabyte file CodeMirror was reporting "no matches" about a document
   * containing thousands — an answer that looks exactly like the truth.
   */
  it('finds a match far outside the loaded window', async () => {
    const text = `<root>\n${filler(3 * PASS_CHUNK_BYTES)}<needle id="here" />\n</root>\n`

    const found = await search(text, '<needle')

    expect(found.matches).toHaveLength(1)
    expect(found.matches[0]!.byte).toBe(text.indexOf('<needle'))
  })

  it('says which line each match is on', async () => {
    const text = `<root>\n${filler(2 * PASS_CHUNK_BYTES)}<needle />\n</root>\n`

    const found = await search(text, '<needle')

    // The definition of the answer, computed the slow obvious way, and the same
    // number the gutter shows for that position.
    const at = text.indexOf('<needle')
    expect(found.matches[0]!.line).toBe(text.slice(0, at).split('\n').length)
  })

  it('finds a match lying across a chunk boundary', async () => {
    // Positioned so the term straddles the edge of a read: without the overlap
    // it is in neither chunk, and the search says there is nothing there.
    const head = filler(PASS_CHUNK_BYTES).slice(0, PASS_CHUNK_BYTES - 4)
    const text = `${head}<needle />\n${filler(1000)}`

    const found = await search(text, '<needle')

    expect(found.matches.map((match) => match.byte)).toEqual([text.indexOf('<needle')])
  })

  it('reports a match sitting in the overlap only once', async () => {
    const head = filler(PASS_CHUNK_BYTES).slice(0, PASS_CHUNK_BYTES - 200)
    const text = `${head}<needle />\n${filler(1000)}`

    const found = await search(text, '<needle')

    expect(found.matches).toHaveLength(1)
  })

  it('finds every occurrence, in document order', async () => {
    const text = `<a/>\n${filler(1500)}<a/>\n${filler(1500)}<a/>\n`

    const found = await search(text, '<a/>')

    expect(found.matches).toHaveLength(3)
    const offsets = found.matches.map((match) => match.byte)
    expect([...offsets].sort((left, right) => left - right)).toEqual(offsets)
  })

  it('shows the line a match sits on', async () => {
    const found = await search('<root>\n  <item ref="target" />\n</root>\n', 'target')

    expect(found.matches[0]!.preview).toBe('  <item ref="target" />')
  })

  it('ignores case unless asked not to', async () => {
    const text = '<root>\n<Needle />\n</root>\n'

    expect((await search(text, 'needle')).matches).toHaveLength(1)
    expect((await search(text, 'needle', { caseSensitive: true })).matches).toHaveLength(0)
  })

  it('finds nothing for an empty term, without reading anything', async () => {
    const found = await search(filler(1000), '')

    expect(found).toEqual({ matches: [], complete: true, capped: false })
  })
})

describe('a term that matches far too much', () => {
  it('stops looking and says so', async () => {
    const text = '<a/>\n'.repeat(MATCH_LIMIT + 500)

    const found = await search(text, '<a/>')

    // Holding every match of a term that appears a million times is the same
    // mistake as holding the document: the answer has to fit in memory too.
    expect(found.matches).toHaveLength(MATCH_LIMIT)
    expect(found.capped).toBe(true)
    expect(found.complete).toBe(false)
  })
})

describe('a search the user stops', () => {
  it('reports what it found and that there is more', async () => {
    const storage: RangedStorage = new MemoryStorageDriver({
      [PATH]: `${filler(3 * PASS_CHUNK_BYTES)}<needle />\n`,
    })
    const service = new DocumentSearchService(new DocumentPassService(storage))
    const total = (await storage.measure(PATH)) as number

    const found = await service.find(
      { path: PATH, totalBytes: total, query: '<needle' },
      { advance: () => undefined, stopped: true, pause: () => Promise.resolve() },
    )

    expect(found.matches).toEqual([])
    // Not "no matches": the difference between having looked and having been
    // stopped is the whole reason a caller asks.
    expect(found.complete).toBe(false)
  })
})
