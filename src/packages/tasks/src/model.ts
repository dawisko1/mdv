/**
 * How a piece of background work ended, or that it has not.
 */
export type TaskStatus =
  /** Still going. */
  | 'running'
  /** Finished, having done what it said. */
  | 'done'
  /** Stopped by whoever started it, or by the user. */
  | 'cancelled'
  /** Stopped by something going wrong. */
  | 'failed'

/**
 * One piece of work the user should be able to see happening.
 *
 * Held as a value rather than as a promise because the point of it is to be
 * *shown*: a status bar, a progress strip, a list of what the product is busy
 * with. Whoever started the work already has the promise.
 */
export interface BackgroundTask {
  /** Identifier unique to this run. */
  readonly id: string
  /** What the work is, in the user's words. */
  readonly title: string
  /** Where it has got to. */
  readonly status: TaskStatus
  /**
   * How far along, from zero to one.
   *
   * Absent when the work cannot say — which is honest, and better than a bar
   * that moves at a rate unrelated to what is happening.
   */
  readonly progress?: number
  /** A line under the title: what it is doing right now. */
  readonly detail?: string
  /** True when the user is allowed to stop it. */
  readonly stoppable: boolean
  /** When it started, from the injected clock. */
  readonly startedAt: number
}

/**
 * What the caller says it is about to do.
 */
export interface TaskIntent {
  /** What the work is, in the user's words. */
  readonly title: string
  /**
   * False when stopping it halfway would leave something broken.
   *
   * The default is that work can be stopped: anything that cannot has to say
   * so, because the harm of an un-stoppable long task is felt by the user and
   * the knowledge of why lives with whoever wrote the work.
   */
  readonly stoppable?: boolean
}

/**
 * The handle work uses to say how it is getting on.
 *
 * Passed *into* the work rather than returned from it, because the work is the
 * only thing that knows how far it has got, and asking it from outside would
 * mean guessing at units it never agreed to.
 */
export interface TaskProgress {
  /**
   * Reports how far the work has got.
   *
   * @param fraction - Position from zero to one; values outside are clamped.
   * @param detail - What it is doing right now, if that helps.
   */
  advance(fraction: number, detail?: string): void

  /**
   * True once someone has asked the work to stop.
   *
   * Cooperative on purpose: nothing can safely interrupt work part-way through
   * writing a file, so the work is told and decides where it is safe to stop.
   */
  readonly stopped: boolean
}

/**
 * Hands control back to the host between pieces of a long job.
 *
 * Declared as a port because the right way to yield differs by host and by
 * moment — a timeout, an idle callback, a frame — and none of that belongs in
 * the code doing the work.
 */
export interface Yielding {
  /**
   * Returns once the host has had a chance to do something else.
   *
   * @returns A promise resolved after the host has been given the floor.
   */
  pause(): Promise<void>
}
