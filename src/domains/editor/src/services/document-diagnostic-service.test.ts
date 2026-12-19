import { MemoryStorageDriver } from '@mdv/storage-drivers'
import type { RangedStorage, WorkProgress } from '../contracts'
import { diagnostic, type Diagnostic } from '../model'
import { PASS_CHUNK_BYTES, DocumentPassService } from './document-pass-service'
import { MarkdownParser } from './markdown-parser'
import { DocumentDiagnosticService, FINDING_LIMIT } from './document-diagnostic-service'

const PATH = '/w/huge.md'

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
  const line = 'Nothing to see here.\n\n'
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
    const text = `# Root\n\n${filler(3 * PASS_CHUNK_BYTES)}teh\n\n`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(1)
    expect(sweep.complete).toBe(true)
  })

  it('says which line of the document each finding sits on', async () => {
    const text = `# Root\n\n${filler(2 * PASS_CHUNK_BYTES)}teh\n\n`

    const sweep = await checking(text, flagging('teh'))

    // The definition of the answer, computed the slow obvious way, and the same
    // number the gutter shows for that position.
    const at = text.indexOf('teh')
    expect(sweep.findings[0]!.line).toBe(text.slice(0, at).split('\n').length)
  })

  it('shows the line around each finding', async () => {
    const sweep = await checking('# Root\n\nteh is here\n', flagging('teh'))

    expect(sweep.findings[0]!.snippet).toBe('teh is here')
  })

  it('reports a finding in the overlap only once', async () => {
    // Positioned in the stretch each piece repeats of the last: without the
    // de-duplication every boundary becomes a pair of phantom problems.
    const head = filler(PASS_CHUNK_BYTES).slice(0, PASS_CHUNK_BYTES - 200)
    const text = `${head}teh\n\n${filler(1000)}`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(1)
  })

  it('finds every problem, in document order', async () => {
    const text = `teh\n\n${filler(1500)}teh\n\n${filler(1500)}teh\n\n`

    const sweep = await checking(text, flagging('teh'))

    expect(sweep.findings).toHaveLength(3)
    const lines = sweep.findings.map((finding) => finding.line)
    expect([...lines].sort((left, right) => left - right)).toEqual(lines)
  })

  it('stops after enough problems and says the list is not all of them', async () => {
    const text = 'teh\n\n'.repeat(FINDING_LIMIT + 500)

    const sweep = await checking(text, flagging('teh'))

    // Holding every finding of a document that is wrong a million times over is
    // the same mistake as holding the document.
    expect(sweep.findings).toHaveLength(FINDING_LIMIT)
    expect(sweep.complete).toBe(false)
  })

  it('reports what it found and that there is more when stopped', async () => {
    const text = `${filler(3 * PASS_CHUNK_BYTES)}teh\n\n`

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

describe('cutting the document where the Markdown allows', () => {
  /*
   * A pass reads bytes, and a byte count lands wherever it lands — in the
   * middle of a code block, as often as not. Handed to a parser, the piece
   * before the boundary is a fence that never closes, and the problems list
   * fills with code blocks the document closes perfectly well.
   */
  it('does not report a code block straddling a piece boundary as unclosed', async () => {
    const head = filler(PASS_CHUNK_BYTES).slice(0, PASS_CHUNK_BYTES - 20)
    const text = `${head}\n\n${'```js\n'}const a = 1\n\nconst b = 2\n${'```'}\n`
    const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
    const parser = new MarkdownParser()
    const service = new DocumentDiagnosticService(
      new DocumentPassService(storage),
      // The real check, not a stand-in: the finding under test is the parser's.
      (_documentId, source) => parser.parse(source).diagnostics,
      { run: (_title, work) => work(quietly()) },
    )

    const sweep = await service.sweep(
      { documentId: 'huge', path: PATH, totalBytes: text.length },
      quietly(),
    )

    expect(sweep.findings.map((finding) => finding.diagnostic.code)).not.toContain(
      'unclosed-fence',
    )
  })

  it('still reports a code block that really is never closed', async () => {
    const text = `# Root\n\n${filler(2 * PASS_CHUNK_BYTES)}${'```js\n'}const a = 1\n`
    const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
    const parser = new MarkdownParser()
    const service = new DocumentDiagnosticService(
      new DocumentPassService(storage),
      (_documentId, source) => parser.parse(source).diagnostics,
      { run: (_title, work) => work(quietly()) },
    )

    const sweep = await service.sweep(
      { documentId: 'huge', path: PATH, totalBytes: text.length },
      quietly(),
    )

    expect(sweep.findings.map((finding) => finding.diagnostic.code)).toContain('unclosed-fence')
  })
})

/** Where each piece after the first began in the document. */
function startsOf(pieces: readonly string[]): number[] {
  const starts: number[] = []
  let at = 0
  for (const piece of pieces) {
    at += piece.length
    starts.push(at)
  }
  // The last entry is the end of the document, not the start of a piece.
  return starts.slice(0, -1)
}

describe('keeping prose whole across a piece boundary', () => {
  /*
   * The second report: the list filled with "A sentence starts with a capital
   * letter" beside `amet, consectetur adipiscing elit.</value>`. Structural
   * validity was not enough — a piece cut on whitespace inside text is valid
   * markup and prose the document never wrote (ADR 040).
   *
   * Asserted on the pieces rather than on the findings, because the property
   * being fixed is where the cut lands. A finding is one thing that goes wrong
   * when it lands badly; the language rules are another, and both follow from
   * this.
   */
  it('never begins a piece inside a paragraph', async () => {
    const sentence = 'Lorem ipsum dolor sit amet,\nconsectetur adipiscing elit.'
    const paragraph = `${sentence}\n\n`
    const text = `# Root\n\n${paragraph.repeat(Math.ceil((2 * PASS_CHUNK_BYTES) / paragraph.length))}`
    const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
    const pieces: string[] = []
    const service = new DocumentDiagnosticService(
      new DocumentPassService(storage),
      (_documentId, source) => {
        pieces.push(source)
        return []
      },
      { run: (_title, work) => work(quietly()) },
    )

    await service.sweep({ documentId: 'huge', path: PATH, totalBytes: text.length }, quietly())

    // More than one, or the document was small enough to prove nothing.
    expect(pieces.length).toBeGreaterThan(1)
    // Every piece begins just after a blank line, which is where a paragraph
    // begins. A piece starting `consectetur` starts halfway through one, and
    // reads as a sentence beginning in lower case.
    expect(pieces.join('')).toBe(text)
    expect(startsOf(pieces).map((at) => text.slice(at - 2, at))).toEqual(
      pieces.slice(1).map(() => '\n\n'),
    )
  })
})

describe('reaching a finding that the window does not cover', () => {
  it('reports where in the file each finding is', async () => {
    const text = `# Root\n\n${filler(2 * PASS_CHUNK_BYTES)}teh\n`

    const sweep = await checking(text, flagging('teh'))

    // A byte offset into the document, which is the only coordinate that
    // outlives the sweep and the only one that can move a window (ADR 040).
    expect(sweep.findings[0]!.byte).toBe(text.indexOf('teh'))
  })

  it('places the first finding of the file correctly', async () => {
    const sweep = await checking('# Root\n\nteh\n\n', flagging('teh'))

    expect(sweep.findings[0]!.byte).toBe('# Root\n\n'.length)
  })
})
