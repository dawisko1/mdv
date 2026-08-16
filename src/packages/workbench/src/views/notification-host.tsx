import { useEffect, type ReactElement } from 'react'
import { NotificationTokens } from '@xmled/notifications/abstractions'
import { ToastStack } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useNotifications } from '../hooks/use-notifications'
import { useWorkspaceState } from '../hooks/use-workspace-state'

/**
 * Renders notification intents as toasts.
 *
 * This is the desktop-and-browser consumer of the notification package: it
 * decides that a message becomes a toast in a corner, holds the timers, and
 * knows nothing about what raised any of it. A host that wants something else
 * — a phone showing a system notification — subscribes to the same centre and
 * renders its own way (ADR 026).
 *
 * @returns The rendered stack, empty when there is nothing to say.
 */
export function NotificationHost(): ReactElement | null {
  const centre = useService(NotificationTokens.Centre)
  const fallbackEdge = useService(NotificationTokens.Edge)
  const raised = useNotifications()
  const preferred = useWorkspaceState().preferences.notificationEdge

  useEffect(() => {
    // Expiry lives here rather than in the package: only the thing on screen
    // knows when the message was actually in front of the user.
    const timers = raised
      .filter((notification) => notification.timeoutMs > 0)
      .map((notification) =>
        window.setTimeout(() => centre.dismiss(notification.id), notification.timeoutMs),
      )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [raised, centre])

  return (
    <ToastStack
      items={raised.map((notification) => ({
        id: notification.id,
        title: notification.title,
        ...(notification.detail === undefined ? {} : { detail: notification.detail }),
        tone: notification.tone,
        ...(notification.code === undefined ? {} : { code: notification.code }),
      }))}
      edge={preferred ?? fallbackEdge}
      onDismiss={(id) => centre.dismiss(id)}
    />
  )
}
