import { eventType } from './event-type'

/**
 * A node of a storage, as announced.
 *
 * Structurally what the storage domain calls a `StorageNode`, restated here so
 * a subscriber does not have to import that domain to read the payload. The
 * bus is a meeting point, and a meeting point that drags a domain in with it
 * is not one.
 */
export interface AnnouncedNode {
  /** Address of the node inside its storage. */
  readonly path: string
  /** Last segment of the path. */
  readonly name: string
  /** Whether it holds bytes or other nodes. */
  readonly kind: 'file' | 'folder'
}

/**
 * Facts the product announces.
 *
 * One catalogue rather than one per package, because the point of an event is
 * that its publisher and its subscribers never meet: they need somewhere
 * neutral to agree, and a scattered set of declarations is how a bus becomes
 * impossible to follow.
 *
 * Every name is past tense. Anything imperative belongs in the container.
 */
export const Events = {
  /** A file or folder came into existence. */
  NodeCreated: eventType<{ readonly node: AnnouncedNode }>('storage.node.created'),
  /** A file or folder was renamed or moved; both carry the previous path. */
  NodeMoved: eventType<{ readonly node: AnnouncedNode; readonly previousPath: string }>(
    'storage.node.moved',
  ),
  /** A file or folder is gone. */
  NodeRemoved: eventType<{ readonly path: string }>('storage.node.removed'),
  /** A folder was opened as a workspace root. */
  RootOpened: eventType<{ readonly path: string; readonly label: string }>('storage.root.opened'),
  /**
   * Every index has finished taking a newly opened workspace into account.
   *
   * {@link Events.RootOpened} says a folder was chosen; this says the graph and
   * the vocabulary now describe it. Re-indexing is asynchronous and a publisher
   * never waits for its subscribers, so this is the only point at which the new
   * workspace is actually ready to be shown.
   */
  WorkspaceIndexed: eventType<{ readonly root: string }>('workspace.indexed'),
  /** A document was written to storage, with the text that reached it. */
  DocumentSaved: eventType<{
    readonly documentId: string
    readonly path: string
    readonly content: string
  }>('workspace.document.saved'),
  /**
   * The reference index finished taking a change into account.
   *
   * Distinct from the storage facts above on purpose: those say a file changed,
   * this says the answer to "does this reference resolve?" may have changed.
   * Indexing happens after the announcement that triggered it, so anything
   * re-deriving diagnostics has to wait for this one or it re-reads the index
   * it was already holding.
   */
  ReferencesIndexed: eventType<{ readonly indexed: number }>('links.references.indexed'),
  /**
   * The container finished installing every provider.
   *
   * Republished from the container's own observable, which exists because the
   * bus is built *from* the container and cannot announce its assembly. Anything
   * that only makes sense once the whole product is present — the agent reading
   * the capabilities it may use — waits for this.
   */
  ApplicationBooted: eventType<{
    readonly providers: readonly string[]
    readonly capabilities: readonly string[]
  }>('ioc.application.booted'),
  /** A domain offered an intent to whoever is looking for one. */
  CapabilityRegistered: eventType<{ readonly capability: string }>('ioc.capability.registered'),
  /** Something the user should be told, raised by anything, rendered by an edge. */
  MessageRaised: eventType<{
    readonly title: string
    readonly detail?: string
    readonly tone?: 'info' | 'success' | 'warning' | 'danger'
    readonly code?: string
  }>('ui.message.raised'),
} as const
