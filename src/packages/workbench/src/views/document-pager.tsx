import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { WorkspaceTokens, type DocumentSlice } from '@xmled/workspace/abstractions'
import { IconButton } from '@xmled/ui'
import { useService } from '../container/container-context'
import { fractionOf, pagesOf, sizeOf } from './document-pages'
import styles from './document-pager.module.css'

/**
 * Props of {@link DocumentPager}.
 */
export interface DocumentPagerProps {
  /** Document the pager moves through. */
  readonly documentId: string
  /** Which part of it the editor is holding. */
  readonly window: DocumentSlice
}

/**
 * Moves through a document too large to scroll.
 *
 * The editor's scrollbar measures the *window*, not the document, so on a file
 * of two gigabytes it reports the bottom when the reader is a fraction of a
 * percent in. There is nothing to fix in the scrollbar: it describes what the
 * editor holds, correctly. This describes the document instead — stepping by
 * whole windows, which is the unit a windowed document actually moves in, and
 * saying where the reader is in bytes rather than as a proportion of something
 * they cannot see (ADR 034).
 *
 * @param props - Document and its current window.
 * @returns The rendered pager.
 */
export function DocumentPager({ documentId, window: held }: DocumentPagerProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const pages = useMemo(() => pagesOf(held), [held])
  // Where the thumb is while it is being dragged, which is not yet where the
  // reader is: every step of a drag would otherwise be half a megabyte read
  // off disk, dozens of them on the way to somewhere the reader never wanted.
  const [dragged, setDragged] = useState<number | null>(null)

  // Cleared by the window arriving rather than by letting go, so the thumb
  // stays where it was dropped instead of springing back for a frame.
  useEffect(() => setDragged(null), [held])

  const goTo = (page: number): void => {
    void workspace.revealFraction(documentId, fractionOf(page, pages, held))
  }
  const showing = dragged ?? pages.current
  const commit = (): void => {
    if (dragged === null) {
      return
    }
    // Back where it started: nothing to read, and the thumb has to be released
    // or it would hold a position the reader has left.
    if (dragged === pages.current) {
      setDragged(null)
      return
    }
    goTo(dragged)
  }
  const first = pages.current <= 0
  const last = pages.current >= pages.total - 1

  return (
    <div className={styles.pager} role="group" aria-label="Move through the document">
      <IconButton label="First window" disabled={first} onClick={() => goTo(0)}>
        ⇤
      </IconButton>
      <IconButton label="Previous window" disabled={first} onClick={() => goTo(pages.current - 1)}>
        ◀
      </IconButton>
      <input
        className={styles.slider}
        type="range"
        min={0}
        max={Math.max(0, pages.total - 1)}
        step={1}
        value={showing}
        aria-label="Window of the document"
        aria-valuetext={`Window ${showing + 1} of ${pages.total}`}
        onChange={(event) => setDragged(Number(event.target.value))}
        onPointerUp={() => commit()}
        onKeyUp={() => commit()}
        onBlur={() => commit()}
      />
      <IconButton label="Next window" disabled={last} onClick={() => goTo(pages.current + 1)}>
        ▶
      </IconButton>
      <IconButton label="Last window" disabled={last} onClick={() => goTo(pages.total - 1)}>
        ⇥
      </IconButton>
      <span className={styles.readout} data-testid="document-position">
        {`${pages.current + 1} / ${pages.total}`}
        <span className={styles.bytes}>
          {` · ${sizeOf(held.start)}–${sizeOf(held.end)} of ${sizeOf(held.totalBytes)}`}
        </span>
      </span>
    </div>
  )
}
