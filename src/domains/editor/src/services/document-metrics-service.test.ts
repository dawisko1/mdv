import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { LongWork, RangedStorage, WorkProgress } from '../contracts'
import { measureDocument } from '../model'
import { PASS_CHUNK_BYTES, DocumentPassService } from './document-pass-service'
import { DocumentMetricsService } from './document-metrics-service'

const PATH = '/w/huge.xml'

/** Runs long work without telling anyone, and records that it ran. */
function reporting(): LongWork & { readonly titles: string[] } {
  const titles: string[] = []
  return {
    titles,
    run: <T>(title: string, work: (progress: WorkProgress) => Promise<T>): Promise<T> => {
      titles.push(title)
      return work({ advance: () => undefined, stopped: false, pause: () => Promise.resolve() })
    },
  }
}

/** Measures a document held in memory, over the whole file. */
function measuring(text: string): {
  readonly service: DocumentMetricsService
  readonly work: ReturnType<typeof reporting>
} {
  const storage: RangedStorage = new MemoryStorageDriver({ [PATH]: text })
  const work = reporting()
  return { service: new DocumentMetricsService(new DocumentPassService(storage), work), work }
}

/** Filler long enough to push what follows past a chunk boundary. */
function filler(bytes: number): string {
  const line = '<line>nothing to see here</line>\n'
  return line.repeat(Math.ceil(bytes / line.length))
}

describe('measuring a document the editor is not holding all of', () => {
  /*
   * The report: the metrics counter is not wired to the strategy. A word count
   * taken from the window is a word count of the window — a true statement
   * about the text on screen, told in the place people go precisely because
   * they want to know about the document.
   */
  it('agrees with measuring the whole text at once', async () => {
    const text = `<root>\n${filler(3 * PASS_CHUNK_BYTES)}<tail marker="end" />\n</root>\n`
    const { service } = measuring(text)

    const swept = await service.sweep(PATH, text.length)

    // The definition of the answer: whatever the chunking does, this is what it
    // has to come out as.
    const whole = measureDocument(text)
    expect(swept.characters).toBe(whole.characters)
    expect(swept.lines).toBe(whole.lines)
    expect(swept.words).toBe(whole.words)
    expect(swept.tags).toBe(whole.tags)
    expect(swept.attributes).toBe(whole.attributes)
  })

  it('counts the distinct elements across the whole file', async () => {
    const text = `<root>\n${filler(2 * PASS_CHUNK_BYTES)}<only-here />\n</root>\n`
    const { service } = measuring(text)

    const swept = await service.sweep(PATH, text.length)

    // root, line, only-here — an element that appears once, far past every
    // window, still counts.
    expect(swept.elementNames).toBe(measureDocument(text).elementNames)
  })

  it('does not count the overlap between pieces twice', async () => {
    const text = filler(3 * PASS_CHUNK_BYTES)
    const { service } = measuring(text)

    const swept = await service.sweep(PATH, text.length)

    // Each piece repeats a little of the last so nothing is missed at a
    // boundary; counting the repeat again would inflate every total.
    expect(swept.characters).toBe(text.length)
  })

  it('reports itself as work, because on a large file it is', async () => {
    const text = filler(2 * PASS_CHUNK_BYTES)
    const { service, work } = measuring(text)

    await service.sweep(PATH, text.length)

    expect(work.titles).toEqual(['Measuring huge.xml'])
  })

  it('answers a second time without walking the file again', async () => {
    const text = filler(PASS_CHUNK_BYTES)
    const { service, work } = measuring(text)
    await service.sweep(PATH, text.length)

    await service.sweep(PATH, text.length)

    expect(work.titles).toHaveLength(1)
  })

  it('shares one pass between callers asking at once', async () => {
    const text = filler(PASS_CHUNK_BYTES)
    const { service, work } = measuring(text)

    const [left, right] = await Promise.all([
      service.sweep(PATH, text.length),
      service.sweep(PATH, text.length),
    ])

    expect(work.titles).toHaveLength(1)
    expect(left).toEqual(right)
  })

  it('announces when the measurements are ready', async () => {
    const text = filler(PASS_CHUNK_BYTES)
    const { service } = measuring(text)
    const announced: string[] = []
    service.measured.subscribe((path) => announced.push(path))

    await service.sweep(PATH, text.length)

    // The reader asked to see the text, not to wait for a word count, so the
    // answer has to be able to arrive late.
    expect(announced).toEqual([PATH])
  })

  it('forgets what it measured when the document changes', async () => {
    const text = filler(PASS_CHUNK_BYTES)
    const { service, work } = measuring(text)
    await service.sweep(PATH, text.length)

    service.forget(PATH)
    await service.sweep(PATH, text.length)

    expect(work.titles).toHaveLength(2)
  })
})
