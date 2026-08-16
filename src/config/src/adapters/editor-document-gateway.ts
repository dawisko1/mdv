// noinspection TypeScriptRedundantGenericType

import type { Result } from '@xmled/common'
import type { EditorFacade } from '@xmled/editor'
import type { CorrectionOutcome, DocumentGateway, OpenedDocument } from '@xmled/workspace'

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
    return document
      ? { id: document.id, path: document.path, title: document.title, content: document.content }
      : null
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.save} */
  public async save(document: OpenedDocument): Promise<void> {
    await this.editor.save({ ...document, version: 0, dirty: true })
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.format} */
  public format(source: string): Result<string, Error> {
    return this.editor.format(source)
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
