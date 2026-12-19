import { useEffect, useMemo, useRef, type MouseEvent, type ReactElement } from 'react'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/common'
import { EditorTokens, type TextEdit } from '@mdv/editor/abstractions'
import { LinkTokens } from '@mdv/link-viewer/abstractions'
import { WorkspaceTokens, type TabState } from '@mdv/workspace/abstractions'
import { useOptionalService, useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import styles from './preview-view.module.css'

/**
 * Props of {@link PreviewView}.
 */
export interface PreviewViewProps {
  /** Tab whose document is being read. */
  readonly tab: TabState
}

/**
 * The document as a reader sees it.
 *
 * Rendered by the editor domain from the open buffer, so it shows unsaved
 * edits, and sanitised here, because sanitising is a property of where HTML is
 * put. Links to other documents open them in place; a link to a heading
 * scrolls to it; ticking a task box edits the line it came from.
 *
 * @param props - Preview props.
 * @returns The rendered document.
 */
export function PreviewView({ tab }: PreviewViewProps): ReactElement {
  const editor = useService(EditorTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const links = useOptionalService(LinkTokens.Facade)
  const state = useWorkspaceState()
  const content = state.buffers[tab.documentId]?.content ?? ''
  const host = useRef<HTMLElement>(null)

  const html = useMemo(
    () => DOMPurify.sanitize(editor.render(content, tab.documentId)),
    [editor, content, tab.documentId],
  )

  useEffect(() => {
    host.current?.querySelectorAll<HTMLElement>('pre code').forEach((block) => {
      hljs.highlightElement(block)
    })
  }, [html])

  /** Where a document lives: as indexed, or where it would be created. */
  const pathOf = (id: string): string =>
    links?.documentsIndexed().find((document) => document.id === id)?.path ??
    `${state.root}/${id}.md`

  /** Applies an edit the domain computed to the open buffer. */
  const apply = (edit: TextEdit | null): void => {
    const [first] = edit?.removals ?? []
    if (!edit || !first) {
      return
    }
    workspace.edit(
      tab.documentId,
      content.slice(0, first.start) + edit.insert + content.slice(first.end),
    )
  }

  /** One listener for every link and checkbox the document contains. */
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    const target = event.target as HTMLElement
    const task = target.closest<HTMLInputElement>('input[data-mdv-task]')
    if (task) {
      event.preventDefault()
      apply(editor.toggleTask(content, Number(task.dataset.mdvTask)))
      return
    }
    const anchor = target.closest<HTMLAnchorElement>('a')
    if (!anchor) {
      return
    }
    event.preventDefault()
    const { mdvDocument, mdvAnchor, mdvExternal } = anchor.dataset
    if (mdvDocument !== undefined) {
      void workspace.openPath(pathOf(mdvDocument))
    } else if (mdvAnchor !== undefined) {
      host.current?.querySelector(`#${CSS.escape(mdvAnchor)}`)?.scrollIntoView({ block: 'start' })
    } else if (mdvExternal !== undefined) {
      window.open(anchor.href, '_blank', 'noopener')
    }
  }

  return (
    <div className={styles.scroller} data-testid={`preview-${tab.documentId}`}>
      <article
        ref={host}
        className={styles.preview}
        style={{ ['--xm-preview-font-size' as string]: `${state.preferences.fontSize + 2}px` }}
        onClick={onClick}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}
