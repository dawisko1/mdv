import type { ClockPort } from '@xmled/common'
import type { SessionRepository } from '../contracts'
import type { SessionSnapshot } from '../model'
import type { WorkspaceState } from '../model'

/**
 * Captures and restores the return point of the application.
 */
export class SessionService {
  /**
   * Creates the service.
   *
   * @param repository - Storage of the snapshots.
   * @param clock - Source of the timestamp written in a snapshot.
   */
  public constructor(
    private readonly repository: SessionRepository,
    private readonly clock: ClockPort,
  ) {}

  /**
   * Builds a snapshot of the current workbench.
   *
   * @param state - State to capture.
   * @returns The snapshot to persist.
   */
  public capture(state: WorkspaceState): SessionSnapshot {
    const carets: Record<string, number> = {}
    for (const [documentId, buffer] of Object.entries(state.buffers)) {
      carets[documentId] = buffer.caret
    }
    return {
      root: state.root,
      layout: state.layout,
      activePanelId: state.activePanelId,
      carets,
      savedAt: this.clock.now(),
    }
  }

  /**
   * Captures and stores the current workbench.
   *
   * @param state - State to persist.
   */
  public async persist(state: WorkspaceState): Promise<void> {
    await this.repository.save(this.capture(state))
  }

  /**
   * Reads the snapshot of the previous run.
   *
   * @param root - Workspace being opened.
   * @returns The snapshot when it belongs to this workspace, `null` otherwise.
   */
  public async restore(root: string): Promise<SessionSnapshot | null> {
    const snapshot = await this.repository.load()
    return snapshot && snapshot.root === root ? snapshot : null
  }
}
