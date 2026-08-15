import type { FileSystemPort } from '@xmled/common'
import type { FileNode } from '../model'

const HIDDEN = /^(\.|node_modules$|dist$|out$)/
const MAX_DEPTH = 6

/**
 * Builds the tree shown in the left sidebar.
 */
export class FileTreeService {
  /**
   * Creates the service.
   *
   * @param files - Storage boundary used to walk the workspace.
   */
  public constructor(private readonly files: FileSystemPort) {}

  /**
   * Reads the tree below a directory.
   *
   * @param root - Absolute path of the directory.
   * @param depth - Remaining levels to descend into.
   * @returns The children of the directory, directories first.
   */
  public async tree(root: string, depth = MAX_DEPTH): Promise<readonly FileNode[]> {
    if (depth <= 0) {
      return []
    }
    const entries = await this.files.list(root)
    const visible = entries.filter((entry) => !HIDDEN.test(entry.name))
    const nodes = await Promise.all(
      visible.map(async (entry) => ({
        path: entry.path,
        name: entry.name,
        directory: entry.directory,
        children: entry.directory ? await this.tree(entry.path, depth - 1) : [],
      })),
    )
    return nodes.sort(compareEntries)
  }
}

/** Orders directories before files, then alphabetically. */
function compareEntries(left: FileNode, right: FileNode): number {
  if (left.directory !== right.directory) {
    return left.directory ? -1 : 1
  }
  return left.name.localeCompare(right.name)
}
