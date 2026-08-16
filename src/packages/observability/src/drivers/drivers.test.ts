import { ConsoleLogDriver, type ConsoleLike } from './console-log-driver'
import { JsonLogDriver } from './json-log-driver'
import { MemoryLogDriver } from './memory-log-driver'
import type { LogRecord, Severity } from '../model'

/** Builds a record with the given overrides. */
function record(overrides: Partial<LogRecord> = {}): LogRecord {
  return {
    severity: 'info',
    message: 'workspace opened',
    scope: 'api/http',
    context: { documents: 3 },
    timestamp: 1_700_000_000_000,
    trace: { traceId: 'trace-1' },
    ...overrides,
  }
}

describe('JsonLogDriver', () => {
  it('writes one object per line', () => {
    const lines: string[] = []
    new JsonLogDriver((line) => lines.push(line)).write(record())

    expect(lines[0]?.endsWith('\n')).toBe(true)
    expect(JSON.parse(lines[0] as string)).toMatchObject({
      time: '2023-11-14T22:13:20.000Z',
      severity: 'info',
      scope: 'api/http',
      message: 'workspace opened',
      traceId: 'trace-1',
      documents: 3,
    })
  })

  /*
   * Found by running the server: a context field named `severity` overwrote
   * the envelope, so an `info` record was emitted as `debug`. The field a
   * query filters on must never be forgeable by a caller's payload.
   */
  it('never lets context overwrite the envelope', () => {
    const lines: string[] = []
    new JsonLogDriver((line) => lines.push(line)).write(
      record({
        severity: 'info',
        context: { severity: 'debug', scope: 'not-the-scope', message: 'not-the-message' },
      }),
    )

    expect(JSON.parse(lines[0] as string)).toMatchObject({
      severity: 'info',
      scope: 'api/http',
      message: 'workspace opened',
    })
  })

  it('includes a duration and an error when the record carries them', () => {
    const lines: string[] = []
    new JsonLogDriver((line) => lines.push(line)).write(
      record({
        severity: 'error',
        durationMs: 12.5,
        operation: 'save',
        error: { name: 'Error', message: 'disk full' },
      }),
    )

    expect(JSON.parse(lines[0] as string)).toMatchObject({
      durationMs: 12.5,
      operation: 'save',
      error: { message: 'disk full' },
    })
  })
})

describe('ConsoleLogDriver', () => {
  it('routes each severity to the matching console method', () => {
    const calls: string[] = []
    const spy = (name: string) => (): void => void calls.push(name)
    const output: ConsoleLike = {
      error: spy('error'),
      warn: spy('warn'),
      info: spy('info'),
      debug: spy('debug'),
    }
    const driver = new ConsoleLogDriver(output)

    for (const severity of ['error', 'warning', 'info', 'debug'] as Severity[]) {
      driver.write(record({ severity }))
    }

    expect(calls).toEqual(['error', 'warn', 'info', 'debug'])
  })

  it('puts the scope and the duration in the headline', () => {
    const seen: unknown[] = []
    const output = {
      error: () => undefined,
      warn: () => undefined,
      info: (...args: unknown[]) => seen.push(args),
      debug: () => undefined,
    }

    new ConsoleLogDriver(output).write(record({ durationMs: 8 }))

    // The payload follows the headline on the same line, so a console that
    // does not expand objects still shows it.
    expect(String((seen[0] as unknown[])[0])).toContain('[api/http] workspace opened (8ms)')
  })
})

describe('MemoryLogDriver', () => {
  it('keeps records for a test to assert on', () => {
    const driver = new MemoryLogDriver()

    driver.write(record({ severity: 'warning', message: 'refused' }))
    driver.write(record({ severity: 'info', trace: { traceId: 'other' } }))

    expect(driver.messagesAt('warning')).toEqual(['refused'])
    expect(driver.trace('trace-1')).toHaveLength(1)

    driver.clear()
    expect(driver.records).toEqual([])
  })
})
