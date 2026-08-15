import { Emitter, type Observable } from '@xmled/common'
import type { FileNode, PanelNode, Preferences, WorkspaceState } from '../model'
import type { BufferState } from '../model'

/**
 * Holds the workbench state and publishes every replacement.
 *
 * The store carries no rules: it is the single mutable cell the facade writes
 * to and the view reads from, which keeps React out of the domain.
 */
export class WorkspaceStore {
  private readonly changed = new Emitter<WorkspaceState>()

  private current: WorkspaceState

  /**
   * Creates the store.
   *
   * @param initial - State the workbench starts from.
   */
  public constructor(initial: WorkspaceState) {
    this.current = initial
  }

  /** Current state. */
  public get snapshot(): WorkspaceState {
    return this.current
  }

  /** Stream of state replacements. */
  public get changes(): Observable<WorkspaceState> {
    return this.changed
  }

  /**
   * Replaces the state.
   *
   * @param produce - Builds the next state from the current one.
   */
  public update(produce: (state: WorkspaceState) => WorkspaceState): void {
    const next = produce(this.current)
    if (next !== this.current) {
      this.current = next
      this.changed.emit(next)
    }
  }

  /**
   * Replaces the panel layout.
   *
   * @param layout - New layout.
   */
  public setLayout(layout: PanelNode): void {
    this.update((state) => ({ ...state, layout }))
  }

  /**
   * Moves the focus to a panel.
   *
   * @param panelId - Panel taking the focus.
   */
  public setActivePanel(panelId: string): void {
    this.update((state) =>
      state.activePanelId === panelId ? state : { ...state, activePanelId: panelId },
    )
  }

  /**
   * Replaces the buffer of a document.
   *
   * @param documentId - Document the buffer belongs to.
   * @param buffer - New buffer.
   */
  public setBuffer(documentId: string, buffer: BufferState): void {
    this.update((state) => ({
      ...state,
      buffers: { ...state.buffers, [documentId]: buffer },
    }))
  }

  /**
   * Replaces some fields of a buffer, ignoring unknown documents.
   *
   * @param documentId - Document the buffer belongs to.
   * @param patch - Fields to replace.
   */
  public patchBuffer(documentId: string, patch: Partial<BufferState>): void {
    this.update((state) => {
      const buffer = state.buffers[documentId]
      if (!buffer || isNoop(buffer, patch)) {
        return state
      }
      return { ...state, buffers: { ...state.buffers, [documentId]: { ...buffer, ...patch } } }
    })
  }

  /**
   * Drops the buffer of a document.
   *
   * @param documentId - Document to forget.
   */
  public dropBuffer(documentId: string): void {
    this.update((state) => {
      const buffers = { ...state.buffers }
      delete buffers[documentId]
      return { ...state, buffers }
    })
  }

  /**
   * Replaces the file tree.
   *
   * @param files - Roots of the tree.
   */
  public setFiles(files: readonly FileNode[]): void {
    this.update((state) => ({ ...state, files }))
  }

  /**
   * Replaces the user settings.
   *
   * @param preferences - New settings.
   */
  public setPreferences(preferences: Preferences): void {
    this.update((state) => ({ ...state, preferences }))
  }

  /**
   * Opens or closes the command palette.
   *
   * @param open - True to open the palette.
   */
  public setPaletteOpen(open: boolean): void {
    this.update((state) => (state.paletteOpen === open ? state : { ...state, paletteOpen: open }))
  }

  /**
   * Marks the workbench as restored.
   *
   * @param ready - True once the return point has been applied.
   */
  public setReady(ready: boolean): void {
    this.update((state) => (state.ready === ready ? state : { ...state, ready }))
  }
}

/**
 * Reports whether a patch would leave a buffer unchanged.
 *
 * @param buffer - Buffer the patch applies to.
 * @param patch - Fields the caller wants to replace.
 * @returns True when every field already holds the proposed value.
 */
function isNoop(buffer: BufferState, patch: Partial<BufferState>): boolean {
  return (Object.keys(patch) as (keyof BufferState)[]).every((key) => buffer[key] === patch[key])
}
