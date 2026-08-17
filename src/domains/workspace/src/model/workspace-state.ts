import type { DocumentSlice } from '../contracts'
import type { FileNode } from './file-node'
import type { PanelNode } from './panel'
import type { Preferences } from './preferences'

/**
 * In-memory copy of one open document.
 */
export interface BufferState {
  /** Current text, including unsaved edits. */
  readonly content: string
  /** Text as last written to storage. */
  readonly savedContent: string
  /** Caret offset, restored with the session. */
  readonly caret: number
  /**
   * Which part of the document the buffer holds, when it holds only part.
   *
   * Absent for the ordinary case. Carried rather than interpreted: a save has
   * to hand it back, or the held window is written over the whole file
   * (ADR 034).
   */
  readonly window?: DocumentSlice
}

/**
 * The whole state of the workbench.
 *
 * Every field is immutable: actions replace the state, which lets the view
 * subscribe with a plain reference comparison.
 */
export interface WorkspaceState {
  /** Absolute path of the open workspace. */
  readonly root: string
  /** Panel layout with its tabs. */
  readonly layout: PanelNode
  /** Panel holding the focus. */
  readonly activePanelId: string
  /** Open documents, keyed by document identifier. */
  readonly buffers: Readonly<Record<string, BufferState>>
  /** File tree of the workspace root. */
  readonly files: readonly FileNode[]
  /** User settings. */
  readonly preferences: Preferences
  /** True while the command palette is open. */
  readonly paletteOpen: boolean
  /** True once the return point has been restored. */
  readonly ready: boolean
}

/**
 * Reports whether a buffer holds unsaved edits.
 *
 * @param buffer - Buffer to test.
 * @returns True when the text differs from storage.
 */
export function isDirty(buffer: BufferState): boolean {
  return buffer.content !== buffer.savedContent
}
