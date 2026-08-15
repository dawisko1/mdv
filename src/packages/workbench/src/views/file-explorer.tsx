import { useMemo, type ReactElement } from 'react'
import { WorkspaceTokens, type FileNode } from '@xmled/workspace'
import { EmptyState, IconButton, Surface, Toolbar, TreeView, type TreeItem } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import { useDocumentDrag } from '../dnd'
import styles from './file-explorer.module.css'

/**
 * File tree of the open workspace.
 *
 * @returns The rendered sidebar.
 */
export function FileExplorer(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const items = useMemo(() => state.files.map(toTreeItem), [state.files])
  const documents = useMemo(() => collectFilePaths(state.files), [state.files])
  const startDrag = useDocumentDrag()

  return (
    <Surface sunken className={styles.explorer}>
      <Toolbar
        title="Files"
        actions={
          <IconButton label="Refresh files" onClick={() => void workspace.refreshFiles()}>
            ⟳
          </IconButton>
        }
      />
      {items.length === 0 ? (
        <EmptyState title="Empty workspace" hint="Add an XML file to this folder to get started." />
      ) : (
        <TreeView
          label="Workspace files"
          items={items}
          defaultExpanded={items.filter((item) => item.children?.length).map((item) => item.id)}
          onSelect={(path) => {
            if (documents.has(path)) {
              void workspace.openPath(path)
            }
          }}
          onItemDragStart={(path, event) => {
            if (documents.has(path)) {
              startDrag(path, event)
            }
          }}
        />
      )}
    </Surface>
  )
}

/**
 * Collects the paths that name a document.
 *
 * Activating a directory only expands it; opening is reserved for files, so
 * the workspace is never asked to read a folder.
 */
function collectFilePaths(nodes: readonly FileNode[]): ReadonlySet<string> {
  const paths = new Set<string>()
  const visit = (list: readonly FileNode[]): void => {
    for (const node of list) {
      if (node.directory) {
        visit(node.children)
      } else {
        paths.add(node.path)
      }
    }
  }
  visit(nodes)
  return paths
}

/** Maps a workspace file node onto a tree row. */
function toTreeItem(node: FileNode): TreeItem {
  return {
    id: node.path,
    label: node.name,
    children: node.children.map(toTreeItem),
    expandable: node.directory,
    draggable: !node.directory,
  }
}
