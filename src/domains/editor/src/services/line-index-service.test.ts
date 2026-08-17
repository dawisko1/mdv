import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { LongWork, RangedStorage, WorkProgress } from '../contracts'
import { CHECKPOINT_BYTES } from '../model'
import { DocumentPassService } from './document-pass-service'
import { LineIndexService } from './line-index-service'

/** A document of numbered lines, each exactly as long as the last. */
function document(lines: number): string {
  return Array.from({ length: lines }, (_, at) => `<line n="${at}">text</line>`).join('\n')
}

/** Records every title long work was reported under, and how far it got. */
function reporting(): LongWork & { readonly titles: string[]; readonly reached: number[] } {
  const titles: string[] = []
  const reached: number[] = []
  return {
    titles,
    reached,
    run: <T>(title: string, work: (progress: WorkProgress) => Promise<T>): Promise<T> => {
      titles.push(title)
      return work({
        advance: (fraction) => reached.push(fraction),
        stopped: false,
        pause: () => Promise.resolve(),
      })
    },
  }
}

interface Counting {
  readonly lines: LineIndexService
  readonly work: ReturnType<typeof reporting>
  readonly text: string
  readonly bytes: number
  /**
   * Asks for a line number and waits for the answer however it arrives.
   *
   * The first ask for ground not yet covered answers `null` on purpose — a
   * reader who asked to see the text should not wait for a pass over two
   * gigabytes — so the answer comes back through the announcement instead.
   */
  settled(byte: number): Promise<number | null>
}

const PATH = '/w/huge.xml'

/** Puts a document in memory and builds the service over it. */
function counting(text: string): Counting {
  const storage: RangedStorage = new MemoryStorageDriver({ '/w/huge.xml': text })
  const work = reporting()
  const lines = new LineIndexService(storage, new DocumentPassService(storage), work)
  return {
    lines,
    work,
    text,
    bytes: text.length,
    settled: async (byte: number) => {
      const first = await lines.lineAt(PATH, byte, text.length)
      if (first !== null) {
        return first
      }
      await new Promise<void>((resolve) => {
        const stop = lines.counted.subscribe(() => {
          stop()
          resolve()
        })
      })
      return lines.lineAt(PATH, byte, text.length)
    },
  }
}

describe('finding which line of a document a position is on', () => {
  it('calls the start of the document line one', async () => {
    const held = counting(document(10))

    expect(await held.settled(0)).toBe(1)
  })

  it('counts the lines before a position', async () => {
    const held = counting(document(10))
    // The start of the fourth line, which is three line breaks in.
    const at = held.text.indexOf('<line n="3">')

    expect(await held.settled(at)).toBe(4)
  })

  it('agrees with counting the text by hand', async () => {
    const held = counting(document(500))
    const at = held.text.indexOf('<line n="371">')

    // The definition of the answer, computed the slow obvious way: whatever the
    // marks and the chunking do, this is what they have to come out as.
    const byHand = held.text.slice(0, at).split('\n').length
    expect(await held.settled(at)).toBe(byHand)
  })

  it('is exact across a chunk boundary', async () => {
    // Longer than one read, so the answer depends on the chunks chaining
    // correctly rather than on one chunk happening to hold everything.
    const held = counting(document(Math.ceil((CHECKPOINT_BYTES * 2) / 25)))
    const at = Math.floor(held.bytes * 0.7)

    const byHand = held.text.slice(0, at).split('\n').length
    expect(await held.settled(at)).toBe(byHand)
  })

  it('is exact at the very end of the document', async () => {
    const held = counting(document(2000))

    expect(await held.settled(held.bytes)).toBe(2000)
  })
})

describe('telling the user when counting takes a while', () => {
  it('says nothing for a document it can count in a moment', async () => {
    const held = counting(document(100))

    await held.settled(held.bytes)

    // A window moving by a page is not an event; a task that flashes up for
    // every scroll is noise the user learns to ignore.
    expect(held.work.titles).toEqual([])
  })

  it('reports counting that has to cross a large document', async () => {
    // Past the threshold at which a count is worth mentioning.
    const held = counting(document(Math.ceil((9 * 1024 * 1024) / 25)))

    await held.settled(held.bytes)

    expect(held.work.titles).toEqual(['Counting the lines of huge.xml'])
    expect(held.work.reached.at(-1)).toBe(1)
  })

  it('does not count the same ground twice', async () => {
    const held = counting(document(Math.ceil((9 * 1024 * 1024) / 25)))
    await held.settled(held.bytes)

    await held.settled(Math.floor(held.bytes / 2))

    // Coming back to somewhere already counted is a short read from the nearest
    // mark, not another pass over the file.
    expect(held.work.titles).toHaveLength(1)
  })

  it('shares one count between callers asking at once', async () => {
    const held = counting(document(Math.ceil((9 * 1024 * 1024) / 25)))

    const answers = await Promise.all([held.settled(held.bytes), held.settled(held.bytes)])

    // Two tabs on one file, or a window move arriving while the last is still
    // counting, must not each walk the same gigabytes.
    expect(held.work.titles).toHaveLength(1)
    expect(answers[0]).toBe(answers[1])
  })
})

describe('not making the reader wait for the count', () => {
  it('answers that it does not know yet, and counts behind them', async () => {
    const held = counting(document(Math.ceil((9 * 1024 * 1024) / 25)))

    const immediate = await held.lines.lineAt(PATH, held.bytes, held.bytes)

    // The reader asked to see the text. Nine megabytes of line breaks is not a
    // wait they agreed to, so the window arrives without a number and the
    // number follows (ADR 036).
    expect(immediate).toBeNull()
    expect(await held.settled(held.bytes)).toBe(Math.ceil((9 * 1024 * 1024) / 25))
  })
})

describe('when the count is asked to stop', () => {
  it('still does not know, rather than guessing', async () => {
    const text = document(400_000)
    const storage: RangedStorage = new MemoryStorageDriver({ '/w/huge.xml': text })
    const stopping: LongWork = {
      run: (_title, work) =>
        work({ advance: () => undefined, stopped: true, pause: () => Promise.resolve() }),
    }
    const lines = new LineIndexService(storage, new DocumentPassService(storage), stopping)
    const at = text.length - 10

    await lines.lineAt(PATH, at, text.length)
    await new Promise<void>((resolve) => {
      const stop = lines.counted.subscribe(() => {
        stop()
        resolve()
      })
    })

    // Not zero, and not a number counted from the window: the gutter has to be
    // able to tell "line four million" from "I have not looked yet".
    expect(await lines.lineAt(PATH, at, text.length)).toBeNull()
  })
})

describe('when the document changes underneath the index', () => {
  it('forgets what it counted', async () => {
    const held = counting(document(Math.ceil((9 * 1024 * 1024) / 25)))
    await held.settled(held.bytes)

    held.lines.forget('/w/huge.xml')
    await held.settled(held.bytes)

    // Every mark past an edit is a byte offset pointing somewhere else now, and
    // a line number that is confidently wrong is worse than none.
    expect(held.work.titles).toHaveLength(2)
  })
})
