import type { TextRange } from '@xmled/common'

/**
 * Rewrite that turns an open tag into a self-closed one.
 *
 * The edit is expressed as plain ranges and text so the view can apply it in
 * one transaction, keeping a single undo step, without the domain knowing
 * which editor component is doing the applying.
 */
export interface SelfCloseEdit {
  /** Text written at the caret. */
  readonly insert: string
  /** Where the caret lands once the edit is applied. */
  readonly caret: number
  /** Ranges deleted, in document order. */
  readonly removals: readonly TextRange[]
}
