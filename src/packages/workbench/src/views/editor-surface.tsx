import { useCallback, useState, type ReactElement } from 'react'
import { EditorTokens } from '@mdv/editor/abstractions'
import { WorkspaceTokens, type TabState } from '@mdv/workspace/abstractions'
import { useService } from '../container/container-context'
import { useCodeMirror } from '../hooks/use-code-mirror'
import { useDocumentFirstLine } from '../hooks/use-document-lines'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import { DocumentFind } from './document-find'
import { DocumentPager } from './document-pager'
import styles from './editor-surface.module.css'

/**
 * Props of {@link EditorSurface}.
 */
export interface EditorSurfaceProps {
  /** Tab the editor belongs to. */
  readonly tab: TabState
  /** Called with the offset of the first visible line as the reader scrolls. */
  readonly onScroll?: (offset: number) => void
}

/**
 * Text editing surface of one tab.
 *
 * @param props - Editor props.
 * @returns The rendered editor.
 */
export function EditorSurface({ tab, onScroll }: EditorSurfaceProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const editor = useService(EditorTokens.Facade)
  const state = useWorkspaceState()
  const buffer = state.buffers[tab.documentId]
  const held = buffer?.window
  // Not read straight off the window: for a position the line count has not
  // reached, the window arrives without a number and this picks it up when the
  // count lands (ADR 036).
  const firstLine = useDocumentFirstLine(tab.path, held)
  const [finding, setFinding] = useState(false)

  const onChange = useCallback(
    (content: string) => workspace.edit(tab.documentId, content),
    [workspace, tab.documentId],
  )
  const onCaret = useCallback(
    (offset: number) => workspace.setCaret(tab.documentId, offset),
    [workspace, tab.documentId],
  )
  // Scrolling is how a reader moves furthest through a large document, and the
  // caret does not move with them — so the window has to follow the viewport
  // as well as the caret (ADR 034). For a document held whole this is free.
  const onReveal = useCallback(
    (offset: number) => void workspace.reveal(tab.documentId, offset),
    [workspace, tab.documentId],
  )
  const onFind = useCallback(() => setFinding(true), [])
  const onJump = useCallback(
    (fraction: number) => void workspace.revealFraction(tab.documentId, fraction),
    [workspace, tab.documentId],
  )

  const host = useCodeMirror({
    documentId: tab.documentId,
    content: buffer?.content ?? '',
    caret: buffer?.caret ?? 0,
    editor,
    preferences: state.preferences,
    onChange,
    onCaret,
    onReveal,
    onJump,
    onFind,
    ...(onScroll ? { onScroll } : {}),
    partial: held !== undefined,
    // Only once it is known: until the count reaches this window the gutter
    // says it does not know, rather than counting from the window (ADR 036).
    ...(firstLine === undefined ? {} : { firstLine }),
  })

  return (
    <div className={styles.surface}>
      {/* Only for a document the editor cannot hold: everything else keeps
          CodeMirror's own search, which sees all of it. */}
      {held && finding ? (
        <DocumentFind
          documentId={tab.documentId}
          path={tab.path}
          window={held}
          onClose={() => setFinding(false)}
        />
      ) : null}
      <div
        ref={host}
        className={styles.editor}
        style={{ ['--xm-editor-font-size' as string]: `${state.preferences.fontSize}px` }}
        data-testid={`editor-${tab.documentId}`}
      />
      {/* Only for a document the editor cannot hold: everything else already
          has a scrollbar that means what it appears to mean. */}
      {held ? <DocumentPager documentId={tab.documentId} window={held} /> : null}
    </div>
  )
}
