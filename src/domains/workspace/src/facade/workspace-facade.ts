// noinspection TypeScriptRedundantGenericType

import {
  debounce,
  Emitter,
  uid,
  type Debounced,
  type Disposer,
  type Observable,
  type Result,
} from '@mdv/common'
import type { Token } from '@mdv/ioc'
import type {
  CorrectionOutcome,
  DocumentGateway,
  DocumentSaved,
  OpenedDocument,
  RevealedDocument,
} from '../contracts'
import { CapabilityNotMountedError, type WorkspaceContext, type WorkspaceModule } from '../modules'
import { DocumentOpener } from '../services/document-opener'
import type {
  BufferState,
  Command,
  FileNode,
  PanelNode,
  Preferences,
  SessionSnapshot,
  TabMode,
  TabState,
  WorkspaceState,
} from '../model'
import { isViewTab } from '../model'
import { createPanel } from '../services/layout-operations'
import * as layout from '../services/layout-operations'
import type { CommandRegistry } from '../services/command-registry'
import type { FileTreeService } from '../services/file-tree-service'
import type { PreferenceService } from '../services/preference-service'
import type { SessionService } from '../services/session-service'
import type { WorkspaceStore } from '../services/workspace-store'

const SESSION_DEBOUNCE_MS = 500

/**
 * Marks a window move that is taking the reader somewhere, not following them.
 *
 * The difference decides what happens to the caret when the window already
 * covers the position: a search result or a problem has to land the caret on it,
 * and a scroll must leave it exactly where it was.
 */
const SENDING_THE_READER = true

/**
 * Single entry point of the workspace domain.
 *
 * Every workbench interaction — opening a file, splitting a panel, running a
 * command, saving the return point — goes through this facade, so the React
 * layer holds no application logic of its own.
 */
export class WorkspaceFacade {
  private readonly scheduleSessionSave: Debounced<[]>

  private readonly opener: DocumentOpener

  private readonly savedDocuments = new Emitter<DocumentSaved>()

  private readonly capabilities = new Map<Token<unknown>, unknown>()

  /**
   * Creates the facade.
   *
   * @param store - Cell holding the workbench state.
   * @param documents - Boundary towards the editing domain.
   * @param sessions - Return point service.
   * @param preferences - User settings service.
   * @param commands - Catalogue behind the command palette.
   * @param fileTree - Builder of the left sidebar tree.
   */
  public constructor(
    private readonly store: WorkspaceStore,
    private readonly documents: DocumentGateway,
    private readonly sessions: SessionService,
    private readonly preferences: PreferenceService,
    private readonly commands: CommandRegistry,
    private readonly fileTree: FileTreeService,
  ) {
    this.scheduleSessionSave = debounce(() => {
      void this.sessions.persist(this.store.snapshot)
    }, SESSION_DEBOUNCE_MS)
    this.opener = new DocumentOpener(store, documents)
  }

  /**
   * Mounts a capability into the workspace.
   *
   * The domain is broad enough that carrying every feature as a method would
   * turn this class into a god object, so features arrive as modules and are
   * resolved by token at runtime (ADR 015).
   *
   * @param module - Module contributing the capability.
   */
  public mount<T>(module: WorkspaceModule<T>): void {
    this.capabilities.set(module.capability, module.create(this.moduleContext()))
  }

  /**
   * Resolves a mounted capability.
   *
   * @param capability - Token the module published.
   * @returns The capability implementation.
   * @throws CapabilityNotMountedError when no module provides it.
   */
  public capability<T>(capability: Token<T>): T {
    if (!this.capabilities.has(capability)) {
      throw new CapabilityNotMountedError(capability)
    }
    return this.capabilities.get(capability) as T
  }

  /**
   * Tests whether a capability is available.
   *
   * @param capability - Token to look for.
   * @returns True when a module provides it.
   */
  public hasCapability(capability: Token<unknown>): boolean {
    return this.capabilities.has(capability)
  }

  /** Builds the internals handed to every module. */
  private moduleContext(): WorkspaceContext {
    return {
      store: this.store,
      opener: this.opener,
      saved: this.savedDocuments,
      touched: () => this.scheduleSessionSave(),
    }
  }

  /** Current workbench state. */
  public get state(): WorkspaceState {
    return this.store.snapshot
  }

  /** Stream of workbench state replacements. */
  public get changes(): Observable<WorkspaceState> {
    return this.store.changes
  }

  /**
   * Loads the settings, the file tree, and the previous session, and records
   * the folder as the one to reopen next time.
   *
   * @param root - Absolute path of the workspace to open.
   */
  public async boot(root: string): Promise<void> {
    this.store.update((state) => ({ ...state, root }))
    this.store.setPreferences(await this.preferences.load())
    this.store.setFiles(await this.fileTree.tree(root))
    const snapshot = await this.sessions.restore(root)
    if (snapshot) {
      await this.restore(snapshot)
    }
    this.store.setReady(true)
    // Recorded at once, not at the first edit: the folder just opened is the
    // one to come back to, even when nothing is opened in it before quitting.
    this.scheduleSessionSave()
  }

  /**
   * Opens a document, focusing the tab when it is already open.
   *
   * @param path - Absolute path of the document.
   * @param panelId - Panel receiving the tab, the active one by default.
   * @returns The opened tab, or `null` when the path holds no document.
   */
  public async openPath(path: string, panelId?: string): Promise<TabState | null> {
    const tab = await this.opener.open(path, panelId ?? this.state.activePanelId, true)
    if (!tab) {
      return null
    }
    this.activateTab(tab.id)
    this.scheduleSessionSave()
    return tab
  }

  /**
   * Opens a view as a tab, or brings the open one forward.
   *
   * A view is a tab with no document behind it. Making it one rather than a
   * panel of its own is what gives it dragging, splitting and closing for
   * free — the placement capability moves tabs, and this is a tab (ADR 030).
   *
   * @param view - Identifier the workbench renders by.
   * @param title - Title shown on the tab.
   * @returns The tab now showing the view.
   */
  public openView(view: string, title: string): TabState {
    const existing = layout.tabsOf(this.state.layout).find((tab) => tab.view === view)
    if (existing) {
      this.activateTab(existing.id)
      return existing
    }
    const tab: TabState = {
      id: uid('tab'),
      documentId: '',
      path: '',
      title,
      mode: 'editor',
      view,
    }
    this.store.setLayout(layout.addTab(this.state.layout, this.state.activePanelId, tab))
    this.scheduleSessionSave()
    return tab
  }

  /**
   * Closes a tab and forgets it's buffer when no other tab shows it.
   *
   * @param tabId - Tab to close.
   */
  public closeTab(tabId: string): void {
    const tab = layout.tabsOf(this.state.layout).find((item) => item.id === tabId)
    this.store.setLayout(layout.closeTab(this.state.layout, tabId))
    if (tab && !layout.tabOfDocument(this.state.layout, tab.documentId)) {
      this.store.dropBuffer(tab.documentId)
    }
    this.ensureActivePanel()
    this.scheduleSessionSave()
  }

  /**
   * Brings a tab to the front and focuses its panel.
   *
   * @param tabId - Tab to activate.
   */
  public activateTab(tabId: string): void {
    this.store.setLayout(layout.activateTab(this.state.layout, tabId))
    const panel = layout.panelOfTab(this.state.layout, tabId)
    if (panel) {
      this.store.setActivePanel(panel.id)
    }
    this.scheduleSessionSave()
  }

  /**
   * Switches a tab between the editor and the tree view.
   *
   * @param tabId - Tab to switch.
   * @param mode - Rendering mode to apply.
   */
  public setTabMode(tabId: string, mode: TabMode): void {
    this.store.setLayout(layout.updateTab(this.state.layout, tabId, { mode }))
    this.scheduleSessionSave()
  }

  /**
   * Splits a panel, as the Obsidian-style side-by-side editing does.
   *
   * @param direction - Direction the halves are laid out in.
   * @param panelId - Panel to split, the active one by default.
   * @returns Identifier of the created panel.
   */
  public splitPanel(direction: 'row' | 'column', panelId?: string): string {
    const created = uid('panel')
    this.store.setLayout(
      layout.splitPanel(this.state.layout, panelId ?? this.state.activePanelId, direction, created),
    )
    this.store.setActivePanel(created)
    this.scheduleSessionSave()
    return created
  }

  /**
   * Replaces the relative sizes of a split after a drag.
   *
   * @param splitId - Split that was resized.
   * @param sizes - New relative sizes.
   */
  public resizeSplit(splitId: string, sizes: readonly number[]): void {
    this.store.setLayout(layout.resizeSplit(this.state.layout, splitId, sizes))
    this.scheduleSessionSave()
  }

  /**
   * Reads the tab currently shown in the focused panel.
   *
   * @returns The active tab, or `null` when the panel is empty.
   */
  public activeTab(): TabState | null {
    const panel = layout
      .panelsOf(this.state.layout)
      .find((candidate) => candidate.id === this.state.activePanelId)
    return panel?.tabs.find((tab) => tab.id === panel.activeTabId) ?? null
  }

  /**
   * Moves the focus to a panel.
   *
   * @param panelId - Panel taking the focus.
   */
  public focusPanel(panelId: string): void {
    this.store.setActivePanel(panelId)
  }

  /**
   * Records an edit made in a tab.
   *
   * @param documentId - Document that changed.
   * @param content - New text.
   */
  public edit(documentId: string, content: string): void {
    this.store.patchBuffer(documentId, { content })
  }

  /**
   * Records the caret position, which the return point restores.
   *
   * @param documentId - Document the caret sits in.
   * @param caret - Caret offset.
   */
  public setCaret(documentId: string, caret: number): void {
    this.store.patchBuffer(documentId, { caret })
    this.scheduleSessionSave()
    void this.reveal(documentId, caret)
  }

  /**
   * Moves a partly-held document's window to cover a position.
   *
   * Called on every caret move and every scroll, because the gateway answers
   * without reading anything while the position is still inside what is held,
   * which is nearly always. A buffer with unsaved edits is left alone:
   * replacing its text with another part of the file would discard them
   * (ADR 034).
   *
   * A document held whole never moves, so a caller need not know which kind it
   * has — asking is always safe and usually free.
   *
   * @param documentId - Document being read.
   * @param at - Offset within the held text.
   */
  public async revealFraction(documentId: string, fraction: number): Promise<void> {
    const buffer = this.state.buffers[documentId]
    if (!buffer?.window) {
      return
    }
    await this.moveWindow(
      documentId,
      (document) =>
        this.documents.revealByte(
          document,
          Math.round(Math.min(1, Math.max(0, fraction)) * buffer.window!.totalBytes),
        ),
      SENDING_THE_READER,
    )
  }

  /**
   * Moves a partly-held document's window to a byte offset in the document.
   *
   * What a search result is: a position in the *file*, which for a windowed
   * document has no offset into the held text at all until the window has been
   * moved to cover it (ADR 034).
   *
   * @param documentId - Document being read.
   * @param byte - Byte offset in the whole document.
   */
  public async revealByte(documentId: string, byte: number): Promise<void> {
    const buffer = this.state.buffers[documentId]
    if (!buffer?.window) {
      return
    }
    await this.moveWindow(
      documentId,
      (document) => this.documents.revealByte(document, byte),
      SENDING_THE_READER,
    )
  }

  /**
   * Moves a partly-held document's window to cover a position.
   *
   * @param documentId - Document being read.
   * @param at - Offset within the held text.
   */
  public async reveal(documentId: string, at: number): Promise<void> {
    const buffer = this.state.buffers[documentId]
    const tab = layout.tabOfDocument(this.state.layout, documentId)
    if (!buffer?.window || !tab || buffer.content !== buffer.savedContent) {
      return
    }
    await this.moveWindow(documentId, (document) => this.documents.reveal(document, at))
  }

  /**
   * Runs one window move and adopts whatever came back.
   *
   * A buffer with unsaved edits is left alone: replacing its text with another
   * part of the file would discard them (ADR 034).
   *
   * @param documentId - Document being read.
   * @param move - How to ask for the new window.
   */
  private async moveWindow(
    documentId: string,
    move: (document: OpenedDocument) => Promise<RevealedDocument>,
    sending = false,
  ): Promise<void> {
    const buffer = this.state.buffers[documentId]
    const tab = layout.tabOfDocument(this.state.layout, documentId)
    if (!buffer?.window || !tab || buffer.content !== buffer.savedContent) {
      return
    }
    const revealed = await move({
      id: documentId,
      path: tab.path,
      title: tab.title,
      content: buffer.content,
      window: buffer.window,
    })
    const moved = revealed.document
    if (moved.window && moved.content !== buffer.content) {
      this.store.setBuffer(documentId, {
        content: moved.content,
        savedContent: moved.content,
        // The offset the gateway reports, not the one asked for: the text has
        // been replaced, so the offset that was asked about now points
        // somewhere else entirely.
        caret: revealed.at,
        window: moved.window,
      })
      return
    }
    // The window already covered the position, so nothing was read — but a
    // caller *sending* the reader somewhere still has to put them there. Only
    // for those: following the reader must never move the caret, or every
    // scroll would drag it along (ADR 040).
    if (sending) {
      this.store.patchBuffer(documentId, { caret: revealed.at })
    }
  }

  /**
   * Writes a document to storage, formatting it first when asked.
   *
   * @param documentId - Document to save.
   */
  public async save(documentId: string): Promise<void> {
    const tab = layout.tabOfDocument(this.state.layout, documentId)
    const buffer = this.state.buffers[documentId]
    if (!tab || !buffer) {
      return
    }
    // Formatting a document held in part would reindent the window against a
    // context it cannot see, so it is skipped until the whole is in hand.
    const content =
      this.state.preferences.formatOnSave && !buffer.window
        ? formatted(this.documents.format(buffer.content), buffer.content)
        : buffer.content
    await this.documents.save({
      id: documentId,
      path: tab.path,
      title: tab.title,
      content,
      // Handed back rather than dropped: without it the held window would be
      // written over the whole file (ADR 034).
      ...(buffer.window ? { window: buffer.window } : {}),
    })
    this.store.setBuffer(documentId, { ...buffer, content, savedContent: content })
    this.savedDocuments.emit({ documentId, path: tab.path, content })
  }

  /**
   * Fires each time a document is written to storage.
   *
   * Modules listen to this to reconcile the views of a document; consumers
   * outside the domain should watch {@link WorkspaceFacade.changes} instead.
   */
  public get saved(): Observable<DocumentSaved> {
    return this.savedDocuments
  }

  /**
   * Writes every modified document to storage.
   */
  public async saveAll(): Promise<void> {
    for (const [documentId, buffer] of Object.entries(this.state.buffers)) {
      if (buffer.content !== buffer.savedContent) {
        await this.save(documentId)
      }
    }
  }

  /**
   * Formats a document in place.
   *
   * @param documentId - Document to format.
   * @returns The formatted text, or the reason formatting was refused.
   */
  public format(documentId: string): Result<string, Error> | null {
    const buffer = this.state.buffers[documentId]
    if (!buffer) {
      return null
    }
    const result = this.documents.format(buffer.content)
    if (result.ok) {
      this.store.patchBuffer(documentId, { content: result.value })
    }
    return result
  }

  /**
   * Corrects a document in place.
   *
   * Every typo and every language mistake the editor can resolve on its own is
   * applied in one step; what is left needs the author.
   *
   * @param documentId - Document to correct.
   * @returns What the correction achieved, or `null` when the document is not
   * open.
   */
  public async fixAll(documentId: string): Promise<CorrectionOutcome | null> {
    const buffer = this.state.buffers[documentId]
    if (!buffer) {
      return null
    }
    // The same rule the loading strategy follows: how much of a document can be
    // worked on at once is decided by the document, not by the user (ADR 036).
    return buffer.window
      ? this.fixWholeFile(documentId, buffer)
      : this.fixHeldText(documentId, buffer)
  }

  /** Corrects the text in hand, which for an ordinary document is all of it. */
  private fixHeldText(documentId: string, buffer: BufferState): CorrectionOutcome {
    const outcome = this.documents.fixAll(documentId, buffer.content)
    if (outcome.applied > 0) {
      this.store.patchBuffer(documentId, { content: outcome.content })
    }
    return outcome
  }

  /**
   * Corrects a document too large to hold, then reloads what is on screen.
   *
   * Refused outright when the buffer has unsaved edits: the sweep writes to the
   * file, and the buffer would then be measured against a baseline that no
   * longer exists — which is how a window gets written over a whole file.
   */
  private async fixWholeFile(
    documentId: string,
    buffer: BufferState,
  ): Promise<CorrectionOutcome | null> {
    const tab = layout.tabOfDocument(this.state.layout, documentId)
    if (!tab || buffer.content !== buffer.savedContent) {
      return null
    }
    const outcome = await this.documents.fixAllInFile({
      id: documentId,
      path: tab.path,
      title: tab.title,
      content: buffer.content,
      ...(buffer.window ? { window: buffer.window } : {}),
    })
    // The held text is now stale in every direction: the sweep changed lengths
    // ahead of it and behind it. Re-read rather than patched.
    await this.moveWindow(documentId, (document) =>
      this.documents.revealByte(document, buffer.window?.start ?? 0),
    )
    return outcome
  }

  /**
   * Opens or closes the command palette.
   *
   * @param open - True to open the palette.
   */
  public setPaletteOpen(open: boolean): void {
    this.store.setPaletteOpen(open)
  }

  /**
   * Adds commands to the palette.
   *
   * @param commands - Commands to add.
   * @returns A handle removing them again.
   */
  public registerCommands(commands: readonly Command[]): Disposer {
    return this.commands.registerAll(commands)
  }

  /**
   * Filters the commands with the palette query.
   *
   * @param query - Text typed in the palette.
   * @returns The matching commands, the best first.
   */
  public searchCommands(query: string): readonly Command[] {
    return this.commands.search(query)
  }

  /**
   * Runs a command by identifier.
   *
   * @param id - Identifier of the command.
   */
  public async runCommand(id: string): Promise<void> {
    await this.commands.run(id)
  }

  /**
   * Applies a settings patch and stores it.
   *
   * @param patch - Fields to replace.
   */
  public async updatePreferences(patch: Partial<Preferences>): Promise<void> {
    this.store.setPreferences(await this.preferences.apply(this.state.preferences, patch))
  }

  /**
   * Rereads the file tree from storage.
   */
  public async refreshFiles(): Promise<void> {
    this.store.setFiles(await this.fileTree.tree(this.state.root))
  }

  /**
   * Flushes the return point, to be called before the window closes.
   */
  public async shutdown(): Promise<void> {
    this.scheduleSessionSave.cancel()
    await this.sessions.persist(this.state)
  }

  /** Reopens the documents of a snapshot, dropping the ones that vanished. */
  private async restore(snapshot: SessionSnapshot): Promise<void> {
    let restored: PanelNode = snapshot.layout
    for (const tab of layout.tabsOf(snapshot.layout)) {
      // A view has no document behind it, so there is nothing to reopen and
      // nothing to drop: it comes back exactly as it was. Asking storage for
      // its empty path resolved to the workspace root, which exists, and then
      // reading that root failed with EISDIR (ADR 030).
      if (isViewTab(tab)) {
        continue
      }
      const document = await this.documents.open(tab.path)
      if (!document) {
        restored = layout.closeTab(restored, tab.id)
        continue
      }
      this.store.setBuffer(document.id, {
        content: document.content,
        savedContent: document.content,
        caret: snapshot.carets[document.id] ?? 0,
      })
    }
    this.store.setLayout(restored)
    this.store.setActivePanel(snapshot.activePanelId)
    this.ensureActivePanel()
  }

  /** Points the focus at an existing panel after a layout change. */
  private ensureActivePanel(): void {
    const panels = layout.panelsOf(this.state.layout)
    if (!panels.some((panel) => panel.id === this.state.activePanelId)) {
      this.store.setActivePanel(panels[0]?.id ?? createPanel().id)
    }
  }
}

/** Reads a formatting result, keeping the original text when it failed. */
function formatted(result: Result<string, Error>, fallback: string): string {
  return result.ok ? result.value : fallback
}

/**
 * Builds the state an empty workbench starts from.
 *
 * @param root - Workspace root, empty until {@link WorkspaceFacade.boot} runs.
 * @param preferences - Settings to start with.
 * @returns The initial state.
 */
export function initialWorkspaceState(root: string, preferences: Preferences): WorkspaceState {
  const panel = createPanel('panel-root')
  return {
    root,
    layout: panel,
    activePanelId: panel.id,
    buffers: {},
    files: [] as readonly FileNode[],
    preferences,
    paletteOpen: false,
    ready: false,
  }
}
