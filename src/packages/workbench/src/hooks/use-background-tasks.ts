import { useEffect, useState } from 'react'
import { NotificationTokens } from '@xmled/notifications/abstractions'
import { TaskTokens, type BackgroundTask } from '@xmled/tasks/abstractions'
import { useService } from '../container/container-context'

/**
 * Subscribes to the work the product currently has running.
 *
 * @returns The tasks, oldest first.
 */
export function useBackgroundTasks(): readonly BackgroundTask[] {
  const centre = useService(TaskTokens.Centre)
  const [running, setRunning] = useState<readonly BackgroundTask[]>(centre.current)

  useEffect(() => centre.changes.subscribe(setRunning), [centre])

  return running
}

/**
 * Turns finished work into something the user is told about.
 *
 * The join between two things that must not know each other: the task centre
 * holds running work and has never heard of a notification, and whatever started
 * the work has long since stopped caring. An edge is the right place for the
 * decision, because whether an ending is worth interrupting someone for is a
 * question about the person, not about the work (ADR 027).
 *
 * Only failures and stops are announced. Work that finished is already visible
 * in the status bar and does not need a second telling — a toast for every
 * completed count is how a user learns to dismiss toasts without reading them.
 */
export function useTaskNotifications(): void {
  const centre = useService(TaskTokens.Centre)
  const notifications = useService(NotificationTokens.Centre)

  useEffect(
    () =>
      centre.completions.subscribe((task) => {
        if (task.status === 'failed') {
          notifications.failure(`${task.title} failed`, task.detail, 'tasks')
        }
        if (task.status === 'cancelled') {
          notifications.notify({ title: `${task.title} stopped`, tone: 'info', code: 'tasks' })
        }
      }),
    [centre, notifications],
  )
}
