import { useEffect, useRef, useState, type ReactElement } from 'react'
import { EditorTokens, type DocumentMatch, type DocumentSlice } from '@xmled/editor/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { IconButton } from '@xmled/ui'
import { useService } from '../container/container-context'
import styles from './document-find.module.css'

/**
 * Props of {@link DocumentFind}.
 */
export interface DocumentFindProps {
  /** Document being searched. */
  readonly documentId: string
  /** Its path, which is what the search reads from storage. */
  readonly path: string
  /** The window currently held, read for the size of the whole document. */
  readonly window: DocumentSlice
  /** Closes the panel. */
  readonly onClose: () => void
}

/**
 * Searches a document the editor is not holding all of.
 *
 * Results are positions in the *file*, not in the text on screen — a match four
 * million lines away has no offset into the window at all. Choosing one moves
 * the window to it, which is the only way to show something the editor is not
 * holding (ADR 036).
 *
 * @param props - Document, window and how to close.
 * @returns The rendered panel.
 */
export function DocumentFind({
  documentId,
  path,
  window: held,
  onClose,
}: DocumentFindProps): ReactElement {
  const editor = useService(EditorTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<readonly DocumentMatch[] | null>(null)
  const [capped, setCapped] = useState(false)
  const [searching, setSearching] = useState(false)
  const box = useRef<HTMLInputElement>(null)

  useEffect(() => box.current?.focus(), [])

  const run = async (): Promise<void> => {
    if (query.length === 0) {
      return
    }
    setSearching(true)
    try {
      const outcome = await editor.findInDocument(path, held.totalBytes, query)
      setFound(outcome.matches)
      setCapped(outcome.capped)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className={styles.panel} role="search" aria-label="Find in this document">
      <div className={styles.bar}>
        <input
          ref={box}
          className={styles.query}
          value={query}
          placeholder="Find in the whole document"
          aria-label="Find in the whole document"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void run()
            }
            if (event.key === 'Escape') {
              onClose()
            }
          }}
        />
        <IconButton
          label="Find"
          disabled={searching || query.length === 0}
          onClick={() => void run()}
        >
          ⏎
        </IconButton>
        <span className={styles.count}>{summary(found, capped, searching)}</span>
        <IconButton label="Close find" onClick={onClose}>
          ×
        </IconButton>
      </div>
      {found && found.length > 0 ? (
        <ul className={styles.results}>
          {found.map((match) => (
            <li key={match.byte}>
              <button
                type="button"
                className={styles.result}
                onClick={() => void workspace.revealByte(documentId, match.byte)}
              >
                <span className={styles.line}>{match.line}</span>
                <span className={styles.preview}>{match.preview}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * States what the search has to say for itself.
 *
 * A capped result says so rather than pretending to be all of them: "2000
 * matches" and "at least 2000 matches" are different answers, and only one of
 * them is true.
 *
 * @param found - Matches so far, or `null` before anything was searched for.
 * @param capped - True when the search stopped after finding enough.
 * @param searching - True while a search is running.
 * @returns The line to show beside the box.
 */
function summary(
  found: readonly DocumentMatch[] | null,
  capped: boolean,
  searching: boolean,
): string {
  if (searching) {
    return 'Searching…'
  }
  if (!found) {
    return ''
  }
  if (found.length === 0) {
    return 'No matches'
  }
  return `${capped ? 'first ' : ''}${found.length} match${found.length === 1 ? '' : 'es'}`
}
