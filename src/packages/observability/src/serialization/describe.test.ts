import { ConsoleLogDriver, describe as reduce, render } from '@xmled/observability'
import type { LogRecord } from '@xmled/observability'

describe('describing a value for a log', () => {
  it('keeps plain data as it is', () => {
    expect(reduce({ path: '/w/a.xml', count: 2, ok: true })).toEqual({
      path: '/w/a.xml',
      count: 2,
      ok: true,
    })
  })

  it('keeps the name of a class instance, which is usually the question', () => {
    class StorageRefusal {
      public constructor(public readonly reason: string) {}
    }

    expect(reduce(new StorageRefusal('already-exists'))).toEqual({
      type: 'StorageRefusal',
      reason: 'already-exists',
    })
  })

  it('survives a value that refers to itself', () => {
    const cyclic: Record<string, unknown> = { name: 'root' }
    cyclic.self = cyclic

    expect(reduce(cyclic)).toEqual({ name: 'root', self: '[Circular]' })
  })

  it('describes an error with its message and stack', () => {
    const described = reduce(new Error('boom')) as { name: string; message: string }

    expect(described).toMatchObject({ name: 'Error', message: 'boom' })
  })

  it('serialises the values JSON refuses outright', () => {
    expect(reduce({ big: 10n, when: new Date('2026-01-01T00:00:00Z') })).toEqual({
      big: '10n',
      when: '2026-01-01T00:00:00.000Z',
    })
  })

  it('describes maps and sets as data rather than as empty objects', () => {
    expect(reduce({ seen: new Map([['a', 1]]), tags: new Set(['x']) })).toEqual({
      seen: { a: 1 },
      tags: ['x'],
    })
  })

  it('names a function instead of dropping it', () => {
    expect(reduce({ run: function open() {} })).toEqual({ run: '[Function open]' })
  })

  it('stops at the configured depth rather than recursing forever', () => {
    expect(reduce({ a: { b: { c: { d: { e: 1 } } } } }, { depth: 2 })).toEqual({
      a: { b: '[Truncated]' },
    })
  })

  it('trims a long string and says how long it was', () => {
    const described = reduce('x'.repeat(50), { characters: 10 })

    expect(described).toBe(`${'x'.repeat(10)}… (50 chars)`)
  })

  it('trims a long list and says how much it dropped', () => {
    expect(reduce([1, 2, 3, 4], { entries: 2 })).toEqual([1, 2, '… 2 more'])
  })
})

describe('rendering a value onto one line', () => {
  it('renders fields as key=value', () => {
    expect(render({ reason: 'already-exists', path: '/w/a.xml' })).toBe(
      'reason=already-exists path=/w/a.xml',
    )
  })

  it('quotes a value that would otherwise run into the next field', () => {
    expect(render({ message: 'that name is taken' })).toBe('message="that name is taken"')
  })

  it('renders nested data rather than losing it', () => {
    expect(render({ intent: { kind: 'file', name: 'a.xml' } })).toContain('"kind":"file"')
  })
})

describe('what the console driver actually prints', () => {
  const record = (context: Record<string, unknown>): LogRecord => ({
    severity: 'warning',
    message: 'storage refused an intent',
    scope: 'desktop/storage',
    code: 'DESKTOP.STORAGE',
    context,
    timestamp: 0,
    trace: { traceId: 'trace-1' },
  })

  it('puts the payload in the line, where any console can show it', () => {
    const lines: string[] = []
    const driver = new ConsoleLogDriver({
      output: {
        error: () => {},
        warn: (line) => lines.push(String(line)),
        info: () => {},
        debug: () => {},
      },
    })

    driver.write(record({ reason: 'already-exists' }))

    // The symptom this replaces: a terminal receiving the object as a second
    // argument printed "[object Object]" and lost the reason entirely.
    expect(lines[0]).toContain('reason=already-exists')
    expect(lines[0]).not.toContain('[object Object]')
  })

  it('leads with the code, since the file a console appends is this driver', () => {
    const lines: string[] = []
    const driver = new ConsoleLogDriver({
      output: {
        error: () => {},
        warn: (line) => lines.push(String(line)),
        info: () => {},
        debug: () => {},
      },
    })

    driver.write(record({}))

    expect(lines[0]?.startsWith('[DESKTOP.STORAGE] ')).toBe(true)
  })

  it('passes the object through when a console can expand it', () => {
    const args: unknown[][] = []
    const driver = new ConsoleLogDriver({
      output: {
        error: () => {},
        warn: (...rest: unknown[]) => args.push(rest),
        info: () => {},
        debug: () => {},
      },
      inspect: true,
    })

    driver.write(record({ reason: 'already-exists' }))

    expect(args[0]).toHaveLength(2)
  })
})
