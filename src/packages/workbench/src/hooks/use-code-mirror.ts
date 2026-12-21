import { foldedRanges, unfoldEffect } from '@codemirror/language'
import { EditorState, type StateEffect } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { useEffect, useRef, type RefObject } from 'react'
import type { EditorFacade } from '@mdv/editor/abstractions'
import type { Preferences } from '@mdv/workspace/abstractions'
import { buildEditorExtensions } from '../codemirror/extensions'
import { editorOffsetOf, textOf, textOffsetOf } from '../codemirror/line-endings'
import { useRelintOnWorkspaceChange } from './use-relint'

/** How long scrolling settles before the visible range is reported. */
const REVEAL_SETTLE_MS = 120

/**
 * Inputs of {@link useCodeMirror}.
 */
export interface CodeMirrorOptions {
  /** Document being edited. */
  readonly documentId: string
  /** Text the editor should show. */
  readonly content: string
  /** Caret offset applied when the editor mounts. */
  readonly caret: number
  /** Facade backing completion, diagnostics, and tag pairing. */
  readonly editor: EditorFacade
  /** User settings driving the extension set. */
  readonly preferences: Preferences
  /** Called on every document change. */
  readonly onChange: (content: string) => void
  /** Called whenever the caret moves. */
  readonly onCaret: (offset: number) => void
  /**
   * Called with the middle of the visible range as the reader scrolls.
   *
   * A document held a window at a time has to page as the reader moves through
   * it, and scrolling is how they move furthest: the caret can sit still while
   * the viewport travels the length of the file (ADR 034). Absent for a host
   * that does not window anything.
   */
  readonly onReveal?: (offset: number) => void
  /**
   * Called with the offset of the first visible line as the reader scrolls.
   *
   * What a preview beside the editor follows, so both show the same part of
   * the document.
   */
  readonly onScroll?: (offset: number) => void
  /**
   * Moves the held window to a fraction of the document.
   *
   * What the document-wide movement keys mean once the editor no longer holds
   * the document: the end of the text is not the end of the file (ADR 034).
   */
  readonly onJump?: (fraction: number) => void
  /**
   * Opens the search that can see the whole document.
   *
   * Absent for a document held whole, where CodeMirror's own search sees
   * everything there is (ADR 036).
   */
  readonly onFind?: () => void
  /**
   * True when the text is a window of a larger document.
   *
   * A fragment cannot be checked for completeness: the element the window opens
   * inside is closed somewhere the editor is not holding (ADR 034).
   */
  readonly partial?: boolean
  /**
   * Document line the held text begins on.
   *
   * Absent for a document held whole, and for a window whose line number the
   * count has not reached yet (ADR 036).
   */
  readonly firstLine?: number
}

/**
 * Mounts a CodeMirror editor into a DOM node and keeps it in sync.
 *
 * The hook owns every imperative call, which leaves the component that uses it
 * with nothing but markup.
 *
 * @param options - Document, settings, and callbacks of the editor.
 * @returns The ref to attach to the hosting element.
 */
export function useCodeMirror(options: CodeMirrorOptions): RefObject<HTMLDivElement> {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const latest = useRef(options)
  latest.current = options
  const settling = useRef(0)

  const { documentId, preferences, editor, partial, firstLine } = options

  // A diagnostic can go stale without this document changing: resolving a
  // broken link creates a file elsewhere, and every other open tab still shows
  // the old squiggle until something makes it look again.
  useRelintOnWorkspaceChange(view)

  useEffect(() => {
    const parent = host.current
    if (!parent) {
      return undefined
    }
    const created = new EditorView({
      parent,
      state: EditorState.create({
        doc: latest.current.content,
        extensions: buildEditorExtensions({
          editor,
          documentId,
          preferences,
          content: latest.current.content,
          ...(partial === undefined ? {} : { partial }),
          ...(firstLine === undefined ? {} : { firstLine }),
          onChange: (content) => latest.current.onChange(content),
          onCaret: (offset) => latest.current.onCaret(offset),
          onJump: (fraction) => latest.current.onJump?.(fraction),
          onFind: () => latest.current.onFind?.(),
          onViewport: (offset) => {
            // Settled: scrolling fires this continuously, and paging a window
            // is a read. One report once the reader stops is enough.
            window.clearTimeout(settling.current)
            settling.current = window.setTimeout(() => {
              latest.current.onReveal?.(offset)
            }, REVEAL_SETTLE_MS)
          },
        }),
      }),
    })
    view.current = created
    created.focus()
    // Placed after the state exists rather than in it: the offset the workspace
    // holds counts the text as stored, and only a built document can say where
    // that is — the conversion needs its lines.
    const opening = editorOffsetOf(created.state, latest.current.caret)
    created.dispatch({ selection: { anchor: opening } })
    // A caret placed in the initial state is not scrolled to. Opening at an
    // element chosen in the outline therefore left the viewport at the top of
    // the document, and in a long one the caret was nowhere in sight — the
    // click looked as though it had done nothing.
    revealCaret(created, opening)
    const reportScroll = (): void => {
      // In the stored text's offsets, as everything outside the editor counts
      // them: a CRLF file has one more character per line than the editor sees.
      const top = created.lineBlockAtHeight(created.scrollDOM.scrollTop).from
      latest.current.onScroll?.(textOffsetOf(created.state, top))
    }
    created.scrollDOM.addEventListener('scroll', reportScroll, { passive: true })
    return () => {
      created.scrollDOM.removeEventListener('scroll', reportScroll)
      window.clearTimeout(settling.current)
      created.destroy()
      view.current = null
    }
  }, [documentId, editor, preferences, partial, firstLine])

  useEffect(() => {
    const current = view.current
    // Compared using the document's own line endings: joining with a bare
    // newline when the file uses a carriage return pair makes every such
    // document look changed the moment it opens.
    if (current && textOf(current.state) !== options.content) {
      current.dispatch({
        changes: { from: 0, to: current.state.doc.length, insert: options.content },
      })
    }
  }, [options.content])

  useEffect(() => {
    const current = view.current
    if (!current) {
      return
    }
    const caret = editorOffsetOf(current.state, options.caret)
    // Only when it actually differs: the editor reports every caret move back
    // to the workspace, and answering that report would be a loop.
    if (caret !== current.state.selection.main.head) {
      current.dispatch({ selection: { anchor: caret } })
      revealCaret(current, caret)
    }
  }, [options.caret])

  return host
}

/**
 * Brings a position into view, opening whatever is hiding it.
 *
 * Centred rather than merely on screen, because the caller is usually arriving
 * from somewhere else — the outline, a search result — and wants to see what
 * surrounds the position rather than find it pinned against an edge. Folded
 * ranges are opened first: scrolling to a position inside a collapsed element
 * shows the collapsed line, which is not what was asked for.
 *
 * @param view - Editor to scroll.
 * @param at - Offset to reveal.
 */
function revealCaret(view: EditorView, at: number): void {
  view.dispatch({
    effects: [...concealing(view, at), EditorView.scrollIntoView(at, { y: 'center' })],
  })
}

/**
 * Finds the folds hiding a position, as the effects that would open them.
 *
 * @param view - Editor to inspect.
 * @param at - Offset that should become visible.
 * @returns One unfold effect per range covering the offset.
 */
function concealing(view: EditorView, at: number): StateEffect<unknown>[] {
  const opening: StateEffect<unknown>[] = []
  const folded = foldedRanges(view.state)
  folded.between(at, at, (from, to) => {
    opening.push(unfoldEffect.of({ from, to }))
  })
  return opening
}
