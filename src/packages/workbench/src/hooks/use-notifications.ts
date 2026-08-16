import { useEffect, useState } from 'react'
import { NotificationTokens, type Notification } from '@xmled/notifications/abstractions'
import { useService } from '../container/container-context'

/**
 * Subscribes to what the product wants to tell the user.
 *
 * @returns The notifications currently raised, oldest first.
 */
export function useNotifications(): readonly Notification[] {
  const centre = useService(NotificationTokens.Centre)
  const [raised, setRaised] = useState<readonly Notification[]>(centre.current)

  useEffect(() => centre.changes.subscribe(setRaised), [centre])

  return raised
}
