import { asRootPort, type WorkspaceRootPort } from '@mdv/common'
import { EditorTokens } from '@mdv/editor'
import { Events, EventTokens } from '@mdv/events/abstractions'
import { CoreTokens, type Container, type MutableContainer, type ServiceProvider } from '@mdv/ioc'
import { LinkFacade } from './facade/link-facade'
import { InMemoryLinkRepository } from './repositories/in-memory-link-repository'
import { ForceLayout } from './services/force-layout'
import { GraphBuilder } from './services/graph-builder'
import { LinkDiagnosticProvider } from './services/link-diagnostic-provider'
import { LinkReferenceIndex } from './services/link-reference-index'
import { ReferenceExtractor } from './services/reference-extractor'
import { ReferenceRefactorService } from './services/reference-refactor-service'
import { LinkTokens } from './tokens'

/** Name shown for a document, derived from its file name. */
function titleOf(path: string): string {
  const name = path.replace(/\\/g, '/').split('/').pop() ?? path
  return name.replace(/\.(?:md|markdown)$/i, '')
}

/**
 * Registers the link viewer domain and extends the editor with it.
 *
 * The provider overrides the editor's null reference index and adds a broken
 * link diagnostic provider, so installing this domain is the only change
 * needed to turn references into first-class citizens.
 */
export interface LinkViewerProviderOptions {
  /** Workspace every document identifier is relative to. */
  readonly workspaceRoot?: string | WorkspaceRootPort
}

export class LinkViewerServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'link-viewer'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: LinkViewerProviderOptions = {}) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      LinkTokens.Refactor,
      (c) =>
        new ReferenceRefactorService(
          c.resolve(CoreTokens.FileSystem),
          asRootPort(this.options.workspaceRoot ?? ''),
          c.resolve(LinkTokens.Repository),
          c.resolve(EditorTokens.Parser),
          c.resolve(LinkTokens.Reader),
        ),
    )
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
    this.followTheWorkspace(container)
  }

  /**
   * Keeps the graph current.
   *
   * The graph used to be built once, at boot, and then drift: a file added, a
   * reference written, a document deleted — none of it reached the index, so
   * the picture was of a workspace that no longer existed. Subscribing here
   * rather than being wired in `container.ts` is the point of the event lane:
   * this domain states what it cares about, and nothing has to be told about
   * it (ADR 027).
   */
  private followTheWorkspace(container: Container): void {
    const events = container.resolve(EventTokens.Bus)
    const graph = container.resolve(LinkTokens.Facade)

    // Every path into the index ends in one emission, so bridging here covers
    // the initial sweep, an edit, a save and a deletion alike — and it fires
    // after the index has actually changed, which is what makes it usable as
    // the cue to re-derive anything read off the index.
    graph.changes.subscribe(() => {
      events.publish(Events.ReferencesIndexed, { indexed: graph.documentsIndexed().length })
    })

    events.subscribe(Events.NodeCreated, ({ node }) => {
      if (node.kind === 'file') {
        void graph.refresh(node.path)
      }
    })
    events.subscribe(Events.NodeMoved, ({ node, previousPath }) => {
      graph.forgetPath(previousPath)
      if (node.kind !== 'file') {
        return
      }
      // Repointed before the graph is asked to look again. A move is a refactor,
      // not a storage change the graph notices afterwards, and re-indexing first
      // would record a hole where the document used to be (ADR 037).
      void this.repoint(container, previousPath, node.path).then(() => graph.refresh(node.path))
    })
    events.subscribe(Events.NodeRemoved, ({ path }) => {
      graph.forgetPath(path)
    })
    // A save is where a newly written link becomes real, and the
    // announcement already carries the text that reached storage.
    events.subscribe(Events.DocumentSaved, ({ documentId, path, content }) => {
      graph.update({ id: documentId, path, title: titleOf(path) }, content)
    })
  }

  /**
   * Rewrites the references into a document that has moved, and says so.
   *
   * The user is told because the refactor edited files they did not have open:
   * a silent write to three other documents is indistinguishable from a bug the
   * next time they look at their diff.
   */
  private async repoint(
    container: Container,
    previousPath: string,
    nextPath: string,
  ): Promise<void> {
    const outcome = await container.resolve(LinkTokens.Refactor).rename(previousPath, nextPath)
    if (outcome.references === 0) {
      return
    }
    // The rewritten documents were changed on disk without being opened, so the
    // index still holds what they used to say — and the graph would report the
    // links as broken, which is the graph reporting that the refactor failed.
    const graph = container.resolve(LinkTokens.Facade)
    await Promise.all(outcome.paths.map((path) => graph.refresh(path)))
    container.resolve(EventTokens.Bus).publish(Events.MessageRaised, {
      title: `Updated ${outcome.references} reference${outcome.references === 1 ? '' : 's'}`,
      detail: `In ${outcome.documents} document${outcome.documents === 1 ? '' : 's'}, after the move.`,
      tone: 'success',
      code: 'links.refactor',
    })
  }
}
