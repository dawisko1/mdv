import { useMemo, useState, type CSSProperties, type ReactElement } from 'react'
import { NotificationTokens } from '@xmled/notifications/abstractions'
import { StorageTokens, parentOf, type NodeKind } from '@xmled/storage/abstractions'
import { WorkspaceTokens, type FileNode } from '@xmled/workspace/abstractions'
import {
  ContextMenu,
  EmptyState,
  IconButton,
  PromptDialog,
  Surface,
  Toolbar,
  TreeView,
  type TreeItem,
} from '@xmled/ui'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import { useDocumentDrag } from '../dnd'
import { useNodeDragAndDrop } from '../dnd/use-node-drag'
import styles from './file-explorer.module.css'

/** What the explorer is currently asking the user for. */
type Prompt =
  | { readonly kind: 'create'; readonly parentPath: string; readonly nodeKind: NodeKind }
  | { readonly kind: 'rename'; readonly path: string; readonly name: string }

/** Where the context menu is open, and on what. */
interface MenuState {
  readonly at: { readonly x: number; readonly y: number }
  readonly path: string
  readonly isFolder: boolean
}

/**
 * File tree of the open workspace.
 *
 * Everything it offers — opening a folder, creating, renaming, moving,
 * deleting — is an intent handed to the storage domain. The tree knows what
 * the user pointed at; it never knows what a file system is.
 *
 * @returns The rendered sidebar.
 */
export function FileExplorer(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const storage = useService(StorageTokens.Facade)
  const notifications = useService(NotificationTokens.Centre)
  const state = useWorkspaceState()
  const items = useMemo(() => state.files.map(toTreeItem), [state.files])
  const documents = useMemo(() => collectFilePaths(state.files), [state.files])
  const folders = useMemo(() => collectFolderPaths(state.files), [state.files])
  const startDrag = useDocumentDrag()
  const nodes = useNodeDragAndDrop()

  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const refresh = async (): Promise<void> => {
    await workspace.refreshFiles()
  }

  const openFolder = async (): Promise<void> => {
    const opened = await storage.openFolder()
    if (opened.ok) {
      await workspace.boot(opened.value.path)
      notifications.success(`Opened ${opened.value.label}`, opened.value.path, STORAGE_CODE)
    } else if (opened.error.reason !== 'not-found') {
      // "not-found" here means the user closed the picker, which is not news.
      notifications.failure('Could not open that folder', opened.error.message, STORAGE_CODE)
    }
  }

  const submitPrompt = async (value: string): Promise<void> => {
    const outcome =
      prompt?.kind === 'create'
        ? await storage.create({
            parentPath: prompt.parentPath,
            name: value,
            kind: prompt.nodeKind,
            ...(prompt.nodeKind === 'file' ? { contents: newDocument(value) } : {}),
          })
        : prompt
          ? await storage.rename(
              { path: prompt.path, name: value },
              folders.has(prompt.path) ? 'folder' : 'file',
            )
          : null
    if (!outcome) {
      return
    }
    if (outcome.ok) {
      setPrompt(null)
      setProblem(null)
      await refresh()
    } else {
      setProblem(outcome.error.message)
    }
  }

  const remove = async (path: string): Promise<void> => {
    const outcome = await storage.remove({ path }, folders.has(path) ? 'folder' : 'file')
    if (outcome.ok) {
      await refresh()
    } else {
      notifications.failure('Could not delete that', outcome.error.message, STORAGE_CODE)
    }
  }

  const chooseFromMenu = (id: string): void => {
    const target = menu
    setMenu(null)
    if (!target) {
      return
    }
    const parentPath = target.isFolder ? target.path : parentOf(target.path)
    if (id === 'new-file' || id === 'new-folder') {
      setProblem(null)
      setPrompt({ kind: 'create', parentPath, nodeKind: id === 'new-file' ? 'file' : 'folder' })
    } else if (id === 'rename') {
      setProblem(null)
      setPrompt({ kind: 'rename', path: target.path, name: nameOf(target.path) })
    } else if (id === 'delete') {
      void remove(target.path)
    }
  }

  // The tree shows the root's *children*, so the root itself had no row and
  // nothing to drop onto: anything dragged into a folder could never come back
  // out. The empty space below the tree is that missing target.
  const rootDrop = nodes.propsFor({ path: state.root, kind: 'folder' })

  return (
    <Surface
      sunken
      className={styles.explorer}
      style={{ '--xm-file-tree-width': `${state.preferences.fileTreeWidth}px` } as CSSProperties}
    >
      <Toolbar
        title="Files"
        actions={
          <>
            {storage.capabilities.browse ? (
              <IconButton label="Open folder" onClick={() => void openFolder()}>
                🗀
              </IconButton>
            ) : null}
            {storage.capabilities.create ? (
              <>
                <IconButton
                  label="New file in the workspace root"
                  onClick={() => {
                    setProblem(null)
                    setPrompt({ kind: 'create', parentPath: state.root, nodeKind: 'file' })
                  }}
                >
                  ＋
                </IconButton>
                <IconButton
                  label="New folder in the workspace root"
                  onClick={() => {
                    setProblem(null)
                    setPrompt({ kind: 'create', parentPath: state.root, nodeKind: 'folder' })
                  }}
                >
                  🗀
                </IconButton>
              </>
            ) : null}
            <IconButton label="Refresh files" onClick={() => void refresh()}>
              ⟳
            </IconButton>
          </>
        }
      />
      <div
        className={`${styles.drop} ${nodes.over === state.root ? styles.dropTarget : ''}`}
        aria-label="Workspace root"
        {...rootDrop}
      >
        {items.length === 0 ? (
          <EmptyState
            title="Empty workspace"
            hint="Add an XML file to this folder to get started."
          />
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
              // A dragged file means two things at once, settled by where it is
              // released: opened when it lands on a panel, moved when it lands
              // on a folder. A folder can only be moved.
              if (documents.has(path)) {
                startDrag(path, event)
              }
              nodes.start({ path, kind: folders.has(path) ? 'folder' : 'file' }, event)
            }}
            itemProps={(item) => ({
              ...nodes.propsFor({ path: item.id, kind: folders.has(item.id) ? 'folder' : 'file' }),
              ...(nodes.over === item.id ? { 'data-drop-target': 'true' } : {}),
              onContextMenu: (event) => {
                event.preventDefault()
                setProblem(null)
                setMenu({
                  at: { x: event.clientX, y: event.clientY },
                  path: item.id,
                  isFolder: folders.has(item.id),
                })
              },
            })}
          />
        )}
      </div>
      {menu ? (
        <ContextMenu
          label="File actions"
          at={menu.at}
          items={[
            { id: 'new-file', label: 'New file…', disabled: !storage.capabilities.create },
            { id: 'new-folder', label: 'New folder…', disabled: !storage.capabilities.create },
            { id: 'rename', label: 'Rename…', disabled: !storage.capabilities.move },
            { id: 'delete', label: 'Delete', danger: true, disabled: !storage.capabilities.remove },
          ]}
          onChoose={chooseFromMenu}
          onClose={() => setMenu(null)}
        />
      ) : null}
      <PromptDialog
        open={prompt !== null}
        title={promptTitle(prompt)}
        label="Name"
        initialValue={prompt?.kind === 'rename' ? prompt.name : ''}
        confirmLabel={prompt?.kind === 'rename' ? 'Rename' : 'Create'}
        error={problem}
        onConfirm={(value) => void submitPrompt(value)}
        onClose={() => {
          setPrompt(null)
          setProblem(null)
        }}
      />
    </Surface>
  )
}

/** Identity reported with anything the storage domain refuses. */
const STORAGE_CODE = 'STORAGE'

/** Heading of the prompt, given what it is asking for. */
function promptTitle(prompt: Prompt | null): string {
  if (prompt?.kind === 'create') {
    return prompt.nodeKind === 'folder' ? 'New folder' : 'New file'
  }
  return 'Rename'
}

/** Contents a new document starts with, so it opens as valid XML. */
function newDocument(name: string): string {
  const root = name.replace(/\.xml$/i, '').replace(/[^A-Za-z0-9_-]/g, '-') || 'document'
  return `<${root}>\n</${root}>\n`
}

/** Last segment of a path. */
function nameOf(path: string): string {
  return path.split('/').pop() ?? path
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

/** Collects the paths that name a folder. */
function collectFolderPaths(nodes: readonly FileNode[]): ReadonlySet<string> {
  const paths = new Set<string>()
  const visit = (list: readonly FileNode[]): void => {
    for (const node of list) {
      if (node.directory) {
        paths.add(node.path)
        visit(node.children)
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
    draggable: true,
  }
}
