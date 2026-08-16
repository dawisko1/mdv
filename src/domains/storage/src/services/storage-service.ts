import { Emitter, err, ok, uid, type Observable, type Result } from '@xmled/common'
import { Events, type EventBus } from '@xmled/events/abstractions'
import type { Logger } from '@xmled/observability/abstractions'
import type { StorageDriver } from '../contracts'
import {
  StorageRefusal,
  baseName,
  normalisePath,
  type CreateNodeIntent,
  type DeleteNodeIntent,
  type MoveNodeIntent,
  type OpenFolderIntent,
  type RenameNodeIntent,
  type StorageChange,
  type StorageNode,
  type StorageRoot,
} from '../model'
import type { NodeService } from './node-service'

/**
 * Carries out storage intents.
 *
 * The service decides nothing about *how* — it asks {@link NodeService} what
 * an intent means, then hands the resulting single operation to the driver.
 * Every operation is measured and every driver call sits inside a failure
 * boundary, so a storage that fails intermittently produces a record rather
 * than an unhandled rejection somewhere in a React tree.
 */
export class StorageService {
  private readonly changed = new Emitter<StorageChange>()

  private readonly openRoots = new Map<string, StorageRoot>()

  /**
   * Creates the service.
   *
   * @param driver - Storage every operation goes through.
   * @param nodes - Rules of the domain.
   * @param logger - Instrument, already scoped to the domain.
   * @param events - Where changes are announced. The domain does not learn who
   * listens: a graph, an index, both, or nothing at all (ADR 027).
   */
  public constructor(
    private readonly driver: StorageDriver,
    private readonly nodes: NodeService,
    private readonly logger: Logger,
    private readonly events: EventBus,
  ) {}

  /** Announced after every change, so views never poll. */
  public get changes(): Observable<StorageChange> {
    return this.changed
  }

  /** Folders the user currently has open. */
  public get roots(): readonly StorageRoot[] {
    return [...this.openRoots.values()]
  }

  /**
   * Opens a folder, asking the driver for one when the intent names none.
   *
   * @param intent - Folder to open, or a request to choose one.
   * @returns The opened root, or why it could not be opened.
   */
  public async openFolder(intent: OpenFolderIntent): Promise<Result<StorageRoot, StorageRefusal>> {
    return this.logger.measureAsync('storage.openFolder', async () => {
      const path = intent.path ?? (await this.chooseFolder())
      if (!path) {
        return err(new StorageRefusal('not-found', 'No folder was chosen.'))
      }
      const normalised = normalisePath(path)
      if (!(await this.driver.exists(normalised))) {
        return err(new StorageRefusal('not-found', 'That folder is no longer there.', normalised))
      }
      const root: StorageRoot = {
        id: uid('root'),
        label: intent.label ?? baseName(normalised),
        path: normalised,
        driver: this.driver.name,
      }
      this.openRoots.set(root.id, root)
      this.announce({ kind: 'root-opened', root })
      return ok(root)
    })
  }

  /**
   * Closes a folder, leaving its contents untouched.
   *
   * @param rootId - Root to close.
   */
  public closeFolder(rootId: string): void {
    if (this.openRoots.delete(rootId)) {
      this.announce({ kind: 'root-closed', rootId })
    }
  }

  /**
   * Lists the children of a folder.
   *
   * @param path - Folder to read.
   * @returns The children, folders first and each group by name.
   */
  public async children(path: string): Promise<readonly StorageNode[]> {
    const found = await this.logger.unsafeAsync(
      'storage.children',
      () => this.driver.list(normalisePath(path)),
      { fallback: [] as readonly StorageNode[], context: { path } },
    )
    return [...found].sort(byFolderThenName)
  }

  /**
   * Creates a file or a folder.
   *
   * @param intent - What the user asked for.
   * @returns The created node, or why it could not be created.
   */
  public async create(intent: CreateNodeIntent): Promise<Result<StorageNode, StorageRefusal>> {
    return this.logger.measureAsync('storage.create', async () => {
      // Planning asks the driver what is already there, so it fails for the
      // same reasons writing does — on a remote storage, more often.
      const plan = await this.attempt(
        'storage.create',
        () => this.nodes.planCreate(intent),
        intent.parentPath,
      )
      if (!plan.ok) {
        return err(plan.error)
      }
      if (!plan.value.ok) {
        return this.refuse(plan.value.error)
      }
      const node = plan.value.value
      const written = await this.attempt(
        'storage.create',
        () =>
          node.kind === 'folder'
            ? this.driver.createFolder(node.path)
            : this.driver.write(node.path, intent.contents ?? ''),
        node.path,
      )
      if (!written.ok) {
        return err(written.error)
      }
      this.announce({ kind: 'created', node })
      return ok(node)
    })
  }

  /**
   * Renames a node in place.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The renamed node, or why it could not be renamed.
   */
  public async rename(
    intent: RenameNodeIntent,
    kind: StorageNode['kind'],
  ): Promise<Result<StorageNode, StorageRefusal>> {
    return this.logger.measureAsync('storage.rename', async () => {
      const plan = await this.attempt(
        'storage.rename',
        () => this.nodes.planRename(intent, kind),
        intent.path,
      )
      if (!plan.ok) {
        return err(plan.error)
      }
      if (!plan.value.ok) {
        return this.refuse(plan.value.error)
      }
      const planned = plan.value
      const previousPath = normalisePath(intent.path)
      const moved = await this.attempt(
        'storage.rename',
        () => this.driver.move(previousPath, planned.value.path),
        previousPath,
      )
      if (!moved.ok) {
        return err(moved.error)
      }
      this.announce({ kind: 'renamed', node: planned.value, previousPath })
      return ok(planned.value)
    })
  }

  /**
   * Moves a node into another folder.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The moved node, or why it could not be moved.
   */
  public async move(
    intent: MoveNodeIntent,
    kind: StorageNode['kind'],
  ): Promise<Result<StorageNode, StorageRefusal>> {
    return this.logger.measureAsync('storage.move', async () => {
      const plan = await this.attempt(
        'storage.move',
        () => this.nodes.planMove(intent, kind),
        intent.path,
      )
      if (!plan.ok) {
        return err(plan.error)
      }
      if (!plan.value.ok) {
        return this.refuse(plan.value.error)
      }
      const planned = plan.value
      const previousPath = normalisePath(intent.path)
      const moved = await this.attempt(
        'storage.move',
        () => this.driver.move(previousPath, planned.value.path),
        previousPath,
      )
      if (!moved.ok) {
        return err(moved.error)
      }
      this.announce({ kind: 'moved', node: planned.value, previousPath })
      return ok(planned.value)
    })
  }

  /**
   * Removes a node.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The removed path, or why it could not be removed.
   */
  public async remove(
    intent: DeleteNodeIntent,
    kind: StorageNode['kind'],
  ): Promise<Result<string, StorageRefusal>> {
    return this.logger.measureAsync('storage.remove', async () => {
      if (!this.driver.capabilities.remove) {
        return this.refuse(new StorageRefusal('unsupported', 'This storage is read-only.'))
      }
      const path = normalisePath(intent.path)
      const present = await this.attempt('storage.remove', () => this.driver.exists(path), path)
      if (!present.ok) {
        return err(present.error)
      }
      if (!present.value) {
        return this.refuse(new StorageRefusal('not-found', 'That item is no longer there.', path))
      }
      const removed = await this.attempt(
        'storage.remove',
        () => this.driver.remove(path, kind, intent.recursive ?? kind === 'folder'),
        path,
      )
      if (!removed.ok) {
        return err(removed.error)
      }
      this.announce({ kind: 'removed', path })
      return ok(path)
    })
  }

  /**
   * Reads a file.
   *
   * @param path - File to read.
   * @returns The contents.
   */
  public read(path: string): Promise<string> {
    return this.driver.read(normalisePath(path))
  }

  /**
   * Writes a file.
   *
   * @param path - File to write.
   * @param contents - Text to store.
   */
  public write(path: string, contents: string): Promise<void> {
    return this.driver.write(normalisePath(path), contents)
  }

  /**
   * Tests whether a path exists.
   *
   * @param path - Path to test.
   * @returns True when something is there.
   */
  public exists(path: string): Promise<boolean> {
    return this.driver.exists(normalisePath(path))
  }

  /** Asks the driver to obtain a folder from the user, when it can. */
  private async chooseFolder(): Promise<string | null> {
    const browse = this.driver.browse?.bind(this.driver)
    if (!this.driver.capabilities.browse || !browse) {
      return null
    }
    return this.logger.unsafeAsync('storage.browse', browse, { fallback: null })
  }

  /**
   * Runs a driver operation, turning a failure into a refusal.
   *
   * The domain promises a `Result`, and a promise that rejects is not one: in
   * a React handler it becomes an unhandled rejection nobody sees. Whatever
   * the storage says went wrong reaches the user as words instead.
   */
  private async attempt<T>(
    operation: string,
    run: () => Promise<T>,
    path?: string,
  ): Promise<Result<T, StorageRefusal>> {
    try {
      return ok(await run())
    } catch (thrown) {
      const reason = thrown instanceof Error ? thrown.message : String(thrown)
      this.logger.error(`${operation} failed`, { ...(path ? { path } : {}), reason })
      return err(new StorageRefusal('failed', reason, path))
    }
  }

  /**
   * Publishes a change on both lanes.
   *
   * The observable is for whoever already holds this domain; the bus is for
   * everyone who should not have to — the graph and the index among them.
   */
  private announce(change: StorageChange): void {
    this.changed.emit(change)
    switch (change.kind) {
      case 'created':
        this.events.publish(Events.NodeCreated, { node: announced(change.node) })
        break
      case 'renamed':
      case 'moved':
        this.events.publish(Events.NodeMoved, {
          node: announced(change.node),
          previousPath: change.previousPath,
        })
        break
      case 'removed':
        this.events.publish(Events.NodeRemoved, { path: change.path })
        break
      case 'root-opened':
        this.events.publish(Events.RootOpened, {
          path: change.root.path,
          label: change.root.label,
        })
        break
      default:
        // A closed root concerns this session's window and nothing outside it.
        break
    }
  }

  /** Records a refusal and returns it as a failed result. */
  private refuse<T>(refusal: StorageRefusal): Result<T, StorageRefusal> {
    this.logger.warn('storage refused an intent', {
      reason: refusal.reason,
      ...(refusal.path === undefined ? {} : { path: refusal.path }),
    })
    return err(refusal)
  }
}

/** Reduces a node to what the bus publishes. */
function announced(node: StorageNode): { path: string; name: string; kind: 'file' | 'folder' } {
  return { path: node.path, name: node.name, kind: node.kind }
}

/** Orders a listing the way a file tree shows it. */
function byFolderThenName(left: StorageNode, right: StorageNode): number {
  if (left.kind !== right.kind) {
    return left.kind === 'folder' ? -1 : 1
  }
  return left.name.localeCompare(right.name)
}
