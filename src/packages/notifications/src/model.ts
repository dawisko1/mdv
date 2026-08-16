/**
 * How the message should land.
 */
export type NotificationTone = 'info' | 'success' | 'warning' | 'danger'

/**
 * Where notifications gather on screen.
 *
 * A preference rather than a constant: a left-handed user on a wide display
 * and a user on a laptop want different corners, and a host with a title bar
 * of its own may have no top corner to spare.
 */
export type NotificationEdge =
  'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

/** Every edge, in the order a settings screen should offer them. */
export const notificationEdges: readonly NotificationEdge[] = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]

/**
 * Something the product wants to tell the user.
 *
 * This is the intent: what happened and how much it matters. Whether it
 * becomes a toast in a corner, a line in a status bar, a system notification
 * or a spoken sentence is the edge's decision, which is what lets one call
 * serve a desktop window, a browser tab and, later, a phone.
 */
export interface NotificationIntent {
  /** Headline, written for the person rather than for the log. */
  readonly title: string
  /** Explanation shown under the headline. */
  readonly detail?: string
  /** How much it matters; `info` when unstated. */
  readonly tone?: NotificationTone
  /**
   * How long to keep it up, in milliseconds. Zero means "until dismissed",
   * which is the right answer for anything the user must act on.
   */
  readonly timeoutMs?: number
  /**
   * Identifier of the component that raised it, matching the observability
   * code so a report and a log line can be lined up.
   */
  readonly code?: string
}

/**
 * A notification that has been raised.
 */
export interface Notification extends NotificationIntent {
  /** Identifier used to dismiss it. */
  readonly id: string
  /** Tone, resolved. */
  readonly tone: NotificationTone
  /** How long it stays up, resolved. */
  readonly timeoutMs: number
  /** When it was raised, milliseconds since the epoch. */
  readonly at: number
}

/** How long an ordinary notification stays up. */
export const DEFAULT_TIMEOUT_MS = 6000

/** Tones the user has to dismiss, because they usually need acting on. */
const STICKY: readonly NotificationTone[] = ['danger']

/**
 * Resolves how long a notification should stay up.
 *
 * @param intent - Intent being raised.
 * @returns The lifetime in milliseconds, zero meaning "until dismissed".
 */
export function lifetimeOf(intent: NotificationIntent): number {
  if (intent.timeoutMs !== undefined) {
    return intent.timeoutMs
  }
  return STICKY.includes(intent.tone ?? 'info') ? 0 : DEFAULT_TIMEOUT_MS
}
