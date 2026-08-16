import { useEffect, useState, type ReactElement } from 'react'
import { ContainerProvider, Workbench } from '@xmled/workbench'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import type { Container } from '@xmled/ioc'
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
    bootRenderer(window.xmled)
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
