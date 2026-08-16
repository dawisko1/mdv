import { Emitter, uid, type ClockPort, type Observable } from '@xmled/common'
import {
  lifetimeOf,
  type Notification,
  type NotificationIntent,
  type NotificationTone,
} from './model'

/** How many notifications are kept before the oldest is dropped. */
const CAPACITY = 5

/**
 * Where the product raises what it wants to tell the user.
 *
 * It holds intents and nothing else — no timers, no DOM, no idea what a toast
 * is. A consumer subscribes and renders in whatever way suits its platform,
 * and expiry is the renderer's business because only it knows when the user
 * was actually looking.
 */
export class NotificationCentre {
  private readonly changed = new Emitter<readonly Notification[]>()

  private raised: Notification[] = []

  /**
   * Creates the centre.
   *
   * @param clock - Wall clock, so a test can control the timestamps.
   */
  public constructor(private readonly clock: ClockPort = { now: () => Date.now() }) {}

  /** Everything currently raised, oldest first. */
  public get current(): readonly Notification[] {
    return this.raised
  }

  /** Published whenever the list changes. */
  public get changes(): Observable<readonly Notification[]> {
    return this.changed
  }

  /**
   * Raises a notification.
   *
   * @param intent - What to tell the user.
   * @returns The raised notification, whose identifier dismisses it.
   */
  public notify(intent: NotificationIntent): Notification {
    const notification: Notification = {
      ...intent,
      id: uid('note'),
      tone: intent.tone ?? 'info',
      timeoutMs: lifetimeOf(intent),
      at: this.clock.now(),
    }
    // Oldest first out: a stack that grows without limit hides the newest
    // message, which is the one that matters.
    this.raised = [...this.raised, notification].slice(-CAPACITY)
    this.changed.emit(this.raised)
    return notification
  }

  /**
   * Raises a failure the user should see.
   *
   * @param title - Headline, in the user's words.
   * @param detail - Explanation shown under it.
   * @param code - Identifier of the component reporting it.
   * @returns The raised notification.
   */
  public failure(title: string, detail?: string, code?: string): Notification {
    return this.notify(withTone('danger', title, detail, code))
  }

  /**
   * Raises something suspicious that did not stop the work.
   *
   * @param title - Headline, in the user's words.
   * @param detail - Explanation shown under it.
   * @param code - Identifier of the component reporting it.
   * @returns The raised notification.
   */
  public warn(title: string, detail?: string, code?: string): Notification {
    return this.notify(withTone('warning', title, detail, code))
  }

  /**
   * Confirms that something the user asked for happened.
   *
   * @param title - Headline, in the user's words.
   * @param detail - Explanation shown under it.
   * @param code - Identifier of the component reporting it.
   * @returns The raised notification.
   */
  public success(title: string, detail?: string, code?: string): Notification {
    return this.notify(withTone('success', title, detail, code))
  }

  /**
   * Dismisses one notification.
   *
   * @param id - Identifier of the notification to remove.
   */
  public dismiss(id: string): void {
    const remaining = this.raised.filter((notification) => notification.id !== id)
    if (remaining.length !== this.raised.length) {
      this.raised = remaining
      this.changed.emit(this.raised)
    }
  }

  /**
   * Dismisses everything currently raised.
   */
  public clear(): void {
    if (this.raised.length > 0) {
      this.raised = []
      this.changed.emit(this.raised)
    }
  }
}

/** Builds an intent, leaving out what was not supplied. */
function withTone(
  tone: NotificationTone,
  title: string,
  detail?: string,
  code?: string,
): NotificationIntent {
  return {
    tone,
    title,
    ...(detail === undefined ? {} : { detail }),
    ...(code === undefined ? {} : { code }),
  }
}
