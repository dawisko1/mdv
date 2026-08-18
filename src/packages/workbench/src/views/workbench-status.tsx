import { useMemo, type ReactElement } from 'react'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { StatusBar, type StatusItem } from '@xmled/ui'
import type { DocumentProblems } from '@xmled/editor/abstractions'
import type { BackgroundTask } from '@xmled/tasks/abstractions'
import { useService } from '@xmled/workbench'
import { useWorkspaceState } from '@xmled/workbench'
import { useBackgroundTasks, useTaskNotifications } from '../hooks/use-background-tasks'
import { useDocumentInFocus } from '../hooks/use-document-in-focus'
import { useDocumentMetrics, useDocumentProblems } from '../hooks/use-document-metrics'
import { METRICS_VIEW, metricsDetail, metricsSummary } from './document-metrics'
import { PROBLEMS_VIEW } from './problems-view'

/**
 * Bottom strip reporting the state of the active document.
 *
 * @returns The rendered status bar.
 */
export function WorkbenchStatus(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const running = useBackgroundTasks()
  useTaskNotifications()
  // Not the active tab: the readings open views as tabs of their own, and a
  // status bar that goes blank the moment you follow one of its own links is
  // reporting on itself (ADR 038).
  const tab = useDocumentInFocus()
  const buffer = tab ? state.buffers[tab.documentId] : undefined
  // Never measured off the buffer: for a windowed document that is the
  // viewport, and `22 w` about a two-gigabyte file is a true statement about
  // the wrong thing (ADR 039).
  const metrics = useDocumentMetrics(tab?.path ?? '', buffer?.content ?? '', buffer?.window)
  const problems = useDocumentProblems(
    tab?.documentId ?? '',
    tab?.path ?? '',
    buffer?.content ?? '',
    buffer?.window,
  )

  const busy = useMemo<StatusItem[]>(() => running.filter(isBusy).map(reading), [running])

  const items = useMemo<StatusItem[]>(() => {
    if (!tab || !buffer) {
      return [{ id: 'idle', label: 'No document open' }]
    }
    const errors = problems ? count(problems, 'error') : null
    const warnings = problems ? count(problems, 'warning') : null
    return [
      { id: 'path', label: tab.path },
      { id: 'dirty', label: buffer.content === buffer.savedContent ? 'Saved' : 'Modified' },
      // A count of errors is a question — *which* errors — so it answers it
      // rather than stating it (ADR 038).
      {
        id: 'errors',
        label: errors === null ? 'checking…' : errors,
        tone: errors !== null && !errors.startsWith('0 ') ? 'error' : 'neutral',
        alignEnd: true,
        title: 'Show every problem in the workspace',
        onSelect: () => workspace.openView(PROBLEMS_VIEW, 'Problems'),
      },
      {
        id: 'warnings',
        label: warnings ?? '',
        tone: warnings !== null && !warnings.startsWith('0 ') ? 'warning' : 'neutral',
        title: 'Show every problem in the workspace',
        onSelect: () => workspace.openView(PROBLEMS_VIEW, 'Problems'),
      },
      // At the far end, quietly. A word count is something people glance at,
      // not something they need read out — the summary is three numbers, the
      // rest is a hover away, and the whole set is a tab (ADR 038).
      {
        id: 'metrics',
        // A dash while a pass is running, rather than the window's counts:
        // those would look exactly like the answer (ADR 039).
        label: metrics ? metricsSummary(metrics) : 'measuring…',
        title: metrics ? metricsDetail(metrics) : 'Measuring the whole file',
        onSelect: () => workspace.openView(METRICS_VIEW, 'Metrics'),
      },
    ]
  }, [tab, buffer, workspace, metrics, problems])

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

/**
 * States how many findings of one severity there are.
 *
 * A capped sweep says so. "2000 errors" and "at least 2000 errors" are
 * different answers, and only one of them is true (ADR 039).
 *
 * @param found - Findings and whether they are all of them.
 * @param severity - Which kind to count.
 * @returns The reading, such as `3 errors` or `2000+ errors`.
 */
function count(found: DocumentProblems, severity: 'error' | 'warning'): string {
  const many = found.problems.filter((item) => item.severity === severity).length
  const noun = severity === 'error' ? 'error' : 'language hint'
  return `${many}${found.complete ? '' : '+'} ${noun}${many === 1 ? '' : 's'}`
}
