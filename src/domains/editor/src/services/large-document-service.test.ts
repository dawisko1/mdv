import type { RangedStorage } from '../contracts'
import { chooseStrategy, covers, LARGE_DOCUMENT_BYTES, WINDOW_BYTES, windowAround } from '../model'
import { LargeDocumentService } from './large-document-service'

/** A storage holding one document in memory, answering in bytes. */
function storage(text: string, ranges = true): RangedStorage & { stored: () => string } {
  let held = text
  return {
    capabilities: { ranges },
    stored: () => held,
    measure: async () => Buffer.byteLength(held, 'utf8'),
    readRange: async (_path, start, end) =>
      Buffer.from(held, 'utf8').subarray(Math.max(0, start), Math.max(0, end)).toString('utf8'),
    replaceRange: async (_path, start, end, text) => {
      const bytes = Buffer.from(held, 'utf8')
      held = Buffer.concat([
        bytes.subarray(0, start),
        Buffer.from(text, 'utf8'),
        bytes.subarray(end),
      ]).toString('utf8')
    },
  }
}

/** A document of a given size, made of numbered lines. */
function lines(count: number): string {
  return `${Array.from({ length: count }, (_, at) => `<line n="${at}">text</line>`).join('\n')}\n`
}

describe('deciding how to open a document', () => {
  it('reads a small document whole', () => {
    expect(chooseStrategy(1024, true)).toBe('whole')
  })

  it('windows a document past the threshold', () => {
    expect(chooseStrategy(LARGE_DOCUMENT_BYTES + 1, true)).toBe('windowed')
  })

  it('reads whole when the storage cannot serve a range', () => {
    // Refusing to open it would be worse than being slow: an API that serves
    // whole documents genuinely has no range to ask for.
    expect(chooseStrategy(LARGE_DOCUMENT_BYTES * 100, false)).toBe('whole')
  })

  it('asks the storage how big the document is', async () => {
    const service = new LargeDocumentService(storage(lines(10)))

    expect(await service.strategyFor('/w/a.xml')).toMatchObject({ strategy: 'whole' })
  })

  it('does not measure a storage that has no ranges', async () => {
    const held = storage(lines(10), false)
    const measure = jest.spyOn(held, 'measure')

    expect(await new LargeDocumentService(held).strategyFor('/w/a.xml')).toMatchObject({
      strategy: 'whole',
    })
    expect(measure).not.toHaveBeenCalled()
  })
})

describe('choosing which part to read', () => {
  it('reads everything when the document fits in one window', () => {
    expect(windowAround(0, 1000)).toEqual({ start: 0, end: 1000 })
  })

  it('centres the window on the position', () => {
    const at = 10_000_000
    const window = windowAround(at, 40_000_000)

    expect(window.end - window.start).toBe(WINDOW_BYTES)
    expect(at - window.start).toBeCloseTo(WINDOW_BYTES / 2, -2)
  })

  it('does not run off either end', () => {
    const total = 40_000_000

    expect(windowAround(0, total).start).toBe(0)
    expect(windowAround(total, total).end).toBe(total)
  })
})

describe('reading a window', () => {
  it('gives back whole lines, never half of one', async () => {
    const document = lines(4000)
    const service = new LargeDocumentService(storage(document))

    const window = await service.windowAt('/w/a.xml', Math.floor(document.length / 2))

    // A byte offset lands wherever it lands, and a window starting mid-tag
    // would hand the parser something that was never in the file.
    expect(window.text.startsWith('<line')).toBe(true)
    expect(window.text.endsWith('\n')).toBe(true)
  })

  it('starts at the beginning when the position is near the start', async () => {
    const service = new LargeDocumentService(storage(lines(4000)))

    const window = await service.windowAt('/w/a.xml', 0)

    expect(window.start).toBe(0)
    expect(window.text.startsWith('<line n="0">')).toBe(true)
  })

  it('reaches the very end when the position is near it', async () => {
    const document = lines(4000)
    const service = new LargeDocumentService(storage(document))

    const window = await service.windowAt('/w/a.xml', Buffer.byteLength(document, 'utf8'))

    expect(window.end).toBe(Buffer.byteLength(document, 'utf8'))
    expect(window.text.trimEnd().endsWith('</line>')).toBe(true)
  })

  it('reports where in the document the window came from', async () => {
    const document = lines(4000)
    const service = new LargeDocumentService(storage(document))

    const window = await service.windowAt('/w/a.xml', 200_000)

    expect(document.slice(window.start, window.end)).toBe(window.text)
  })
})

describe('moving the window', () => {
  it('keeps the window while the reader stays inside it', async () => {
    const service = new LargeDocumentService(storage(lines(40_000)))
    const window = await service.windowAt('/w/a.xml', 500_000)

    const again = await service.windowFor('/w/a.xml', window, window.start + WINDOW_BYTES / 2)

    expect(again).toBe(window)
  })

  it('reads a new window once the reader leaves the margin', async () => {
    const service = new LargeDocumentService(storage(lines(40_000)))
    const window = await service.windowAt('/w/a.xml', 500_000)

    const moved = await service.windowFor('/w/a.xml', window, window.end + 1)

    expect(moved).not.toBe(window)
    expect(moved.start).toBeGreaterThan(window.start)
  })

  it('treats the ends of the document as reachable', () => {
    const whole = { start: 0, end: 1000, text: '', totalBytes: 1000 }

    expect(covers(whole, 0)).toBe(true)
    expect(covers(whole, 1000)).toBe(true)
  })
})

describe('saving an edit as a delta', () => {
  it('reports nothing when the window is unchanged', async () => {
    const service = new LargeDocumentService(storage(lines(10)))
    const window = await service.windowAt('/w/a.xml', 0)

    expect(service.deltaOf(window, window.text)).toBeNull()
  })

  it('states only the part that differs', async () => {
    const service = new LargeDocumentService(storage(lines(10)))
    const window = await service.windowAt('/w/a.xml', 0)

    const delta = service.deltaOf(window, window.text.replace('text', 'TEXT'))

    // A window is half a megabyte and a keystroke is one character; sending the
    // window would make every save proportional to the window.
    expect(delta?.text).toBe('TEXT')
    expect((delta?.end ?? 0) - (delta?.start ?? 0)).toBe('text'.length)
  })

  it('writes the delta into the document, leaving the rest alone', async () => {
    const held = storage(lines(10))
    const service = new LargeDocumentService(held)
    const window = await service.windowAt('/w/a.xml', 0)
    const before = held.stored()

    const delta = service.deltaOf(window, window.text.replace('<line n="3">', '<line n="X">'))
    await service.apply('/w/a.xml', delta!)

    expect(held.stored()).toBe(before.replace('<line n="3">', '<line n="X">'))
  })

  it('handles an insertion that lengthens the document', async () => {
    const held = storage(lines(10))
    const service = new LargeDocumentService(held)
    const window = await service.windowAt('/w/a.xml', 0)

    const delta = service.deltaOf(window, `${window.text}<extra />\n`)
    await service.apply('/w/a.xml', delta!)

    expect(held.stored().endsWith('<extra />\n')).toBe(true)
  })

  it('handles a deletion that shortens it', async () => {
    const held = storage(lines(10))
    const service = new LargeDocumentService(held)
    const window = await service.windowAt('/w/a.xml', 0)

    const delta = service.deltaOf(window, window.text.replace('<line n="5">text</line>\n', ''))
    await service.apply('/w/a.xml', delta!)

    expect(held.stored()).not.toContain('n="5"')
    expect(held.stored()).toContain('n="6"')
  })
})
