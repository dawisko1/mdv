import {
  Logger,
  MemoryLogDriver,
  MemoryProfileSink,
  Profiler,
  FixedTimeSource,
  traceDocument,
  type ProfileSpan,
} from '@xmled/observability'

function loggerWith(
  enabled: boolean,
  sink = new MemoryProfileSink(),
): { logger: Logger; sink: MemoryProfileSink; profiler: Profiler } {
  const profiler = new Profiler(sink, { enabled, bufferSize: 1000 })
  const logger = new Logger(
    new MemoryLogDriver(),
    new FixedTimeSource(),
    { create: () => 'span' },
    { severity: 'debug', scope: 'test' },
    undefined,
    profiler,
  )
  return { logger, sink, profiler }
}

describe('profiling what measure timed', () => {
  it('collects nothing while it is switched off', async () => {
    const { logger, sink, profiler } = loggerWith(false)

    logger.measure('work', () => 1)
    await profiler.flush()

    expect(sink.collected).toHaveLength(0)
  })

  it('collects a span for measured work once switched on', async () => {
    const { logger, sink, profiler } = loggerWith(true)

    logger.measure('parse', () => 1, { documentId: 'guide' })
    await profiler.flush()

    expect(sink.collected).toHaveLength(1)
    expect(sink.collected[0]).toMatchObject({
      operation: 'parse',
      scope: 'test',
      outcome: 'completed',
    })
  })

  it('collects a span for work that threw, marked as failed', async () => {
    const { logger, sink, profiler } = loggerWith(true)

    expect(() =>
      logger.measure('parse', () => {
        throw new Error('bad')
      }),
    ).toThrow('bad')
    await profiler.flush()

    expect(sink.collected[0]).toMatchObject({ outcome: 'failed' })
  })

  it('collects asynchronous work too', async () => {
    const { logger, sink, profiler } = loggerWith(true)

    await logger.measureAsync('load', () => Promise.resolve(1))
    await profiler.flush()

    expect(sink.collected[0]?.operation).toBe('load')
  })

  it('carries the scope of the child that measured', async () => {
    const { logger, sink, profiler } = loggerWith(true)

    logger.child('storage').measure('write', () => 1)
    await profiler.flush()

    expect(sink.collected[0]?.scope).toBe('test/storage')
  })

  it('keeps the trace, so a profile joins up with the logs', async () => {
    const { logger, sink, profiler } = loggerWith(true)

    logger.withTrace('request-1').measure('handle', () => 1)
    await profiler.flush()

    expect(sink.collected[0]?.traceId).toBe('request-1')
  })

  it('writes to the sink on its own once the buffer fills', async () => {
    const sink = new MemoryProfileSink()
    const profiler = new Profiler(sink, { enabled: true, bufferSize: 2 })
    const logger = new Logger(
      new MemoryLogDriver(),
      new FixedTimeSource(),
      { create: () => 'span' },
      { severity: 'debug', scope: 'test' },
      undefined,
      profiler,
    )

    logger.measure('a', () => 1)
    logger.measure('b', () => 1)

    expect(sink.collected).toHaveLength(2)
  })

  it('flushes through the logger, which is what a host calls on the way out', async () => {
    const { logger, sink } = loggerWith(true)

    logger.measure('work', () => 1)
    await logger.flushProfile()

    expect(sink.collected).toHaveLength(1)
  })
})

describe('the trace document', () => {
  const span: ProfileSpan = {
    operation: 'parse',
    scope: 'editor',
    startedAt: 1_700_000_000_000,
    durationMs: 1.5,
    outcome: 'completed',
    traceId: 'trace-1',
    spanId: 'span-1',
    context: { documentId: 'guide' },
  }

  it('renders microseconds, which is what a tracing tool reads', () => {
    const parsed = JSON.parse(traceDocument([span])) as { ts: number; dur: number }[]

    expect(parsed[0]?.dur).toBe(1500)
    expect(parsed[0]?.ts).toBe(1_700_000_000_000_000)
  })

  it('puts the scope on its own track and the trace on its own lane', () => {
    const parsed = JSON.parse(traceDocument([span])) as { pid: string; tid: string; ph: string }[]

    expect(parsed[0]).toMatchObject({ pid: 'editor', tid: 'trace-1', ph: 'X' })
  })

  it('keeps the context as arguments a reader can inspect', () => {
    const parsed = JSON.parse(traceDocument([span])) as { args: Record<string, unknown> }[]

    expect(parsed[0]?.args).toMatchObject({ documentId: 'guide', outcome: 'completed' })
  })

  it('renders an empty profile as a valid document', () => {
    expect(() => JSON.parse(traceDocument([]))).not.toThrow()
  })
})
