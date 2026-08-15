import { Emitter, type Disposer, type Observable } from '@xmled/common'
import type { DocumentSaved } from '../../contracts'
import type { TabState } from '../../model'
import { tabsOf } from '../../services/layout-operations'
import type { WorkspaceContext } from '../workspace-module'

/**
 * Published once every view of a document has been brought to the stored text.
 */
export interface DocumentSynced {
  /** Document that was saved. */
  readonly documentId: string
  /** Revision after the save, incremented on every writing. */
  readonly revision: number
  /** Tabs showing that document at the moment of the save. */
  readonly tabs: readonly TabState[]
}

/**
 * Keeps every view of one document consistent.
 *
 * A document may be open in several tabs at once. Tabs share a single buffer,
 * so two editors can never hold different text; this capability closes the
 * remaining gap, where saving changes what is stored — formatting on save, for
 * instance — and every open editor must adopt the written text rather than the
 * text that was submitted.
 *
 * Reconciliation is synchronous with the save: by the time `save` resolves,
 * every tab already shows the stored document, so no window exists in which
 * two editors disagree.
 */
export interface DocumentSyncCapability {
  /** Fires after a document has been written and its views reconciled. */
  readonly changes: Observable<DocumentSynced>

  /**
   * Reads the revision of a document.
   *
   * @param documentId - Document to inspect.
   * @returns How many times it has been saved this session.
   */
  revisionOf(documentId: string): number

  /**
   * Lists the tabs currently showing a document.
   *
   * @param documentId - Document to inspect.
   * @returns Every tab bound to it, across all panels.
   */
  tabsShowing(documentId: string): readonly TabState[]
}

/**
 * Default {@link DocumentSyncCapability}.
 */
export class DocumentSyncService implements DocumentSyncCapability {
  private readonly synced = new Emitter<DocumentSynced>()

  private readonly revisions = new Map<string, number>()

  private readonly stopListening: Disposer

  /**
   * Creates the service and starts watching for saves.
   *
   * @param context - Internals of the workspace domain.
   */
  public constructor(private readonly context: WorkspaceContext) {
    this.stopListening = context.saved.subscribe((event) => this.reconcile(event))
  }

  /** {@inheritDoc DocumentSyncCapability.changes} */
  public get changes(): Observable<DocumentSynced> {
    return this.synced
  }

  /** {@inheritDoc DocumentSyncCapability.revisionOf} */
  public revisionOf(documentId: string): number {
    return this.revisions.get(documentId) ?? 0
  }

  /** {@inheritDoc DocumentSyncCapability.tabsShowing} */
  public tabsShowing(documentId: string): readonly TabState[] {
    return tabsOf(this.context.store.snapshot.layout).filter((tab) => tab.documentId === documentId)
  }

  /**
   * Releases the subscription.
   */
  public dispose(): void {
    this.stopListening()
  }

  /**
   * Aligns the shared buffer with what was written, then announces it.
   *
   * Every tab reads that one buffer, so a single patch refreshes all of them.
   */
  private reconcile(event: DocumentSaved): void {
    this.context.store.patchBuffer(event.documentId, {
      content: event.content,
      savedContent: event.content,
    })
    const revision = this.revisionOf(event.documentId) + 1
    this.revisions.set(event.documentId, revision)
    this.synced.emit({
      documentId: event.documentId,
      revision,
      tabs: this.tabsShowing(event.documentId),
    })
  }
}
