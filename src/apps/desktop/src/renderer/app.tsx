import { useEffect, useState, type ReactElement } from 'react'
import { ContainerProvider, Workbench } from '@mdv/workbench'
import { WorkspaceTokens } from '@mdv/workspace/abstractions'
import { StorageTokens } from '@mdv/storage/abstractions'
import type { OpenRequest } from '../shared/bridge'
import type { Container } from '@mdv/ioc'
import { bootRenderer } from './bootstrap'

/**
 * Root component of the desktop renderer.
 *
 * Its only job is to boot the container and hand it to the workbench, which is
 * what keeps the product independent of Electron.
 *
 * @returns The rendered application.
 */
export function App(): ReactElement {
  const [container, setContainer] = useState<Container | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    let disposed = false
    bootRenderer(window.mdv)
      .then((booted) => {
        if (!disposed) {
          setContainer(booted.container)
        }
      })
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)))
    return () => {
      disposed = true
    }
  }, [])

  useEffect(() => {
    if (!container) {
      return undefined
    }
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const flush = (): void => {
      void workspace.shutdown()
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [container])

  useEffect(() => {
    if (!container) {
      return undefined
    }
    const open = async (request: OpenRequest): Promise<void> => {
      const workspace = container.resolve(WorkspaceTokens.Facade)
      if (request.root !== workspace.state.root) {
        await container.resolve(StorageTokens.Facade).openFolder({ path: request.root })
        await workspace.boot(request.root)
      }
      await workspace.openPath(request.path)
    }
    void window.mdv.documents.pending().then((request) => request && open(request))
    return window.mdv.documents.onOpen((request) => void open(request))
  }, [container])

  if (failure) {
    return <p role="alert">The workspace could not be opened: {failure}</p>
  }
  if (!container) {
    return <p>Starting…</p>
  }
  return (
    <ContainerProvider container={container}>
      <Workbench />
    </ContainerProvider>
  )
}
