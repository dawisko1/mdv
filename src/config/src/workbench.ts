import { notificationEdges, type NotificationEdge } from '@xmled/notifications'
import { DEFAULT_EDGE_THRESHOLD } from '@xmled/workspace'
import { defineConfig } from './define-config'
import { env, envNumber } from './env'

/**
 * How the workbench behaves while documents are being moved around it.
 */
export interface WorkbenchConfig {
  /**
   * Distance in pixels from a panel's border within which a drop splits the
   * panel instead of adding a tab to it. Wider suits a touchpad and a large
   * display; narrower suits a mouse and a dense layout.
   */
  readonly edgeThreshold: number
  /**
   * Corner notifications gather in, until the user chooses another. One of
   * `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center` or
   * `bottom-right`.
   */
  readonly notificationEdge: NotificationEdge
}

/**
 * Workbench settings, read from the environment on access (ADR 018).
 */
export const workbenchConfig: WorkbenchConfig = defineConfig<WorkbenchConfig>({
  edgeThreshold: () => envNumber('WORKBENCH_EDGE_THRESHOLD', DEFAULT_EDGE_THRESHOLD),
  notificationEdge: () => readEdge(env('NOTIFY_EDGE', 'bottom-right')),
})

/** Accepts a configured edge, falling back rather than failing on a typo. */
function readEdge(value: string): NotificationEdge {
  const found = notificationEdges.find((edge) => edge === value)
  return found ?? 'bottom-right'
}
