import type { LongWork, WorkProgress } from '@xmled/editor/abstractions'
import type { TaskCentre, TaskProgress, Yielding } from '@xmled/tasks/abstractions'

/**
 * Lets the editing domain report long work through the task centre.
 *
 * Two halves that must not know each other. The editor states what it needs —
 * somewhere to say how far it has got, a way to be told to stop, a way to let
 * the window paint — without any idea that a status bar exists. The centre
 * holds running work without any idea what a document is. This is the only
 * place that knows both, which is what a composition root is for (ADR 036).
 *
 * Yielding is folded into the same handle because the two always travel
 * together: work long enough to report is work long enough to interleave, and a
 * second injected collaborator for it would be one the caller could forget.
 */
export class CentreLongWork implements LongWork {
  /**
   * Creates the adapter.
   *
   * @param centre - Where running work is published.
   * @param yielding - How control is handed back to the host.
   */
  public constructor(
    private readonly centre: TaskCentre,
    private readonly yielding: Yielding,
  ) {}

  /** {@inheritDoc @xmled/editor#LongWork.run} */
  public run<T>(title: string, work: (progress: WorkProgress) => Promise<T>): Promise<T> {
    return this.centre.run({ title }, (progress) => work(this.reporting(progress)))
  }

  /** Joins the centre's handle to the one the editing domain asked for. */
  private reporting(progress: TaskProgress): WorkProgress {
    const yielding = this.yielding
    return {
      advance: (fraction, detail) => progress.advance(fraction, detail),
      // A getter, not a copied value: the work reads it as it goes, and the
      // whole point is that the answer changes underneath it.
      get stopped(): boolean {
        return progress.stopped
      },
      pause: () => yielding.pause(),
    }
  }
}
