import { useEffect, useState, type ReactElement } from 'react'
import { createApplicationContainer, indexWorkspaceGraph } from '@xmled/app-config'
import type { Container } from '@xmled/ioc'
import { HttpClient, XmledClient } from '@xmled/sdk'
import { ContainerProvider, Workbench } from '@xmled/workbench'
import { WorkspaceTokens } from '@xmled/workspace'
import {
  HttpFileSystem,
  LocalPreferencesRepository,
  LocalSessionRepository,
} from './adapters/http-adapters'

const WORKSPACE_ROOT = '/workspace'

/**
 * Root component of the browser host.
 *
 * The only difference from the desktop host is which implementations are bound
 * to the ports; the workbench below is byte for byte the same code.
 *
 * @returns The rendered application.
 */
export function App(): ReactElement {
  const [container, setContainer] = useState<Container | null>(null)

  useEffect(() => {
    const client = new XmledClient(
      new HttpClient({
        baseUrl: import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:4000',
        accessToken: () => window.localStorage.getItem('xmled.token'),
      }),
    )
    void (async () => {
      const built = await createApplicationContainer({
        workspaceRoot: WORKSPACE_ROOT,
        fileSystem: new HttpFileSystem(client, WORKSPACE_ROOT),
        preferences: new LocalPreferencesRepository(),
        sessions: new LocalSessionRepository(),
      })
      await built.resolve(WorkspaceTokens.Facade).boot(WORKSPACE_ROOT)
      await indexWorkspaceGraph(built, WORKSPACE_ROOT)
      setContainer(built)
    })()
  }, [])

  if (!container) {
    return <p>Starting…</p>
  }
  return (
    <ContainerProvider container={container}>
      <Workbench />
    </ContainerProvider>
  )
}
