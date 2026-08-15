import type { PanelNode } from './panel'

/**
 * Everything needed to reopen the application where it was left.
 */
export interface SessionSnapshot {
  /** Workspace root that was open. */
  readonly root: string
  /** Panel layout, tabs included. */
  readonly layout: PanelNode
  /** Panel that held the focus. */
  readonly activePanelId: string
  /** Caret offset of each document, keyed by document identifier. */
  readonly carets: Readonly<Record<string, number>>
  /** Moment the snapshot was taken, in milliseconds since the epoch. */
  readonly savedAt: number
}
