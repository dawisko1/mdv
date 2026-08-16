import { err, ok, type Result } from '@xmled/common'
import type { StorageDriver } from '../contracts'
import {
  StorageRefusal,
  checkName,
  contains,
  joinPath,
  nodeAt,
  parentOf,
  type CreateNodeIntent,
  type MoveNodeIntent,
  type RenameNodeIntent,
  type StorageNode,
} from '../model'

/**
 * The rules of the storage domain.
 *
 * Every decision here is made before a driver is touched, so "you cannot move
 * a folder into itself" is a unit test rather than a corrupted workspace and a
 * bug report. The service resolves an intent into the single move, write or
 * removal that satisfies it.
 */
export class NodeService {
  /**
   * Creates the service.
   *
   * @param driver - Storage the rules are checked against.
   */
  public constructor(private readonly driver: StorageDriver) {}

  /**
   * Works out where a new node would go.
   *
   * @param intent - What the user asked for.
   * @returns The node to create, or why it cannot be.
   */
  public async planCreate(intent: CreateNodeIntent): Promise<Result<StorageNode, StorageRefusal>> {
    if (!this.driver.capabilities.create) {
      return err(new StorageRefusal('unsupported', 'This storage is read-only.'))
    }
    const refusal = checkName(intent.name)
    if (refusal) {
      return err(refusal)
    }
    const path = joinPath(intent.parentPath, intent.name.trim())
    if (await this.driver.exists(path)) {
      return err(
        new StorageRefusal('already-exists', `“${intent.name.trim()}” already exists here.`, path),
      )
    }
    return ok(nodeAt(path, intent.kind))
  }

  /**
   * Works out where a renamed node would end up.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The node after the rename, or why it cannot happen.
   */
  public async planRename(
    intent: RenameNodeIntent,
    kind: StorageNode['kind'],
  ): Promise<Result<StorageNode, StorageRefusal>> {
    if (!this.driver.capabilities.move) {
      return err(new StorageRefusal('unsupported', 'This storage cannot rename.'))
    }
    const refusal = checkName(intent.name)
    if (refusal) {
      return err(refusal)
    }
    if (!(await this.driver.exists(intent.path))) {
      return err(new StorageRefusal('not-found', 'That item is no longer there.', intent.path))
    }
    const path = joinPath(parentOf(intent.path), intent.name.trim())
    if (path !== intent.path && (await this.driver.exists(path))) {
      return err(
        new StorageRefusal('already-exists', `“${intent.name.trim()}” already exists here.`, path),
      )
    }
    return ok(nodeAt(path, kind))
  }

  /**
   * Works out where a moved node would end up.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The node after the move, or why it cannot happen.
   */
  public async planMove(
    intent: MoveNodeIntent,
    kind: StorageNode['kind'],
  ): Promise<Result<StorageNode, StorageRefusal>> {
    if (!this.driver.capabilities.move) {
      return err(new StorageRefusal('unsupported', 'This storage cannot move items.'))
    }
    if (contains(intent.path, intent.destination)) {
      // Covers both "into itself" and "into its own child": either would
      // detach the subtree from the workspace entirely.
      return err(
        new StorageRefusal(
          'into-itself',
          'A folder cannot be moved into itself or into one of its own folders.',
          intent.path,
        ),
      )
    }
    const path = joinPath(intent.destination, nodeAt(intent.path, kind).name)
    if (path === intent.path) {
      return err(new StorageRefusal('already-exists', 'That item is already there.', path))
    }
    if (await this.driver.exists(path)) {
      return err(
        new StorageRefusal(
          'already-exists',
          `“${nodeAt(intent.path, kind).name}” already exists in that folder.`,
          path,
        ),
      )
    }
    return ok(nodeAt(path, kind))
  }
}
