import { fixedRoot, type FileEntry, type FileSystemPort } from '@xmled/common'
import { isWindowed, LARGE_DOCUMENT_BYTES } from '../model'
import type { RangedStorage } from '../contracts'
import type { LongWork } from '../contracts'
import { DocumentPassService } from '../services/document-pass-service'
import { LineIndexService } from '../services/line-index-service'
import { DocumentMetricsService } from '../services/document-metrics-service'
import { LargeDocumentService } from '../services/large-document-service'
import { FileDocumentRepository } from './file-document-repository'

/** One document, held as bytes, reachable through both boundaries. */
function holding(
  text: string,
  ranges = true,
): {
  readonly files: FileSystemPort
  readonly ranged: RangedStorage
  stored(): string
  reads(): number
} {
  let held = text
  let wholeReads = 0
  const files: FileSystemPort = {
    read: async (path) => {
      void path
      wholeReads += 1
      return held
    },
    write: async (_path, contents) => {
      held = contents
    },
    list: async (): Promise<readonly FileEntry[]> => [],
    exists: async () => true,
  }
  const ranged: RangedStorage = {
    capabilities: { ranges },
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
  return { files, ranged, stored: () => held, reads: () => wholeReads }
}

function repository(held: ReturnType<typeof holding>): FileDocumentRepository {
  return new FileDocumentRepository(
    held.files,
    fixedRoot('/w'),
    new LargeDocumentService(held.ranged),
    new LineIndexService(held.ranged, new DocumentPassService(held.ranged), unreported),
    new DocumentMetricsService(new DocumentPassService(held.ranged), unreported),
  )
}

/** Runs long work without telling anyone, which is what a test wants. */
const unreported: LongWork = {
  run: (_title, work) => work({ advance: () => undefined, stopped: false, pause: async () => {} }),
}

/** A document of roughly the given size, in numbered lines. */
function document(bytes: number): string {
  const line = '<line n="0">text</line>\n'
  return `${line.repeat(Math.ceil(bytes / line.length))}`
}

const SMALL = '<guide>\n  <para>hello</para>\n</guide>\n'
const HUGE = document(LARGE_DOCUMENT_BYTES + 500_000)

describe('opening a document that fits', () => {
  it('holds the whole of it', async () => {
    const held = holding(SMALL)

    const opened = await repository(held).findByPath('/w/guide.xml')

    expect(opened?.content).toBe(SMALL)
    expect(isWindowed(opened!)).toBe(false)
  })

  it('saves it by writing the whole of it', async () => {
    const held = holding(SMALL)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/guide.xml')

    await repo.save({ ...opened!, content: '<guide />\n' })

    expect(held.stored()).toBe('<guide />\n')
  })
})

describe('opening a document too large to hold', () => {
  it('holds a window of it rather than all of it', async () => {
    const held = holding(HUGE)

    const opened = await repository(held).findByPath('/w/huge.xml')

    // The whole point: the buffer is bounded by the window, not by the file.
    expect(isWindowed(opened!)).toBe(true)
    expect(opened!.content.length).toBeLessThan(HUGE.length)
  })

  it('never reads the whole file', async () => {
    const held = holding(HUGE)

    await repository(held).findByPath('/w/huge.xml')

    // Reading it once to decide not to read it would defeat the exercise.
    expect(held.reads()).toBe(0)
  })

  it('says where in the document the held text came from', async () => {
    const held = holding(HUGE)

    const opened = await repository(held).findByPath('/w/huge.xml')

    expect(opened!.window!.start).toBe(0)
    expect(opened!.window!.totalBytes).toBe(Buffer.byteLength(HUGE, 'utf8'))
  })

  it('reads it whole anyway when the storage has no ranges', async () => {
    const held = holding(HUGE, false)

    const opened = await repository(held).findByPath('/w/huge.xml')

    // Being slow beats refusing to open the file.
    expect(isWindowed(opened!)).toBe(false)
    expect(opened!.content).toBe(HUGE)
  })
})

describe('moving the window of a large document', () => {
  it('keeps the same document while the position is inside it', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    expect((await repo.openAt(opened!, 1000)).document).toBe(opened)
  })

  it('reads another window once the position leaves it', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    const moved = await repo.openAt(opened!, opened!.content.length - 1)

    expect(moved.document.window!.start).toBeGreaterThan(opened!.window!.start)
    expect(moved.document.content).not.toBe(opened!.content)
  })

  it('puts the reader back where they were looking', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    const moved = await repo.openAt(opened!, opened!.content.length - 1)

    // The text has been replaced, so the offset that was asked about points
    // somewhere else entirely; without the translation the reader would be
    // dropped at the start of whatever was just loaded.
    expect(moved.at).toBeGreaterThan(0)
    expect(moved.at).toBeLessThan(moved.document.content.length)
  })

  it('leaves a document held whole alone', async () => {
    const held = holding(SMALL)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/guide.xml')

    expect((await repo.openAt(opened!, 999_999)).document).toBe(opened)
  })
})

describe('saving a large document', () => {
  it('writes only the bytes that changed', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    await repo.save({ ...opened!, content: opened!.content.replace('n="0"', 'n="X"') })

    // Writing `content` would put the window over the whole file; everything
    // outside it has to still be there afterwards.
    expect(held.stored()).toContain('n="X"')
    expect(Buffer.byteLength(held.stored(), 'utf8')).toBe(Buffer.byteLength(HUGE, 'utf8'))
  })

  it('keeps everything outside the window', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    await repo.save({ ...opened!, content: opened!.content.replace('n="0"', 'n="X"') })

    expect(held.stored().slice(-100)).toBe(HUGE.slice(-100))
  })

  it('does nothing when the window was not edited', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    const saved = await repo.save(opened!)

    expect(held.stored()).toBe(HUGE)
    expect(saved.dirty).toBe(false)
  })

  it('re-reads the window, because the text after the edit has moved', async () => {
    const held = holding(HUGE)
    const repo = repository(held)
    const opened = await repo.findByPath('/w/huge.xml')

    const saved = await repo.save({ ...opened!, content: `${opened!.content}<added />\n` })

    expect(saved.window!.totalBytes).toBeGreaterThan(opened!.window!.totalBytes)
    expect(saved.dirty).toBe(false)
  })
})
