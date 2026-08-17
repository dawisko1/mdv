import { CoreTokens, type MutableContainer, type ServiceProvider } from '@xmled/ioc'
import type { Yielding } from './model'
import { TaskCentre, timeoutYielding } from './task-centre'
import { TaskTokens } from './tokens'

/**
 * What the host tells the tasks package at boot.
 */
export interface TaskProviderOptions {
  /** How to hand control back to the host; a timeout by default. */
  readonly yielding?: Yielding
}

/**
 * Registers background tasks in the container.
 */
export class TaskServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'tasks'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: TaskProviderOptions = {}) {}

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.value<Yielding>(TaskTokens.Yielding, this.options.yielding ?? timeoutYielding)
    container.singleton(
      TaskTokens.Centre,
      (c) => new TaskCentre(c.resolve(CoreTokens.Clock), c.resolve(TaskTokens.Yielding)),
    )
    container.capability({
      id: 'tasks.list',
      summary: 'Lists the background work currently running, with how far it has got',
      inputs: [],
      invoke: async () => container.resolve(TaskTokens.Centre).current,
    })
    container.capability({
      id: 'tasks.stop',
      summary: 'Asks a running background task to stop at its next safe point',
      inputs: [{ name: 'id', summary: 'Identifier of the task', type: 'string', required: true }],
      mutates: true,
      invoke: async (input) => {
        container.resolve(TaskTokens.Centre).stop(String(input.id ?? ''))
        return true
      },
    })
  }
}
