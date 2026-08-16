import { token } from '@xmled/ioc'
import type { EventBus } from './event-bus'

/**
 * Abstractions the events package publishes to the container.
 */
export const EventTokens = {
  /** Where facts are announced. */
  Bus: token<EventBus>('events.bus'),
} as const
