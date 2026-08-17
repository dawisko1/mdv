import { uid } from '@xmled/common'
import type { DocumentGateway, OpenedDocument } from '../contracts'
import type { TabState } from '../model'
import { addTab, tabsOf } from './layout-operations'
import type { WorkspaceStore } from './workspace-store'

/**
 * Puts a document into a panel.
 *
 * Both the plain "open this file" path and the placement module need exactly
 * this operation, so it lives once here rather than being reimplemented on
 * either side.
 */
export class DocumentOpener {
  /**
   * Creates the opener.
   *
   * @param store - Cell holding the workbench state.
   * @param documents - Boundary towards the editing domain.
   */
  public constructor(
    private readonly store: WorkspaceStore,
    private readonly documents: DocumentGateway,
  ) {}

  /**
   * Opens a document into a panel.
   *
   * @param path - Absolute path of the document.
   * @param panelId - Panel receiving the tab.
   * @param reuseExisting - True to focus an open tab instead of adding one.
   * @returns The tab now shows the document, or `null` when the path holds
   * no document.
   */
  public async open(
    path: string,
    panelId: string,
    reuseExisting: boolean,
  ): Promise<TabState | null> {
    const existing = reuseExisting ? this.tabFor(path) : undefined
    if (existing) {
      return existing
    }
    const document = await this.documents.open(path)
    if (!document) {
      return null
    }
    const tab: TabState = {
      id: uid('tab'),
      documentId: document.id,
      path: document.path,
      title: document.title,
      mode: 'editor',
    }
    this.rememberBuffer(document.id, document)
    this.store.setLayout(addTab(this.store.snapshot.layout, panelId, tab))
    return tab
  }

  /** Finds an open tab showing a path. */
  private tabFor(path: string): TabState | undefined {
    return tabsOf(this.store.snapshot.layout).find((tab) => tab.path === path)
  }

  /**
   * Stores the buffer of a document, leaving an existing one untouched.
   *
   * Tabs share one buffer per document, which is what keeps two views of the
   * same file from diverging: there is only ever one text to disagree about.
   */
  private rememberBuffer(documentId: string, document: OpenedDocument): void {
    if (this.store.snapshot.buffers[documentId]) {
      return
    }
    this.store.setBuffer(documentId, {
      content: document.content,
      savedContent: document.content,
      caret: 0,
      ...(document.window ? { window: document.window } : {}),
    })
  }
}
