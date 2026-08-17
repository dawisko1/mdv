import type { WorkspaceRootPort } from '@xmled/common'

/**
 * The workspace that is open right now.
 *
 * Everything that needs a root — the document repository, the file corpus, the
 * link index — used to capture one when the container was built. Opening a
 * second folder then left them all reading the first, so the graph and the
 * vocabulary showed two workspaces at once. They now ask this object instead,
 * and the configuration layer moves it when a folder is opened.
 */
export class OpenWorkspaceRoot implements WorkspaceRootPort {
  /**
   * Creates the holder.
   *
   * @param root - Workspace open at start-up.
   */
  public constructor(private root: string) {}

  /** {@inheritDoc @xmled/common#WorkspaceRootPort.current} */
  public current(): string {
    return this.root
  }

  /**
   * Points every consumer at a newly opened workspace.
   *
   * @param root - Absolute path of the workspace now open.
   */
  public moveTo(root: string): void {
    this.root = root
  }
}
