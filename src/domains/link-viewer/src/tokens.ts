import { token } from '@xmled/ioc'
import type { ReferenceRefactorService } from './services/reference-refactor-service'
import type { GraphAssembler, GraphLayoutPort, LinkRepository, ReferenceReader } from './contracts'
import type { LinkFacade } from './facade/link-facade'

/**
 * Abstractions the link viewer domain publishes to the container.
 */
export const LinkTokens = {
  /** Keeps references pointing at a document that has moved. */
  Refactor: token<ReferenceRefactorService>('links.refactor'),
  /** Facade consumed by the graph view and the backlink panel. */
  Facade: token<LinkFacade>('link.facade'),
  /** Reference and anchor extraction. */
  Reader: token<ReferenceReader>('link.reader'),
  /** Graph assembly. */
  Graph: token<GraphAssembler>('link.graph'),
  /** Node placement. */
  Layout: token<GraphLayoutPort>('link.layout'),
  /** Index of the workspace. */
  Repository: token<LinkRepository>('link.repository'),
} as const
