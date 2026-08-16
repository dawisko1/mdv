import type { VocabularyIndexPort } from '../contracts'

/**
 * The vocabulary index used when no index is installed.
 *
 * Completion then falls back to the documents opened in this session, which is
 * what the editor did before indexing existed — a host that wants more binds
 * a real index over this one.
 */
export class NullVocabularyIndex implements VocabularyIndexPort {
  /** {@inheritDoc VocabularyIndexPort.terms} */
  public terms(): readonly string[] {
    return []
  }
}
