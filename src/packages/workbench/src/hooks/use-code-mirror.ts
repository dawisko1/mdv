import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { useEffect, useRef, type RefObject } from 'react'
import type { EditorFacade } from '@xmled/editor/abstractions'
import type { Preferences } from '@xmled/workspace/abstractions'
import { buildEditorExtensions } from '../codemirror/extensions'
import { useRelintOnWorkspaceChange } from './use-relint'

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

  const { documentId, preferences, editor } = options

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
        selection: { anchor: clampCaret(latest.current.caret, latest.current.content) },
        extensions: buildEditorExtensions({
          editor,
          documentId,
          preferences,
          onChange: (content) => latest.current.onChange(content),
          onCaret: (offset) => latest.current.onCaret(offset),
        }),
      }),
    })
    view.current = created
    created.focus()
    return () => {
      created.destroy()
      view.current = null
    }
  }, [documentId, editor, preferences])

  useEffect(() => {
    const current = view.current
    if (current && current.state.doc.toString() !== options.content) {
      current.dispatch({
        changes: { from: 0, to: current.state.doc.length, insert: options.content },
      })
    }
  }, [options.content])

  return host
}

/** Keeps a restored caret inside the document. */
function clampCaret(caret: number, content: string): number {
  return Math.max(0, Math.min(caret, content.length))
}
