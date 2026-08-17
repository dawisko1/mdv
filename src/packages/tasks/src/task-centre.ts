import { Emitter, uid, type ClockPort, type Observable } from '@xmled/common'
import type { BackgroundTask, TaskIntent, TaskProgress, Yielding } from './model'

/** How long a finished task stays in the list before it is cleared away. */
const LINGER_MS = 4000

/**
 * Where the product reports work too long to do behind a frozen window.
 *
 * The counterpart of the notification centre, and deliberately the same shape:
 * it holds facts and nothing else — no bars, no spinners, no idea what a status
 * bar is. Whoever started the work already has its promise; this exists so the
 * *user* can see it happening, which is a different concern and belongs to
 * whichever edge is drawing the window (ADR 027).
 *
 * It does not run anything on its own. It watches: the work is a function the
 * caller supplies, and all the centre adds is somewhere to publish how far it
 * has got and a way to ask it to stop.
 */
export class TaskCentre {
  private readonly changed = new Emitter<readonly BackgroundTask[]>()

  private readonly finished = new Emitter<BackgroundTask>()

  private running: BackgroundTask[] = []

  private readonly stopping = new Set<string>()

  /**
   * Creates the centre.
   *
   * @param clock - Wall clock, so a test can control the timestamps.
   * @param yielding - How to hand control back to the host between pieces of
   * work; the centre offers it to the work rather than using it itself.
   */
  public constructor(
    private readonly clock: ClockPort = { now: () => Date.now() },
    public readonly yielding: Yielding = timeoutYielding,
  ) {}

  /** Everything currently known, oldest first. */
  public get current(): readonly BackgroundTask[] {
    return this.running
  }

  /** Published whenever the list changes. */
  public get changes(): Observable<readonly BackgroundTask[]> {
    return this.changed
  }

  /**
   * Published as each task ends, whether it finished, stopped or failed.
   *
   * Separate from {@link TaskCentre.changes} because a list telling you what is
   * happening and an announcement that something *has* happened are different
   * facts: an edge raising a notification wants the second and would have to
   * diff the first to find it.
   */
  public get completions(): Observable<BackgroundTask> {
    return this.finished
  }

  /**
   * Runs a piece of work, with the user able to watch it.
   *
   * The work is awaited and its value returned, so a caller that wants the
   * answer is written exactly as it would be without a task around it.
   *
   * @param intent - What the work is.
   * @param work - The work, given a handle to report through.
   * @returns Whatever the work returns.
   */
  public async run<T>(
    intent: TaskIntent,
    work: (progress: TaskProgress) => Promise<T>,
  ): Promise<T> {
    const task = this.begin(intent)
    try {
      const value = await work(this.progressOf(task.id))
      this.end(task.id, this.stopping.has(task.id) ? 'cancelled' : 'done')
      return value
    } catch (cause) {
      this.end(task.id, 'failed', cause instanceof Error ? cause.message : String(cause))
      throw cause
    } finally {
      this.stopping.delete(task.id)
    }
  }

  /**
   * Asks a task to stop.
   *
   * A request rather than an order: nothing can safely interrupt work part-way
   * through writing a file, so the work is told and stops where it is safe to.
   *
   * @param id - Task to stop.
   */
  public stop(id: string): void {
    this.stopping.add(id)
  }

  /**
   * Removes a task that has ended.
   *
   * @param id - Task to forget.
   */
  public dismiss(id: string): void {
    this.publish(this.running.filter((task) => task.id !== id))
  }

  /** Adds a task to the list and announces it. */
  private begin(intent: TaskIntent): BackgroundTask {
    const task: BackgroundTask = {
      id: uid('task'),
      title: intent.title,
      status: 'running',
      stoppable: intent.stoppable ?? true,
      startedAt: this.clock.now(),
    }
    this.publish([...this.running, task])
    return task
  }

  /** Builds the handle handed to one piece of work. */
  private progressOf(id: string): TaskProgress {
    return new CentreProgress(
      (fraction, detail) => this.patch(id, advancement(fraction, detail)),
      () => this.stopping.has(id),
    )
  }

  /** Marks a task as ended and schedules its removal. */
  private end(id: string, status: BackgroundTask['status'], detail?: string): void {
    const ended = this.patch(id, {
      status,
      ...(status === 'done' ? { progress: 1 } : {}),
      ...(detail === undefined ? {} : { detail }),
    })
    if (ended) {
      this.finished.emit(ended)
    }
  }

  /** Replaces one task with a changed copy. */
  private patch(id: string, patch: Partial<BackgroundTask>): BackgroundTask | null {
    const found = this.running.find((task) => task.id === id)
    if (!found) {
      return null
    }
    const updated = { ...found, ...patch }
    this.publish(this.running.map((task) => (task.id === id ? updated : task)))
    return updated
  }

  /** Stores the list and tells whoever is watching. */
  private publish(tasks: readonly BackgroundTask[]): void {
    this.running = [...tasks]
    this.changed.emit(this.running)
  }
}

/**
 * The reporting handle one running task is given.
 *
 * A class rather than an object literal because `stopped` has to be read at the
 * moment the work asks, not at the moment the handle was built — the whole
 * point of it is that its answer changes underneath the caller.
 */
class CentreProgress implements TaskProgress {
  /**
   * Creates the handle.
   *
   * @param report - Records a new position for the task.
   * @param asked - Answers whether the task has been asked to stop.
   */
  public constructor(
    private readonly report: (fraction: number, detail?: string) => void,
    private readonly asked: () => boolean,
  ) {}

  /** {@inheritDoc TaskProgress.advance} */
  public advance(fraction: number, detail?: string): void {
    this.report(fraction, detail)
  }

  /** {@inheritDoc TaskProgress.stopped} */
  public get stopped(): boolean {
    return this.asked()
  }
}

/**
 * Builds the patch one progress report makes to a task.
 *
 * @param fraction - Position from zero to one, clamped.
 * @param detail - What the work is doing right now.
 * @returns The fields to change.
 */
function advancement(fraction: number, detail?: string): Partial<BackgroundTask> {
  return {
    progress: Math.min(1, Math.max(0, fraction)),
    ...(detail === undefined ? {} : { detail }),
  }
}

/**
 * How long a finished task should stay visible before it is cleared.
 *
 * Exposed rather than applied inside the centre: how long something stays on
 * screen is a question about the user's attention, which only the edge drawing
 * it can answer — the same reasoning that keeps notification expiry out of the
 * notification centre.
 */
export const TASK_LINGER_MS = LINGER_MS

/**
 * Yields by going to the back of the host's queue.
 *
 * A timeout rather than a microtask: a promise resolved immediately runs before
 * the host gets to paint, so a loop built on one is a frozen window with extra
 * steps.
 */
export const timeoutYielding: Yielding = {
  pause: () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    }),
}
