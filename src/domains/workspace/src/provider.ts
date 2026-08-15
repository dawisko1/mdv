import { CoreTokens, type MutableContainer, type ServiceProvider } from '@xmled/ioc'
import { placementModule, syncModule, type WorkspaceModule } from './modules'
import { defaultPreferences, type Preferences } from './model'
import { WorkspaceTokens } from './tokens'
import { initialWorkspaceState, WorkspaceFacade } from './facade/workspace-facade'
import { CommandRegistry } from './services/command-registry'
import { FileTreeService } from './services/file-tree-service'
import { PreferenceService } from './services/preference-service'
import { SessionService } from './services/session-service'
import { WorkspaceStore } from './services/workspace-store'

/**
 * Settings the host application gives the workspace domain.
 */
export interface WorkspaceProviderOptions {
  /** The absolute path of the workspace opened at start-up. */
  readonly workspaceRoot: string
  /** Settings used before the stored ones are read. */
  readonly preferences?: Preferences
  /** Capabilities to mount, {@link defaultWorkspaceModules} by default. */
  readonly modules?: readonly WorkspaceModule<unknown>[]
}

/**
 * Registers the workspace domain in the container.
 *
 * The two repositories are deliberately left unbound: each runtime supplies
 * its own — SQLite on the desktop, the API on the web.
 */
export class WorkspaceServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'workspace'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: WorkspaceProviderOptions) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      WorkspaceTokens.Store,
      () =>
        new WorkspaceStore(
          initialWorkspaceState(
            this.options.workspaceRoot,
            this.options.preferences ?? defaultPreferences,
          ),
        ),
    )
    container.singleton(WorkspaceTokens.Commands, () => new CommandRegistry())
    container.singleton(
      WorkspaceTokens.FileTree,
      (c) => new FileTreeService(c.resolve(CoreTokens.FileSystem)),
    )
    container.singleton(
      WorkspaceTokens.Preferences,
      (c) => new PreferenceService(c.resolve(WorkspaceTokens.PreferencesRepository)),
    )
    container.singleton(
      WorkspaceTokens.Sessions,
      (c) =>
        new SessionService(
          c.resolve(WorkspaceTokens.SessionRepository),
          c.resolve(CoreTokens.Clock),
        ),
    )
    container.singleton(WorkspaceTokens.Facade, (c) => {
      const facade = new WorkspaceFacade(
        c.resolve(WorkspaceTokens.Store),
        c.resolve(WorkspaceTokens.Documents),
        c.resolve(WorkspaceTokens.Sessions),
        c.resolve(WorkspaceTokens.Preferences),
        c.resolve(WorkspaceTokens.Commands),
        c.resolve(WorkspaceTokens.FileTree),
      )
      for (const module of this.options.modules ?? defaultWorkspaceModules) {
        facade.mount(module)
      }
      return facade
    })
  }
}

/**
 * Modules mounted unless the host asks for another set.
 *
 * A host that wants a leaner workspace — a read-only viewer, say — passes its
 * own list; nothing else in the domain changes.
 */
export const defaultWorkspaceModules: readonly WorkspaceModule<unknown>[] = [
  placementModule as WorkspaceModule<unknown>,
  syncModule as WorkspaceModule<unknown>,
]
