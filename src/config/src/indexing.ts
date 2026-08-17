import { IndexerTokens } from '@xmled/indexer'
import type { ServiceContainer } from '@xmled/ioc'
import { LinkTokens } from '@xmled/link-viewer'

/**
 * Reads the workspace into every index.
 *
 * Both passes are deliberately outside the boot sequence: a host that opens a
 * large workspace can show its window first and let the corpus arrive after,
 * and a host that has no corpus at all — a story, a test — simply never calls
 * this. Each pass replaces what it holds, so calling it again for a second
 * folder describes that folder rather than both at once.
 *
 * It lives beside the container rather than inside it so a provider may call
 * it without importing the module that installs the provider.
 *
 * @param container - Booted container.
 * @param root - Workspace root to index.
 */
export async function indexWorkspaceGraph(
  container: ServiceContainer,
  root: string,
): Promise<void> {
  if (container.has(LinkTokens.Facade)) {
    await container.resolve(LinkTokens.Facade).indexWorkspace(root)
  }
  if (container.has(IndexerTokens.Facade)) {
    await container.resolve(IndexerTokens.Facade).scan()
  }
}
