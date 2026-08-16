import {
  NotificationCentre,
  DEFAULT_TIMEOUT_MS,
  lifetimeOf,
  notificationEdges,
} from '@xmled/notifications'
import type { Notification } from '@xmled/notifications'

const clock = { now: () => 1_700_000_000_000 }

describe('raising what the user should be told', () => {
  it('keeps what was raised, oldest first', () => {
    const centre = new NotificationCentre(clock)

    centre.warn('First')
    centre.warn('Second')

    expect(centre.current.map((raised) => raised.title)).toEqual(['First', 'Second'])
  })

  it('announces every change, so a view never polls', () => {
    const centre = new NotificationCentre(clock)
    const seen: (readonly Notification[])[] = []
    centre.changes.subscribe((raised) => seen.push(raised))

    const raised = centre.warn('Careful')
    centre.dismiss(raised.id)

    expect(seen.map((batch) => batch.length)).toEqual([1, 0])
  })

  it('drops the oldest rather than growing without limit', () => {
    const centre = new NotificationCentre(clock)

    for (let index = 0; index < 8; index += 1) {
      centre.warn(`Message ${index}`)
    }

    expect(centre.current).toHaveLength(5)
    expect(centre.current[centre.current.length - 1]?.title).toBe('Message 7')
  })

  it('carries the code, so a report and a log line can be lined up', () => {
    const centre = new NotificationCentre(clock)

    centre.failure('Could not move that', 'Into itself', 'STORAGE')

    expect(centre.current[0]).toMatchObject({ code: 'STORAGE', tone: 'danger' })
  })

  it('ignores a dismissal of something already gone', () => {
    const centre = new NotificationCentre(clock)
    const seen: number[] = []
    centre.changes.subscribe((raised) => seen.push(raised.length))

    centre.dismiss('absent')

    expect(seen).toEqual([])
  })

  it('clears everything at once', () => {
    const centre = new NotificationCentre(clock)
    centre.warn('One')
    centre.warn('Two')

    centre.clear()

    expect(centre.current).toEqual([])
  })
})

describe('how long a notification stays up', () => {
  it('keeps a failure until the user dismisses it', () => {
    expect(lifetimeOf({ title: 'Broken', tone: 'danger' })).toBe(0)
  })

  it('expires anything lighter on its own', () => {
    expect(lifetimeOf({ title: 'Saved', tone: 'success' })).toBe(DEFAULT_TIMEOUT_MS)
  })

  it('honours a lifetime the caller states, including zero', () => {
    expect(lifetimeOf({ title: 'Pinned', tone: 'info', timeoutMs: 0 })).toBe(0)
    expect(lifetimeOf({ title: 'Brief', timeoutMs: 500 })).toBe(500)
  })

  it('offers every corner a settings screen will need', () => {
    expect(notificationEdges).toHaveLength(6)
    expect(notificationEdges).toContain('bottom-right')
  })
})
