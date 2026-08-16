import { EventBus, eventType } from '@xmled/events'
import { FixedTimeSource, Logger, MemoryLogDriver } from '@xmled/observability'

const Started = eventType<{ readonly id: string }>('test.thing.started')
const Finished = eventType<{ readonly id: string }>('test.thing.finished')

function bus(): { bus: EventBus; records: MemoryLogDriver } {
  const records = new MemoryLogDriver()
  const logger = new Logger(
    records,
    new FixedTimeSource(),
    { create: () => 'trace' },
    { severity: 'debug', scope: 'test' },
  )
  return { bus: new EventBus(logger), records }
}

describe('announcing a fact', () => {
  it('delivers to everyone listening for that event', () => {
    const { bus: events } = bus()
    const seen: string[] = []
    events.subscribe(Started, ({ id }) => seen.push(`a:${id}`))
    events.subscribe(Started, ({ id }) => seen.push(`b:${id}`))

    events.publish(Started, { id: '1' })

    expect(seen).toEqual(['a:1', 'b:1'])
  })

  it('delivers in subscription order, so a test can assert on the next line', () => {
    const { bus: events } = bus()
    const seen: number[] = []
    events.subscribe(Started, () => seen.push(1))
    events.subscribe(Started, () => seen.push(2))

    events.publish(Started, { id: '1' })

    expect(seen).toEqual([1, 2])
  })

  it('reaches nobody when nobody is listening, and that is not a failure', () => {
    const { bus: events } = bus()

    expect(() => events.publish(Finished, { id: '1' })).not.toThrow()
  })

  it('keeps events apart', () => {
    const { bus: events } = bus()
    const seen: string[] = []
    events.subscribe(Started, () => seen.push('started'))

    events.publish(Finished, { id: '1' })

    expect(seen).toEqual([])
  })

  it('stops delivering once a subscriber lets go', () => {
    const { bus: events } = bus()
    const seen: string[] = []
    const stop = events.subscribe(Started, () => seen.push('heard'))

    stop()
    events.publish(Started, { id: '1' })

    expect(seen).toEqual([])
  })
})

describe('a subscriber that goes wrong', () => {
  it('does not stop the others', () => {
    const { bus: events } = bus()
    const seen: string[] = []
    events.subscribe(Started, () => {
      throw new Error('bad listener')
    })
    events.subscribe(Started, () => seen.push('still ran'))

    events.publish(Started, { id: '1' })

    expect(seen).toEqual(['still ran'])
  })

  it('does not stop the publisher', () => {
    const { bus: events } = bus()
    events.subscribe(Started, () => {
      throw new Error('bad listener')
    })

    expect(() => events.publish(Started, { id: '1' })).not.toThrow()
  })

  it('is recorded, so a swallowed failure is still visible', () => {
    const { bus: events, records } = bus()
    events.subscribe(Started, () => {
      throw new Error('bad listener')
    })

    events.publish(Started, { id: '1' })

    expect(records.records.some((record) => record.severity === 'error')).toBe(true)
    expect(records.records[0]?.context).toMatchObject({ event: 'test.thing.started' })
  })
})

describe('a subscriber that goes wrong later', () => {
  it('does not stop the publisher, even though it fails after publish returns', async () => {
    const { bus: events } = bus()
    events.subscribe(Started, async () => {
      await Promise.resolve()
      throw new Error('the read failed')
    })

    // A listener declares `void`, so one that reaches storage hands back a
    // promise nobody looks at. Unhandled, that rejection ends the process — a
    // bystander killing the thing that spoke.
    expect(() => events.publish(Started, { id: '1' })).not.toThrow()
    await Promise.resolve()
  })

  it('records the failure, so it is not silently swallowed either', async () => {
    const { bus: events, records } = bus()
    events.subscribe(Started, () => Promise.reject(new Error('the read failed')))

    events.publish(Started, { id: '1' })
    await Promise.resolve()

    const failure = records.records.find((record) => record.severity === 'error')
    expect(failure?.message).toContain('test.thing.started')
    expect(failure?.context).toMatchObject({ reason: 'the read failed' })
  })

  it('lets the other subscribers run first', async () => {
    const { bus: events } = bus()
    const seen: string[] = []
    events.subscribe(Started, () => Promise.reject(new Error('the read failed')))
    events.subscribe(Started, () => seen.push('still ran'))

    events.publish(Started, { id: '1' })
    await Promise.resolve()

    expect(seen).toEqual(['still ran'])
  })
})

describe('asking who is listening', () => {
  it('counts the subscribers of an event', () => {
    const { bus: events } = bus()
    events.subscribe(Started, () => undefined)
    events.subscribe(Started, () => undefined)

    expect(events.subscriberCount(Started)).toBe(2)
    expect(events.subscriberCount(Finished)).toBe(0)
  })

  it('forgets an event nobody listens for any more', () => {
    const { bus: events } = bus()
    const stop = events.subscribe(Started, () => undefined)

    stop()

    expect(events.subscriberCount(Started)).toBe(0)
  })
})
