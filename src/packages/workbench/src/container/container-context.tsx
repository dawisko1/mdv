import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from 'react'
import type { Container, Token } from '@xmled/ioc'

const ContainerContext = createContext<Container | null>(null)

/**
 * Props of {@link ContainerProvider}.
 */
export interface ContainerProviderProps {
  /** Container every view resolves its collaborators from. */
  readonly container: Container
  /** Subtree with access to the container. */
  readonly children: ReactNode
}

/**
 * Publishes the container to the React tree.
 *
 * This is the single seam between the host application and the workbench:
 * whoever mounts the workbench decides which implementations it runs on.
 *
 * @param props - Provider props.
 * @returns The provider element.
 */
export function ContainerProvider({ container, children }: ContainerProviderProps): ReactElement {
  const value = useMemo(() => container, [container])
  return <ContainerContext.Provider value={value}>{children}</ContainerContext.Provider>
}

/**
 * Reads the container published by {@link ContainerProvider}.
 *
 * @returns The container.
 * @throws Error when used outside a provider.
 */
export function useContainer(): Container {
  const container = useContext(ContainerContext)
  if (!container) {
    throw new Error('useContainer must be used inside a ContainerProvider')
  }
  return container
}

/**
 * Resolves one abstraction from the container.
 *
 * @param key - Token naming the abstraction.
 * @returns The bound implementation.
 */
export function useService<T>(key: Token<T>): T {
  const container = useContainer()
  return useMemo(() => container.resolve(key), [container, key])
}

/**
 * Resolves an abstraction that a host may have left unbound.
 *
 * @param key - Token naming the abstraction.
 * @returns The bound implementation, or `null` when the host omitted it.
 */
export function useOptionalService<T>(key: Token<T>): T | null {
  const container = useContainer()
  return useMemo(() => (container.has(key) ? container.resolve(key) : null), [container, key])
}
