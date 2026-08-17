// noinspection TypeScriptRedundantGenericType

import type { Result } from '@xmled/common'
import type { EditorDocument, EditorFacade } from '@xmled/editor'
import type {
  CorrectionOutcome,
  DocumentGateway,
  OpenedDocument,
  RevealedDocument,
} from '@xmled/workspace'

/**
 * Connects the workspace to the editing domain.
 *
 * Neither domain knows the other: the workspace declares the narrow interface
 * it needs, the editor exposes a facade, and this adapter — owned by the
 * configuration layer, which is allowed to know both — joins them.
 */
export class EditorDocumentGateway implements DocumentGateway {
  /**
   * Creates the adapter.
   *
   * @param editor - Facade of the editing domain.
   */
  public constructor(private readonly editor: EditorFacade) {}

  /** {@inheritDoc @xmled/workspace#DocumentGateway.open} */
  public async open(path: string): Promise<OpenedDocument | null> {
    const document = await this.editor.open(path)
    return document ? toWorkspace(document) : null
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.reveal} */
  public async reveal(document: OpenedDocument, at: number): Promise<RevealedDocument> {
    const revealed = await this.editor.revealAt(toEditor(document), at)
    return { document: toWorkspace(revealed.document), at: revealed.at }
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.revealByte} */
  public async revealByte(document: OpenedDocument, at: number): Promise<RevealedDocument> {
    const revealed = await this.editor.revealAtByte(toEditor(document), at)
    return { document: toWorkspace(revealed.document), at: revealed.at }
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.save} */
  public async save(document: OpenedDocument): Promise<void> {
    await this.editor.save(toEditor(document))
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.format} */
  public format(source: string): Result<string, Error> {
    return this.editor.format(source)
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.fixAll} */
  /** {@inheritDoc @xmled/workspace#DocumentGateway.fixAllInFile} */
  public async fixAllInFile(document: OpenedDocument): Promise<CorrectionOutcome> {
    const sweep = await this.editor.fixAllInFile(
      document.id,
      document.path,
      document.window?.totalBytes ?? 0,
    )
    // The text is deliberately the one that went in: the sweep wrote to the
    // file, and what the buffer should now show is whatever the window reads
    // back — not a string this adapter could assemble (ADR 036).
    return { content: document.content, applied: sweep.applied, unfixable: sweep.unfixable }
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.fixAll} */
  public fixAll(documentId: string, source: string): CorrectionOutcome {
    const outcome = this.editor.fixAll(documentId, source)
    return {
      content: outcome.content,
      applied: outcome.applied.length,
      unfixable: outcome.unfixable,
    }
  }
}

/**
 * States an editor document in the workspace's vocabulary.
 *
 * The window is carried across rather than dropped: the workspace hands it back
 * on a save, and without it the held text would be written over the whole file
 * (ADR 034). Its `text` is not carried, because that is `content`.
 */
function toWorkspace(document: EditorDocument): OpenedDocument {
  return {
    id: document.id,
    path: document.path,
    title: document.title,
    content: document.content,
    ...(document.window
      ? {
          window: {
            start: document.window.start,
            end: document.window.end,
            totalBytes: document.window.totalBytes,
            // Carried across rather than recomputed: which line a byte offset
            // falls on costs a count, and the editing domain has already paid
            // for it (ADR 036).
            ...(document.window.firstLine === undefined
              ? {}
              : { firstLine: document.window.firstLine }),
          },
        }
      : {}),
  }
}

/**
 * States a workspace document in the editor's vocabulary.
 *
 * The slice says *where* the held text came from and nothing about what it
 * said: the text as it was read is the editor's own baseline, remembered by
 * whoever did the reading. Carrying a copy back would double the memory the
 * windowing exists to save, and a stale copy would measure an edit against
 * itself and save nothing (ADR 034).
 */
function toEditor(document: OpenedDocument): EditorDocument {
  return {
    id: document.id,
    path: document.path,
    title: document.title,
    content: document.content,
    version: 0,
    dirty: true,
    ...(document.window ? { window: document.window } : {}),
  }
}
