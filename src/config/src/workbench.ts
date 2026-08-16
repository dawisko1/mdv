import { DEFAULT_EDGE_THRESHOLD } from '@xmled/workspace'
import { defineConfig } from './define-config'
import { envNumber } from './env'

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
}

/**
 * Workbench settings, read from the environment on access (ADR 018).
 */
export const workbenchConfig: WorkbenchConfig = defineConfig<WorkbenchConfig>({
  edgeThreshold: () => envNumber('WORKBENCH_EDGE_THRESHOLD', DEFAULT_EDGE_THRESHOLD),
})
