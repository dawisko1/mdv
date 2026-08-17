import type { BackgroundTask, TaskProgress } from './model'
import { TaskCentre } from './task-centre'

/** A clock that does not move, so timestamps are not a source of noise. */
const CLOCK = { now: () => 1_000 }

/** Yields without waiting, so a test does not spend real time on it. */
const IMMEDIATE = { pause: () => Promise.resolve() }

/** Builds a centre and records every list it publishes. */
function watching(): { centre: TaskCentre; lists: readonly BackgroundTask[][] } {
  const centre = new TaskCentre(CLOCK, IMMEDIATE)
  const lists: BackgroundTask[][] = []
  centre.changes.subscribe((tasks) => lists.push([...tasks]))
  return { centre, lists }
}

/** The one task in a list, which is where every test here puts it. */
function only(tasks: readonly BackgroundTask[]): BackgroundTask {
  if (tasks.length !== 1) {
    throw new Error(`expected one task, found ${tasks.length}`)
  }
  return tasks[0]!
}

describe('running work the user can watch', () => {
  it('returns what the work returned', async () => {
    const { centre } = watching()

    const answer = await centre.run({ title: 'Counting' }, async () => 42)

    // A task is a wrapper around work, not a replacement for it: a caller that
    // wants the answer should be written as though the wrapper were not there.
    expect(answer).toBe(42)
  })

  it('shows the work while it is running', async () => {
    const { centre } = watching()
    let seen: readonly BackgroundTask[] = []

    await centre.run({ title: 'Counting lines' }, async () => {
      seen = centre.current
    })

    expect(only(seen).title).toBe('Counting lines')
    expect(only(seen).status).toBe('running')
  })

  it('reports how far the work has got', async () => {
    const { centre, lists } = watching()

    await centre.run({ title: 'Counting' }, async (progress) => {
      progress.advance(0.5, 'halfway')
    })

    const halfway = lists.map(only).find((task) => task.progress === 0.5)
    expect(halfway?.detail).toBe('halfway')
  })

  it('keeps a reported position inside its bounds', async () => {
    const { centre, lists } = watching()

    await centre.run({ title: 'Counting' }, async (progress) => {
      progress.advance(4)
    })

    // Work that miscounts its own total should not paint a bar past the end of
    // itself; the report is clamped rather than trusted.
    expect(lists.map(only).every((task) => (task.progress ?? 0) <= 1)).toBe(true)
  })

  it('marks the work done when it finishes', async () => {
    const { centre, lists } = watching()

    await centre.run({ title: 'Counting' }, async () => undefined)

    expect(only(lists.at(-1)!).status).toBe('done')
    expect(only(lists.at(-1)!).progress).toBe(1)
  })

  it('announces each ending once', async () => {
    const { centre } = watching()
    const ended: BackgroundTask[] = []
    centre.completions.subscribe((task) => ended.push(task))

    await centre.run({ title: 'Counting' }, async () => undefined)

    // What an edge raising a notification listens to: the list changing says
    // something moved, this says something has finished.
    expect(ended.map((task) => [task.title, task.status])).toEqual([['Counting', 'done']])
  })
})

describe('work that goes wrong', () => {
  it('lets the failure reach the caller', async () => {
    const { centre } = watching()

    await expect(
      centre.run({ title: 'Counting' }, async () => {
        throw new Error('the disk went away')
      }),
    ).rejects.toThrow('the disk went away')
  })

  it('records why it failed', async () => {
    const { centre } = watching()
    const ended: BackgroundTask[] = []
    centre.completions.subscribe((task) => ended.push(task))

    await centre
      .run({ title: 'Counting' }, async () => {
        throw new Error('the disk went away')
      })
      .catch(() => undefined)

    expect(ended.at(-1)?.status).toBe('failed')
    expect(ended.at(-1)?.detail).toBe('the disk went away')
  })
})

describe('asking work to stop', () => {
  it('tells the work it has been asked', async () => {
    const { centre } = watching()
    const answers: boolean[] = []

    await centre.run({ title: 'Counting' }, async (progress: TaskProgress) => {
      answers.push(progress.stopped)
      centre.stop(only(centre.current).id)
      // Read again, not cached: the whole point of the flag is that its answer
      // changes underneath the work while the work is running.
      answers.push(progress.stopped)
    })

    expect(answers).toEqual([false, true])
  })

  it('records the work as cancelled when it returns after being asked', async () => {
    const { centre } = watching()
    const ended: BackgroundTask[] = []
    centre.completions.subscribe((task) => ended.push(task))

    await centre.run({ title: 'Counting' }, async (progress) => {
      centre.stop(only(centre.current).id)
      // What cooperative stopping looks like from the inside: the work checks,
      // and returns at a point where returning is safe.
      if (progress.stopped) {
        return
      }
      throw new Error('should have been asked to stop')
    })

    expect(ended.at(-1)?.status).toBe('cancelled')
  })

  it('does not carry a stop request into the next run', async () => {
    const { centre } = watching()
    let asked = true

    await centre.run({ title: 'First' }, async () => {
      centre.stop(only(centre.current).id)
    })
    centre.dismiss(centre.current[0]!.id)
    await centre.run({ title: 'Second' }, async (progress) => {
      asked = progress.stopped
    })

    expect(asked).toBe(false)
  })
})

describe('clearing tasks away', () => {
  it('forgets a task that has ended', async () => {
    const { centre } = watching()
    await centre.run({ title: 'Counting' }, async () => undefined)

    centre.dismiss(centre.current[0]!.id)

    expect(centre.current).toEqual([])
  })
})
