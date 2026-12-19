import { defineConfig } from './define-config'
import { envList } from './env'

/**
 * What the workspace index reads.
 */
export interface IndexerConfig {
  /**
   * Extensions taken into the corpus, lower-cased and dotted. A workspace that
   * keeps its markup under another suffix widens this rather than the domain.
   */
  readonly extensions: readonly string[]
}

/**
 * Indexing settings, read from the environment on access (ADR 018).
 */
export const indexerConfig: IndexerConfig = defineConfig<IndexerConfig>({
  extensions: () => envList('INDEX_EXTENSIONS', ['.md', '.markdown']),
})
