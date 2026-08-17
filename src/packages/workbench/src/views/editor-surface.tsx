import { useCallback, type ReactElement } from 'react'
import { EditorTokens } from '@xmled/editor/abstractions'
import { WorkspaceTokens, type TabState } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'
import { useCodeMirror } from '../hooks/use-code-mirror'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import styles from './editor-surface.module.css'

/**
 * Props of {@link EditorSurface}.
 */
export interface EditorSurfaceProps {
  /** Tab the editor belongs to. */
  readonly tab: TabState
}

/**
 * Text editing surface of one tab.
 *
 * @param props - Editor props.
 * @returns The rendered editor.
 */
export function EditorSurface({ tab }: EditorSurfaceProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const editor = useService(EditorTokens.Facade)
  const state = useWorkspaceState()
  const buffer = state.buffers[tab.documentId]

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

  const host = useCodeMirror({
    documentId: tab.documentId,
    content: buffer?.content ?? '',
    caret: buffer?.caret ?? 0,
    editor,
    preferences: state.preferences,
    onChange,
    onCaret,
    onReveal,
  })

  return (
    <div
      ref={host}
      className={styles.editor}
      style={{ ['--xm-editor-font-size' as string]: `${state.preferences.fontSize}px` }}
      data-testid={`editor-${tab.documentId}`}
    />
  )
}
