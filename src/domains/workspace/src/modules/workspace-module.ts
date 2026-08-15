import type { Observable } from '@xmled/common'
import type { Token } from '@xmled/ioc'
import type { DocumentSaved } from '../contracts'
import type { DocumentOpener } from '../services/document-opener'
import type { WorkspaceStore } from '../services/workspace-store'

/**
 * Internals a module may use.
 *
 * A module is part of the workspace domain, so it may couple tightly to these
 * — that is the point of the boundary. What it may **not** do is reach into
 * another domain, which is why nothing host-shaped appears here.
 */
export interface WorkspaceContext {
  /** Cell holding the workbench state. */
  readonly store: WorkspaceStore
  /** Shared "open a document into a panel" operation. */
  readonly opener: DocumentOpener
  /** Fires each time a document is written, carrying the stored text. */
  readonly saved: Observable<DocumentSaved>
  /** Asks the workspace to persist its return point. */
  readonly touched: () => void
}

/**
 * A capability mounted into the workspace at boot.
 *
 * The workspace domain owns a lot of ground — tabs, panels, commands,
 * preferences, the return point — and a single facade carrying every one of
 * them becomes a god object. A module packages one capability and registers it
 * at runtime, so the facade grows a mounting mechanism rather than a method
 * per feature.
 *
 * @typeParam T - Contract the capability publications.
 */
export interface WorkspaceModule<T> {
  /** Diagnostic name of the module. */
  readonly name: string
  /** Token consumers resolve the capability by. */
  readonly capability: Token<T>

  /**
   * Builds the capability.
   *
   * @param context - Internals the module is allowed to use.
   * @returns The implementation published under {@link WorkspaceModule.capability}.
   */
  create(context: WorkspaceContext): T
}

/**
 * Raised when a capability is used before its module was mounted.
 */
export class CapabilityNotMountedError extends Error {
  /**
   * Creates the error.
   *
   * @param capability - Token that could not be resolved.
   */
  public constructor(capability: Token<unknown>) {
    super(
      `No workspace module provides ${capability.description ?? 'this capability'}. ` +
        'Mount it in the workspace service provider.',
    )
    this.name = 'CapabilityNotMountedError'
  }
}
