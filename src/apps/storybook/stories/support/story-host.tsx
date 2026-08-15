import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import { EditorServiceProvider } from '@xmled/editor'
import { LinkTokens, LinkViewerServiceProvider } from '@xmled/link-viewer'
import { WorkspaceServiceProvider, WorkspaceTokens } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import {
  FixedClock,
  MemoryFileSystem,
  MemoryPreferencesRepository,
  MemorySessionRepository,
  StubDocumentGateway,
  workspaceFiles,
} from '@xmled/testing'

/**
 * Props of {@link StoryHost}.
 */
export interface StoryHostProps {
  /** Colour scheme applied around the story. */
  readonly theme?: 'light' | 'dark'
  /** Height of the frame the story renders in. */
  readonly height?: number
  /** Story content. */
  readonly children: ReactNode
}

/**
 * Boots a container over in-memory bindings and publishes it to a story.
 *
 * Stories exercise the real components against the real domains; only the
 * boundaries — disk, database, clock — are stubbed.
 *
 * @param props - Host props.
 * @returns The story, wrapped in a configured container.
 */
export function StoryHost({
  theme = 'dark',
  height = 640,
  children,
}: StoryHostProps): ReactElement {
  const [container, setContainer] = useState<ServiceContainer | null>(null)

  useEffect(() => {
    void (async () => {
      const files = new MemoryFileSystem({ ...workspaceFiles })
      const built = new ServiceContainer()
      built.value(CoreTokens.FileSystem, files)
      built.value(CoreTokens.Clock, new FixedClock())
      built.value(WorkspaceTokens.Documents, new StubDocumentGateway(files))
      built.value(WorkspaceTokens.PreferencesRepository, new MemoryPreferencesRepository())
      built.value(WorkspaceTokens.SessionRepository, new MemorySessionRepository())
      await installProviders(built, [
        new EditorServiceProvider({ workspaceRoot: '/w' }),
        new LinkViewerServiceProvider(),
        new WorkspaceServiceProvider({ workspaceRoot: '/w' }),
      ])
      await built.resolve(LinkTokens.Facade).indexWorkspace('/w')
      await built.resolve(WorkspaceTokens.Facade).boot('/w')
      await built.resolve(WorkspaceTokens.Facade).updatePreferences({ theme, showGraph: true })
      setContainer(built)
    })()
  }, [theme])

  if (!container) {
    return <p>Booting the workspace…</p>
  }

  return (
    <div data-theme={theme} style={{ height, display: 'flex' }}>
      <ContainerProvider container={container}>{children}</ContainerProvider>
    </div>
  )
}
