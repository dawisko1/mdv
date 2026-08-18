import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { RangedStorage, WorkProgress } from '../contracts'
import { diagnostic, type Diagnostic } from '../model'
import { PASS_CHUNK_BYTES, DocumentPassService } from './document-pass-service'
import { DocumentDiagnosticService, FINDING_LIMIT } from './document-diagnostic-service'

const PATH = '/w/huge.xml'

/** A handle that reports nowhere and never stops. */
function quietly(): WorkProgress {
  return { advance: () => undefined, stopped: false, pause: () => Promise.resolve() }
}

/**
 * A check that flags one word wherever it appears.
 *
 * Stands in for the real rules so the test is about the sweep — the walking, the
 * placing and the de-duplicating — rather than about which typos are recognised.
 */
function flagging(word: string): (documentId: string, source: string) => readonly Diagnostic[] {
  return (_documentId, source) => {
    const found: Diagnostic[] = []
    for (let at = source.indexOf(word); at !== -1; at = source.indexOf(word, at + word.length)) {
      found.push(
        diagnostic({
          message: `found ${word}`,
          range: { start: at, end: at + word.length },
          severity: 'warning',
          source: 'language',
          code: 'test-rule',
        }),
      )
    }
    return found
  }
}

/** Checks a document held in memory, over the whole file. */
async function checking(
  text: string,
  check: (documentId: string, source: string) => readonly Diagnostic[],
  progress: WorkProgress = quietly(),
): Promise<Awaited<ReturnType<DocumentDiagnosticService['sweep']>>> {
  const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
  const service = new DocumentDiagnosticService(new DocumentPassService(storage), check, {
    run: (_title, work) => work(quietly()),
  })
  return service.sweep({ documentId: 'huge', path: PATH, totalBytes: text.length }, progress)
}

/** Filler long enough to push what follows past a chunk boundary. */
function filler(bytes: number): string {
  const line = '<line>nothing to see here</line>\n'
  return line.repeat(Math.ceil(bytes / line.length))
}

describe('checking a document the editor is not holding all of', () => {
  /*
   * The report: the errors count is not wired to the strategy. The problems
   * list took its findings from the open buffer, which for a windowed document
   * is the window — so it reported the problems of half a megabyte as the
   * problems of the file, and a clean report is exactly what someone opens a
   * problems list to see.
   */
  it('finds a problem far outside the loaded window', async () => {
    const text = `<root>\n${filler(3 * PASS_CHUNK_BYTES)}<teh />\n</root>\n`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(1)
    expect(sweep.complete).toBe(true)
  })

  it('says which line of the document each finding sits on', async () => {
    const text = `<root>\n${filler(2 * PASS_CHUNK_BYTES)}<teh />\n</root>\n`

    const sweep = await checking(text, flagging('teh'))

    // The definition of the answer, computed the slow obvious way, and the same
    // number the gutter shows for that position.
    const at = text.indexOf('<teh')
    expect(sweep.findings[0]!.line).toBe(text.slice(0, at).split('\n').length)
  })

  it('shows the line around each finding', async () => {
    const sweep = await checking('<root>\n  <teh id="x" />\n</root>\n', flagging('teh'))

    expect(sweep.findings[0]!.snippet).toBe('<teh id="x" />')
  })

  it('reports a finding in the overlap only once', async () => {
    // Positioned in the stretch each piece repeats of the last: without the
    // de-duplication every boundary becomes a pair of phantom problems.
    const head = filler(PASS_CHUNK_BYTES).slice(0, PASS_CHUNK_BYTES - 200)
    const text = `${head}<teh />\n${filler(1000)}`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(1)
  })

  it('finds every problem, in document order', async () => {
    const text = `<teh/>\n${filler(1500)}<teh/>\n${filler(1500)}<teh/>\n`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(3)
    const lines = sweep.findings.map((finding) => finding.line)
    expect([...lines].sort((left, right) => left - right)).toEqual(lines)
  })

  it('stops after enough problems and says the list is not all of them', async () => {
    const text = '<teh/>\n'.repeat(FINDING_LIMIT + 500)

    const sweep = await checking(text, flagging('teh'))

    // Holding every finding of a document that is wrong a million times over is
    // the same mistake as holding the document.
    expect(sweep.findings).toHaveLength(FINDING_LIMIT)
    expect(sweep.complete).toBe(false)
  })

  it('reports what it found and that there is more when stopped', async () => {
    const text = `${filler(3 * PASS_CHUNK_BYTES)}<teh />\n`

    const sweep = await checking(text, flagging('teh'), {
      advance: () => undefined,
      stopped: true,
      pause: () => Promise.resolve(),
    })

    expect(sweep.findings).toEqual([])
    // Not "no problems": the difference between having looked and having been
    // stopped is the whole reason a caller asks.
    expect(sweep.complete).toBe(false)
  })
})
