import { EditorTokens } from '@xmled/editor'
import type { Container, MutableContainer, ServiceProvider } from '@xmled/ioc'
import { LinkFacade } from './facade/link-facade'
import { InMemoryLinkRepository } from './repositories/in-memory-link-repository'
import { ForceLayout } from './services/force-layout'
import { GraphBuilder } from './services/graph-builder'
import { LinkDiagnosticProvider } from './services/link-diagnostic-provider'
import { LinkReferenceIndex } from './services/link-reference-index'
import { ReferenceExtractor } from './services/reference-extractor'
import { LinkTokens } from './tokens'

/**
 * Registers the link viewer domain and extends the editor with it.
 *
 * The provider overrides the editor's null reference index and adds a broken
 * link diagnostic provider, so installing this domain is the only change
 * needed to turn references into first-class citizens.
 */
export class LinkViewerServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'link-viewer'

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(LinkTokens.Reader, () => new ReferenceExtractor())
    container.singleton(LinkTokens.Graph, () => new GraphBuilder())
    container.singleton(LinkTokens.Layout, () => new ForceLayout())
    container.singleton(LinkTokens.Repository, () => new InMemoryLinkRepository())
    container.singleton(
      LinkTokens.Facade,
      (c) =>
        new LinkFacade(
          c.resolve(EditorTokens.Parser),
          c.resolve(EditorTokens.Documents),
          c.resolve(LinkTokens.Reader),
          c.resolve(LinkTokens.Graph),
          c.resolve(LinkTokens.Layout),
          c.resolve(LinkTokens.Repository),
        ),
    )
    container.singleton(
      EditorTokens.ReferenceIndex,
      (c) => new LinkReferenceIndex(c.resolve(LinkTokens.Facade)),
    )
  }

  /** {@inheritDoc ServiceProvider.boot} */
  public boot(container: Container): void {
    container
      .resolve(EditorTokens.DiagnosticProviders)
      .add(
        new LinkDiagnosticProvider(
          container.resolve(LinkTokens.Reader),
          container.resolve(LinkTokens.Facade),
        ),
      )
  }
}
