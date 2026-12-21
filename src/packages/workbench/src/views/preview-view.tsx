import { useEffect, useMemo, useRef, type MouseEvent, type ReactElement } from 'react'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/common'
import { EditorTokens, type MarkdownHeading, type TextEdit } from '@mdv/editor/abstractions'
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
  /**
   * Source offset of the first line the editor beside it shows.
   *
   * Given in a split, where the preview keeps the same part of the document in
   * view; absent when the preview is read on its own.
   */
  readonly follow?: number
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
export function PreviewView({ tab, follow }: PreviewViewProps): ReactElement {
  const editor = useService(EditorTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const links = useOptionalService(LinkTokens.Facade)
  const state = useWorkspaceState()
  const content = state.buffers[tab.documentId]?.content ?? ''
  const host = useRef<HTMLElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const html = useMemo(
    () => DOMPurify.sanitize(editor.render(content, tab.documentId)),
    [editor, content, tab.documentId],
  )

  useEffect(() => {
    host.current?.querySelectorAll<HTMLElement>('pre code').forEach((block) => {
      hljs.highlightElement(block)
    })
  }, [html])

  useEffect(() => {
    if (follow === undefined || !scroller.current || !host.current) {
      return
    }
    const top = followedTop(editor.parse(content).headings, follow, content.length, host.current)
    if (top !== null) {
      scroller.current.scrollTop = top
    }
  }, [editor, content, follow, html])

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
      // The written address, not `anchor.href`: that one resolves a relative
      // link against the app's own page, turning `[x](/C:/x.exe)` into a
      // file:// address. Only a written web or mail address goes out; the main
      // process checks again before handing it to the system.
      const written = anchor.getAttribute('href') ?? ''
      if (isWebAddress(written)) {
        window.open(written, '_blank', 'noopener')
      }
    }
  }

  return (
    <div ref={scroller} className={styles.scroller} data-testid={`preview-${tab.documentId}`}>
      <article
        ref={host}
        className={styles.preview}
        style={{ ['--xm-preview-font-size' as string]: `${state.preferences.fontSize + 2}px` }}
        onClick={onClick}
        // A middle click would otherwise open the link as a new window.
        onAuxClick={(event) => event.preventDefault()}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}

/**
 * Where the preview should be scrolled to show what the editor shows.
 *
 * Anchored on headings, the one thing both sides share an exact position for:
 * the section the editor's top line falls in is put at the top of the preview,
 * moved on by how far into that section the editor is. Before the first
 * heading the preview stays at the top.
 *
 * @param headings - Headings of the document, in order.
 * @param offset - Source offset of the editor's first visible line.
 * @param length - Length of the source.
 * @param article - Rendered document.
 * @returns The scroll position, or `null` when no heading can be found.
 */
function followedTop(
  headings: readonly MarkdownHeading[],
  offset: number,
  length: number,
  article: HTMLElement,
): number | null {
  let index = -1
  headings.forEach((heading, at) => {
    if (heading.range.start <= offset) {
      index = at
    }
  })
  const current = headings[index]
  if (!current) {
    return 0
  }
  const at = positionOf(article, current.slug)
  if (at === null) {
    return null
  }
  const next = headings[index + 1]
  const nextAt = next ? positionOf(article, next.slug) : article.scrollHeight
  const nextStart = next ? next.range.start : length
  if (nextAt === null) {
    return at
  }
  const through = (offset - current.range.start) / Math.max(1, nextStart - current.range.start)
  return at + (nextAt - at) * Math.min(1, through)
}

/** Distance from the top of the rendered document to the heading with a slug. */
function positionOf(article: HTMLElement, slug: string): number | null {
  // A heading of nothing but emoji or punctuation has an empty slug, and `#`
  // alone is not a selector: querying it would throw.
  if (slug.length === 0) {
    return null
  }
  const heading = article.querySelector<HTMLElement>(`#${CSS.escape(slug)}`)
  return heading ? heading.offsetTop - article.offsetTop : null
}

/** Schemes a link in a note may open outside the app. */
const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:'])

/**
 * Tests whether a link, as written, is an absolute web or mail address.
 *
 * @param written - The link's address as the note wrote it.
 * @returns True for `https://…`, `http://…` and `mailto:…`.
 */
export function isWebAddress(written: string): boolean {
  try {
    return WEB_PROTOCOLS.has(new URL(written).protocol)
  } catch {
    return false
  }
}
