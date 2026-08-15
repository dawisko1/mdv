/**
 * Entry of the file tree shown on the left.
 */
export interface FileNode {
  /** Absolute path of the entry. */
  readonly path: string
  /** Base name of the entry. */
  readonly name: string
  /** True when the entry can hold children. */
  readonly directory: boolean
  /** Children, empty for files and for directories not yet expanded. */
  readonly children: readonly FileNode[]
}
