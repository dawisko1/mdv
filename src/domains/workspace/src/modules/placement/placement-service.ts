import { uid } from '@xmled/common'
import {
  splitForEdge,
  type Bounds,
  type MoveIntent,
  type OpenIntent,
  type Placement,
  type Point,
  type TabState,
} from '../../model'
import { moveTab, splitPanel, tabsOf } from '../../services/layout-operations'
import type { WorkspaceContext } from '../workspace-module'
import { resolvePlacement } from './placement-policy'

/**
 * Opening documents at a chosen place in the layout.
 *
 * The capability speaks of documents and panels only. Whatever produced the
 * intent — a drag gesture, a command, a keyboard shortcut — is the caller's
 * business, which is what keeps the workspace free of any drag and drop
 * library.
 */
export interface PlacementCapability {
  /**
   * Decides where a document dropped over a panel would land.
   *
   * @param panelId - Panel under the pointer.
   * @param bounds - Rectangle of that panel.
   * @param point - Position of the pointer.
   * @returns The placement a drop at that position would use.
   */
  placementAt(panelId: string, bounds: Bounds, point: Point): Placement

  /**
   * Opens a document at a placement.
   *
   * @param intent - Document and where it should land.
   * @returns The tab now showing the document, or `null` when the path holds
   * no document.
   */
  open(intent: OpenIntent): Promise<TabState | null>

  /**
   * Moves an open tab to a placement.
   *
   * @param intent - Tab and where it should land.
   * @returns The tab in its new panel, or `null` when it is no longer open.
   */
  move(intent: MoveIntent): TabState | null
}

/**
 * Default {@link PlacementCapability}.
 */
export class PlacementService implements PlacementCapability {
  /**
   * Creates the service.
   *
   * @param context - Internals of the workspace domain.
   */
  public constructor(private readonly context: WorkspaceContext) {}

  /** {@inheritDoc PlacementCapability.placementAt} */
  public placementAt(panelId: string, bounds: Bounds, point: Point): Placement {
    return resolvePlacement(
      panelId,
      bounds,
      point,
      this.context.store.snapshot.preferences.edgeThreshold,
    )
  }

  /** {@inheritDoc PlacementCapability.open} */
  public async open(intent: OpenIntent): Promise<TabState | null> {
    const panelId = this.prepare(intent.placement)
    const tab = await this.context.opener.open(intent.path, panelId, intent.reuseExisting ?? false)
    if (tab) {
      this.context.store.setActivePanel(panelId)
      this.context.touched()
    }
    return tab
  }

  /** {@inheritDoc PlacementCapability.move} */
  public move(intent: MoveIntent): TabState | null {
    const tab = tabsOf(this.context.store.snapshot.layout).find(
      (candidate) => candidate.id === intent.tabId,
    )
    if (!tab) {
      return null
    }
    const panelId = this.prepare(intent.placement)
    this.context.store.setLayout(moveTab(this.context.store.snapshot.layout, intent.tabId, panelId))
    this.context.store.setActivePanel(panelId)
    this.context.touched()
    return tab
  }

  /**
   * Makes the target panel exist, splitting when the placement asks for it.
   *
   * @returns Identifier of the panel that will receive the document.
   */
  private prepare(placement: Placement): string {
    if (placement.kind === 'panel') {
      return placement.panelId
    }
    const created = uid('panel')
    const { direction, position } = splitForEdge(placement.edge)
    this.context.store.setLayout(
      splitPanel(
        this.context.store.snapshot.layout,
        placement.panelId,
        direction,
        created,
        position,
      ),
    )
    return created
  }
}
