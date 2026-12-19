import { type ReactElement } from 'react'
import { WorkspaceTokens, isDirty, type PanelLeaf } from '@mdv/workspace/abstractions'
import { EmptyState, IconButton, Surface, TabBar } from '@mdv/ui'
import { useService } from '@mdv/workbench'
import { useWorkspaceState } from '@mdv/workbench'
import { DropIndicator } from '@mdv/workbench'
import { useDocumentDrop } from '@mdv/workbench'
import { useTabDrag } from '@mdv/workbench'
import { EditorSurface } from './editor-surface'
import { GraphView } from './graph-view'
import { OutlineView } from './outline-view'
import { PreviewView } from './preview-view'
import { DocumentMetricsView, METRICS_VIEW } from './document-metrics'
import { ProblemsView, PROBLEMS_VIEW } from './problems-view'
import { SearchView } from './search-view'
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
          // A view has no document to format, correct or outline; only the
          // panel controls apply to it.
          active && !active.view ? (
            <>
              <IconButton
                label={active.mode === 'preview' ? 'Show source' : 'Show preview'}
                active={active.mode === 'preview'}
                onClick={() =>
                  workspace.setTabMode(active.id, active.mode === 'preview' ? 'editor' : 'preview')
                }
              >
                ◉
              </IconButton>
              <IconButton
                label={active.mode === 'outline' ? 'Show source' : 'Show outline'}
                active={active.mode === 'outline'}
                onClick={() =>
                  workspace.setTabMode(active.id, active.mode === 'outline' ? 'editor' : 'outline')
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
            </>
          ) : null
        }
        panelActions={
          <>
            <IconButton label="Split right" onClick={() => workspace.splitPanel('row', panel.id)}>
              ⫿
            </IconButton>
            <IconButton label="Split down" onClick={() => workspace.splitPanel('column', panel.id)}>
              ⫽
            </IconButton>
          </>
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

/** Chooses what the active tab shows. */
function renderTab(
  mode: PanelLeaf['tabs'][number]['mode'],
  tab: PanelLeaf['tabs'][number],
): ReactElement {
  if (tab.view === 'graph') {
    return <GraphView />
  }
  if (tab.view === 'search') {
    return <SearchView />
  }
  if (tab.view === PROBLEMS_VIEW) {
    return <ProblemsView />
  }
  if (tab.view === METRICS_VIEW) {
    return <DocumentMetricsView />
  }
  if (mode === 'preview') {
    return <PreviewView tab={tab} />
  }
  return mode === 'editor' ? <EditorSurface tab={tab} /> : <OutlineView tab={tab} />
}

/** Reports whether a buffer holds unsaved edits, tolerating a missing one. */
function isBufferDirty(
  buffer: { content: string; savedContent: string; caret: number } | undefined,
): boolean {
  return buffer ? isDirty(buffer) : false
}
