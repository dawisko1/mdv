import { token } from '@xmled/ioc'
import type { NotificationEdge } from './model'
import type { NotificationCentre } from './notification-centre'

/**
 * Abstractions the notifications package publishes to the container.
 */
export const NotificationTokens = {
  /** Where the product raises what it wants to tell the user. */
  Centre: token<NotificationCentre>('notifications.centre'),
  /** Corner notifications gather in, until a user preference overrides it. */
  Edge: token<NotificationEdge>('notifications.edge'),
} as const
