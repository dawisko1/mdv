import type { TextRange } from '@mdv/common'

/**
 * An edit the domain decided on, for the view to apply.
 *
 * Expressed as plain ranges and text so the view can apply it in one
 * transaction, keeping a single undo step, without the domain knowing which
 * editor component is doing the applying.
 */
export interface TextEdit {
  /** Text written at the first removal, or at the caret when nothing is removed. */
  readonly insert: string
  /** Where the caret lands once the edit is applied. */
  readonly caret: number
  /** Ranges deleted, in document order; the first is where `insert` goes. */
  readonly removals: readonly TextRange[]
}
