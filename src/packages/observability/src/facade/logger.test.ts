import { ServiceContainer, installProviders } from '@xmled/ioc'
import { MemoryLogDriver } from '../drivers/memory-log-driver'
import { FixedTimeSource, SequentialTraceFactory } from '../platform/time-source'
import { ObservabilityServiceProvider } from '../provider'
import { ObservabilityTokens } from '../tokens'
import { parseSeverity, passes, type Severity } from '../model'
import { Logger } from './logger'

interface Harness {
  readonly logger: Logger
  readonly driver: MemoryLogDriver
  readonly time: FixedTimeSource
}

async function boot(severity: Severity = 'debug'): Promise<Harness> {
  const driver = new MemoryLogDriver()
  const time = new FixedTimeSource()
  const container = new ServiceContainer()
  await installProviders(container, [
    new ObservabilityServiceProvider({
      severity,
      scope: 'test',
      driver,
      time,
      traces: new SequentialTraceFactory(),
      context: { release: '0.1.0' },
    }),
  ])
  return { logger: container.resolve(ObservabilityTokens.Logger), driver, time }
}

describe('severity', () => {
  it('orders from most to least important', () => {
    expect(passes('warning', 'error')).toBe(true)
    expect(passes('warning', 'warning')).toBe(true)
    expect(passes('warning', 'info')).toBe(false)
    expect(passes('debug', 'debug')).toBe(true)
  })

  it('reads what configuration is likely to contain', () => {
    expect(parseSeverity('WARN')).toBe('warning')
    expect(parseSeverity(' Debug ')).toBe('debug')
    expect(parseSeverity('nonsense')).toBe('info')
    expect(parseSeverity('nonsense', 'error')).toBe('error')
  })
})

describe('the logger', () => {
  it('is resolved from the container', async () => {
    const { logger } = await boot()

    expect(logger).toBeInstanceOf(Logger)
    expect(logger.scope).toBe('test')
  })

  it('writes structured records rather than sentences', async () => {
    const { logger, driver } = await boot()

    logger.info('workspace opened', { root: '/w', documents: 3 })

    expect(driver.records[0]).toMatchObject({
      severity: 'info',
      scope: 'test',
      message: 'workspace opened',
      context: { root: '/w', documents: 3, release: '0.1.0' },
      timestamp: 1_700_000_000_000,
    })
  })

  it('drops what the threshold excludes', async () => {
    const { logger, driver } = await boot('warning')

    logger.error('kept')
    logger.warn('kept')
    logger.info('dropped')
    logger.debug('dropped')

    expect(driver.records.map((record) => record.message)).toEqual(['kept', 'kept'])
  })

  it('names the component in the scope', async () => {
    const { logger, driver } = await boot()

    logger.child('editor').child('formatter').info('formatted')

    expect(driver.records[0]?.scope).toBe('test/editor/formatter')
  })

  it('ties the records of one operation to a trace', async () => {
    const { logger, driver } = await boot()
    const request = logger.withTrace('trace-abc', { requestId: 'r1' })

    request.info('received')
    request.child('database').info('queried')

    expect(driver.trace('trace-abc')).toHaveLength(2)
    expect(driver.records[1]?.context).toMatchObject({ requestId: 'r1' })
  })
})

describe('unsafe', () => {
  it('returns the value when nothing throws', async () => {
    const { logger, driver } = await boot()

    expect(logger.unsafe('parse', () => 42)).toBe(42)
    expect(driver.records).toEqual([])
  })

  it('contains a failure and returns the fallback', async () => {
    const { logger, driver } = await boot()

    const result = logger.unsafe(
      'parse',
      () => {
        throw new Error('bad input')
      },
      { fallback: 'default' },
    )

    expect(result).toBe('default')
    expect(driver.records[0]).toMatchObject({
      severity: 'error',
      message: 'parse failed',
      operation: 'parse',
      error: { name: 'Error', message: 'bad input' },
    })
  })

  it('lets the fallback be computed from the error', async () => {
    const { logger } = await boot()

    const result = logger.unsafe(
      'parse',
      (): string => {
        throw new Error('bad input')
      },
      { fallback: (error) => `recovered: ${error.message}` },
    )

    expect(result).toBe('recovered: bad input')
  })

  it('runs the finally branch either way', async () => {
    const { logger } = await boot()
    const ran: string[] = []

    logger.unsafe('ok', () => undefined, { onFinally: () => ran.push('after success') })
    logger.unsafe(
      'bad',
      () => {
        throw new Error('nope')
      },
      { onFinally: () => ran.push('after failure') },
    )

    expect(ran).toEqual(['after success', 'after failure'])
  })

  it('can log and still rethrow', async () => {
    const { logger, driver } = await boot()

    expect(() =>
      logger.unsafe(
        'parse',
        () => {
          throw new Error('fatal')
        },
        { rethrow: true },
      ),
    ).toThrow('fatal')
    expect(driver.records).toHaveLength(1)
  })

  it('guards asynchronous work too', async () => {
    const { logger, driver } = await boot()

    const result = await logger.unsafeAsync(
      'fetch',
      async () => Promise.reject(new Error('offline')),
      {
        fallback: 'cached',
      },
    )

    expect(result).toBe('cached')
    expect(driver.records[0]?.message).toBe('fetch failed')
  })
})

describe('measure', () => {
  it('records how long the work took', async () => {
    const { logger, driver, time } = await boot()

    const result = logger.measure(
      'format',
      () => {
        time.advance(12)
        return 'done'
      },
      { documentId: 'guide' },
    )

    expect(result).toBe('done')
    expect(driver.records[0]).toMatchObject({
      severity: 'debug',
      message: 'format completed',
      operation: 'format',
      durationMs: 12,
      context: { documentId: 'guide', outcome: 'completed' },
    })
  })

  it('gives each measurement its own span inside the trace', async () => {
    const { logger, driver } = await boot()
    const request = logger.withTrace('trace-1')

    request.measure('first', () => undefined)
    request.measure('second', () => undefined)

    const spans = driver.records.map((record) => record.trace.spanId)
    expect(new Set(spans).size).toBe(2)
    expect(driver.records.every((record) => record.trace.traceId === 'trace-1')).toBe(true)
  })

  it('records a failed measurement and rethrows', async () => {
    const { logger, driver, time } = await boot()

    await expect(
      logger.measureAsync('save', async () => {
        time.advance(5)
        throw new Error('disk full')
      }),
    ).rejects.toThrow('disk full')

    expect(driver.records[0]).toMatchObject({
      severity: 'error',
      message: 'save failed',
      durationMs: 5,
      error: { message: 'disk full' },
    })
  })
})
