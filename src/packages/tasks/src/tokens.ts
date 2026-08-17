import { token } from '@xmled/ioc'
import type { Yielding } from './model'
import type { TaskCentre } from './task-centre'

/**
 * Abstractions the tasks package publishes to the container.
 */
export const TaskTokens = {
  /** Where the product reports work the user should be able to watch. */
  Centre: token<TaskCentre>('tasks.centre'),
  /**
   * How long work hands control back to the host.
   *
   * Bound so a host with a better answer than a timeout — an idle callback, a
   * worker, a frame boundary — can give one without anything above it changing.
   */
  Yielding: token<Yielding>('tasks.yielding'),
} as const
