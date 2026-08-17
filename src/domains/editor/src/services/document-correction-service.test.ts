import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { RangedStorage, WorkProgress } from '../contracts'
import { DocumentCorrectionService, SWEEP_CHUNK_BYTES } from './document-correction-service'
import type { FixOutcome } from './quick-fix-service'

const PATH = '/w/huge.xml'

/** A handle that reports nowhere and never stops. */
function quietly(): WorkProgress {
  return { advance: () => undefined, stopped: false, pause: () => Promise.resolve() }
}

/**
 * A correction that rewrites one word, and counts how often it did.
 *
 * Stands in for the quick fixes so the test is about the sweep — the reading,
 * the cutting and the writing — rather than about which typos are recognised.
 */
function replacing(from: string, to: string): (documentId: string, source: string) => FixOutcome {
  return (_documentId, source) => ({
    content: source.split(from).join(to),
    applied: Array.from({ length: source.split(from).length - 1 }, () => APPLIED),
    unfixable: 0,
  })
}

/** Stands in for one applied fix; the sweep only ever counts them. */
const APPLIED = {
  title: 'replace',
  range: { start: 0, end: 0 },
  replacement: '',
} as unknown as FixOutcome['applied'][number]

/** Puts a document in memory and sweeps it. */
async function swept(
  text: string,
  correct: (documentId: string, source: string) => FixOutcome,
  progress: WorkProgress = quietly(),
): Promise<{ stored: string; sweep: Awaited<ReturnType<DocumentCorrectionService['sweep']>> }> {
  const storage: RangedStorage & { read(path: string): Promise<string> } = new MemoryStorageDriver({
    [PATH]: text,
  })
  const service = new DocumentCorrectionService(storage, correct)
  const sweep = await service.sweep(
    { documentId: 'huge', path: PATH, totalBytes: text.length },
    progress,
  )
  return { stored: await storage.read(PATH), sweep }
}

/** Filler long enough to push what follows past a sweep boundary. */
function filler(bytes: number): string {
  const line = '<line>nothing to see here</line>\n'
  return line.repeat(Math.ceil(bytes / line.length))
}

describe('correcting a document the editor is not holding all of', () => {
  /*
   * The report: "fix all" only works for the loaded window. It corrected half a
   * megabyte of a much larger file and reported success — not wrong so much as
   * a promise the button does not keep.
   */
  it('corrects a document that fits in one piece', async () => {
    const { stored, sweep } = await swept('<root>\n<teh />\n</root>\n', replacing('teh', 'the'))

    expect(stored).toBe('<root>\n<the />\n</root>\n')
    expect(sweep).toEqual({ applied: 1, unfixable: 0, complete: true })
  })

  it('corrects the far end of a document, past every window', async () => {
    const text = `<root>\n${filler(3 * SWEEP_CHUNK_BYTES)}<teh id="last" />\n</root>\n`

    const { stored } = await swept(text, replacing('teh', 'the'))

    expect(stored).toContain('<the id="last" />')
    expect(stored).not.toContain('<teh')
  })

  it('corrects the near end too', async () => {
    const text = `<root>\n<teh id="first" />\n${filler(3 * SWEEP_CHUNK_BYTES)}</root>\n`

    const { stored } = await swept(text, replacing('teh', 'the'))

    expect(stored).toContain('<the id="first" />')
  })

  it('leaves the rest of the document byte for byte as it was', async () => {
    const text = `<root>\n${filler(2 * SWEEP_CHUNK_BYTES)}<teh />\n${filler(1000)}</root>\n`

    const { stored } = await swept(text, replacing('teh', 'the'))

    // The correction is one character shorter than what it replaced, so every
    // offset after it moved. Working backwards is what keeps that from turning
    // into a corrupted file.
    expect(stored).toBe(text.replace('teh', 'the'))
  })

  it('counts every correction across the whole document', async () => {
    const text = `<teh/>\n${filler(SWEEP_CHUNK_BYTES)}<teh/>\n${filler(SWEEP_CHUNK_BYTES)}<teh/>\n`

    const { sweep } = await swept(text, replacing('teh', 'the'))

    expect(sweep.applied).toBe(3)
  })

  it('reports what it could not fix', async () => {
    const { sweep } = await swept('<root />\n', () => ({
      content: '<root />\n',
      applied: [],
      unfixable: 2,
    }))

    // A reference pointing at a document that does not exist cannot be guessed
    // at, and the count is how the user learns something still needs them.
    expect(sweep.unfixable).toBe(2)
  })

  it('writes nothing when there is nothing to correct', async () => {
    const text = `<root>\n${filler(2 * SWEEP_CHUNK_BYTES)}</root>\n`

    const { stored } = await swept(text, replacing('absent', 'x'))

    expect(stored).toBe(text)
  })
})

describe('a sweep the user stops', () => {
  it('keeps what it has already written and says it did not finish', async () => {
    const text = `<root>\n<teh id="first" />\n${filler(3 * SWEEP_CHUNK_BYTES)}<teh id="last" />\n`
    let pieces = 0
    const stopping: WorkProgress = {
      advance: () => undefined,
      get stopped(): boolean {
        return pieces > 1
      },
      pause: () => {
        pieces += 1
        return Promise.resolve()
      },
    }

    const { stored, sweep } = await swept(text, replacing('teh', 'the'), stopping)

    expect(sweep.complete).toBe(false)
    // Each piece is a whole correction of a real stretch of the document, so
    // stopping leaves the file consistent rather than half-rewritten.
    expect(stored).toContain('<the id="last" />')
    expect(stored).toContain('<teh id="first" />')
  })
})
