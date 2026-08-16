import type { ProfileSpan } from '@xmled/observability'
import { MemoryStorageDriver, TraceFileSink } from '@xmled/storage-drivers'

const span = (operation: string, durationMs: number): ProfileSpan => ({
  operation,
  scope: 'storage',
  startedAt: 1_700_000_000_000,
  durationMs,
  outcome: 'completed',
  traceId: 'trace-1',
  spanId: `span-${operation}`,
})

describe('writing a profile through a storage driver', () => {
  it('writes a document a tracing tool can parse', async () => {
    const driver = new MemoryStorageDriver()
    const sink = new TraceFileSink(driver, { path: '/tmp/profile.trace.json' })

    await sink.write([span('move', 1)])

    const written = JSON.parse(await driver.read('/tmp/profile.trace.json')) as unknown[]
    expect(written).toHaveLength(1)
  })

  it('keeps everything written so far, so a second flush does not truncate', async () => {
    const driver = new MemoryStorageDriver()
    const sink = new TraceFileSink(driver, { path: '/tmp/profile.trace.json' })

    await sink.write([span('move', 1)])
    await sink.write([span('create', 2)])

    const written = JSON.parse(await driver.read('/tmp/profile.trace.json')) as {
      name: string
    }[]
    expect(written.map((event) => event.name)).toEqual(['move', 'create'])
  })

  it('needs nothing from Node, so a browser can profile too', async () => {
    const driver = new MemoryStorageDriver()
    const sink = new TraceFileSink(driver, { path: '/profile.json' })

    await expect(sink.write([span('scan', 3)])).resolves.toBeUndefined()
    expect(sink.name).toBe('trace-file')
  })
})
