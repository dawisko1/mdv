import { type ReactElement } from 'react'
import { WorkspaceTokens, isDirty, type PanelLeaf } from '@xmled/workspace/abstractions'
import { EmptyState, IconButton, Surface, TabBar } from '@xmled/ui'
import { useService } from '@xmled/workbench'
import { useWorkspaceState } from '@xmled/workbench'
import { DropIndicator } from '@xmled/workbench'
import { useDocumentDrop } from '@xmled/workbench'
import { useTabDrag } from '@xmled/workbench'
import { EditorSurface } from './editor-surface'
import { OutlineView } from './outline-view'
import styles from './editor-panel.module.css'

/**
 * Props of {@link EditorPanel}.
 */
export interface EditorPanelProps {
  /** Panel to render. */
  readonly panel: PanelLeaf
}

/**
 * One panel of the workbench: a tab bar over an editor or a tree view.
 *
 * @param props - Panel props.
 * @returns The rendered panel.
 */
export function EditorPanel({ panel }: EditorPanelProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const active = panel.tabs.find((tab) => tab.id === panel.activeTabId) ?? null
  const focused = state.activePanelId === panel.id
  const { dropProps, preview } = useDocumentDrop(panel.id)
  const tabDragProps = useTabDrag()

  return (
    <Surface
      className={`${styles.panel} ${focused ? styles.focused : ''}`}
      onFocusCapture={() => workspace.focusPanel(panel.id)}
      onMouseDown={() => workspace.focusPanel(panel.id)}
      data-panel-id={panel.id}
      {...dropProps}
    >
      <DropIndicator placement={preview} />
      <TabBar
        items={panel.tabs.map((tab) => ({
          id: tab.id,
          title: tab.title,
          hint: tab.path,
          dirty: isBufferDirty(state.buffers[tab.documentId]),
        }))}
        activeId={panel.activeTabId}
        onSelect={(id) => workspace.activateTab(id)}
        onClose={(id) => workspace.closeTab(id)}
        tabProps={(item) => tabDragProps(item.id)}
        actions={
          active ? (
            <>
              <IconButton
                label={active.mode === 'editor' ? 'Show document tree' : 'Show editor'}
                active={active.mode === 'outline'}
                onClick={() =>
                  workspace.setTabMode(active.id, active.mode === 'editor' ? 'outline' : 'editor')
                }
              >
                ☰
              </IconButton>
              <IconButton
                label="Format document"
                onClick={() => workspace.format(active.documentId)}
              >
                ⌁
              </IconButton>
              <IconButton
                label="Fix all typos and warnings"
                onClick={() => workspace.fixAll(active.documentId)}
              >
                ✓
              </IconButton>
              <IconButton label="Split right" onClick={() => workspace.splitPanel('row', panel.id)}>
                ⫿
              </IconButton>
              <IconButton
                label="Split down"
                onClick={() => workspace.splitPanel('column', panel.id)}
              >
                ⫽
              </IconButton>
            </>
          ) : null
        }
      />
      {active ? (
        renderTab(active.mode, active)
      ) : (
        <EmptyState
          title="No document open"
          hint="Pick a file on the left, or press Ctrl+P to search the commands."
        />
      )}
    </Surface>
  )
}

/** Chooses the view of the active tab. */
function renderTab(mode: 'editor' | 'outline', tab: PanelLeaf['tabs'][number]): ReactElement {
  return mode === 'editor' ? <EditorSurface tab={tab} /> : <OutlineView tab={tab} />
}

/** Reports whether a buffer holds unsaved edits, tolerating a missing one. */
function isBufferDirty(
  buffer: { content: string; savedContent: string; caret: number } | undefined,
): boolean {
  return buffer ? isDirty(buffer) : false
}
