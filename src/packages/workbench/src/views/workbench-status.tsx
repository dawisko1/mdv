import { useMemo, type ReactElement } from 'react'
import { EditorTokens } from '@xmled/editor/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { StatusBar, type StatusItem } from '@xmled/ui'
import type { BackgroundTask } from '@xmled/tasks/abstractions'
import { useService } from '@xmled/workbench'
import { useWorkspaceState } from '@xmled/workbench'
import { useBackgroundTasks, useTaskNotifications } from '../hooks/use-background-tasks'

/**
 * Bottom strip reporting the state of the active document.
 *
 * @returns The rendered status bar.
 */
export function WorkbenchStatus(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const editor = useService(EditorTokens.Facade)
  const state = useWorkspaceState()
  const running = useBackgroundTasks()
  useTaskNotifications()
  const tab = workspace.activeTab()
  const buffer = tab ? state.buffers[tab.documentId] : undefined

  const busy = useMemo<StatusItem[]>(() => running.filter(isBusy).map(reading), [running])

  const items = useMemo<StatusItem[]>(() => {
    if (!tab || !buffer) {
      return [{ id: 'idle', label: 'No document open' }]
    }
    const diagnostics = editor.diagnose(tab.documentId, buffer.content)
    const errors = diagnostics.filter((item) => item.severity === 'error').length
    const warnings = diagnostics.filter((item) => item.severity === 'warning').length
    return [
      { id: 'path', label: tab.path },
      { id: 'dirty', label: buffer.content === buffer.savedContent ? 'Saved' : 'Modified' },
      {
        id: 'errors',
        label: `${errors} error${errors === 1 ? '' : 's'}`,
        tone: errors > 0 ? 'error' : 'neutral',
        alignEnd: true,
      },
      {
        id: 'warnings',
        label: `${warnings} language hint${warnings === 1 ? '' : 's'}`,
        tone: warnings > 0 ? 'warning' : 'neutral',
      },
    ]
  }, [tab, buffer, editor])

  // Appended rather than replacing anything: work happening in the background
  // is background, and pushing the document's own state off the bar to say so
  // would make the quieter thing the louder one (ADR 036).
  return <StatusBar items={[...items, ...busy]} />
}

/** Whether a task is still worth a line on the bar. */
function isBusy(task: BackgroundTask): boolean {
  return task.status === 'running'
}

/**
 * States one running task as a reading on the bar.
 *
 * The percentage is dropped when the work cannot say how far it has got, rather
 * than shown as zero: a bar stuck at nothing reads as broken, and "working" is
 * the honest report.
 *
 * @param task - Work in progress.
 * @returns The reading to show.
 */
function reading(task: BackgroundTask): StatusItem {
  const percent = task.progress === undefined ? '' : ` ${Math.round(task.progress * 100)}%`
  return { id: task.id, label: `${task.title}…${percent}`, alignEnd: true }
}
