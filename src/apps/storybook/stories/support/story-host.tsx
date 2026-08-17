import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { createApplicationContainer, indexWorkspaceGraph } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { ContainerProvider } from '@xmled/workbench'

/**
 * Props of {@link StoryHost}.
 */
export interface StoryHostProps {
  /** Height of the frame the story renders in. */
  readonly height?: number
  /** True to show the graph panel next to the editor. */
  readonly showGraph?: boolean
  /** Documents to fill the workspace with, in place of the usual sample. */
  readonly documents?: Record<string, string>
  /** Path to open once the workspace has booted. */
  readonly open?: string
  /** Story content. */
  readonly children: ReactNode
}

/**
 * Boots the real application container over in-memory boundaries.
 *
 * Storybook runs in a browser, so it binds `@xmled/fakes` where the desktop
 * binds SQLite and IPC. Everything above those bindings — the container, the
 * providers, the domains, the workbench — is the code that ships, which is
 * what makes a story worth looking at.
 *
 * @param props - Host props.
 * @returns The story, wrapped in a configured container.
 */
export function StoryHost({
  height = 640,
  showGraph = true,
  documents,
  open,
  children,
}: StoryHostProps): ReactElement {
  const [container, setContainer] = useState<Container | null>(null)

  useEffect(() => {
    let disposed = false
    void (async () => {
      const runtime = createInMemoryRuntime(documents ? { documents } : undefined)
      const built = await createApplicationContainer(runtime)
      const workspace = built.resolve(WorkspaceTokens.Facade)
      await workspace.boot(runtime.workspaceRoot)
      await indexWorkspaceGraph(built, runtime.workspaceRoot)
      await workspace.updatePreferences({ showGraph })
      if (open) {
        await workspace.openPath(open)
      }
      if (!disposed) {
        setContainer(built)
      }
    })()
    return () => {
      disposed = true
    }
  }, [showGraph, documents, open])

  if (!container) {
    return <p>Booting the workspace…</p>
  }

  // No `data-theme` here: the preview decorator paints the theme the toolbar
  // chose, and a wrapper stamping its own would silently win over it.
  return (
    <div style={{ height, display: 'flex' }}>
      <ContainerProvider container={container}>{children}</ContainerProvider>
    </div>
  )
}
