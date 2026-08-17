import { forceLinting } from '@codemirror/lint'
import type { EditorView } from '@codemirror/view'
import { useEffect, type RefObject } from 'react'
import { Events, EventTokens } from '@xmled/events/abstractions'
import { useService } from '../container/container-context'

/**
 * Re-runs the linter when the workspace changes underneath a document.
 *
 * A broken reference is a statement about the *workspace*, not about the text
 * in front of you: `<reference to="api"/>` is wrong until `api.xml` exists, and
 * right the moment it does. CodeMirror only re-lints when its own document
 * changes, so every other open tab kept its squiggle until it was typed in.
 *
 * The cue is the index announcing that it changed, not storage announcing that
 * a file did. Indexing a created file is asynchronous, so re-linting on the
 * storage fact ran first and re-read the index it was already holding — the
 * squiggle survived its own fix. Subscribing to the event lane rather than to
 * the link viewer keeps the workbench working whether or not that domain is
 * installed (ADR 027).
 *
 * @param view - The editor to re-lint, once it exists.
 */
export function useRelintOnWorkspaceChange(view: RefObject<EditorView | null>): void {
  const events = useService(EventTokens.Bus)

  useEffect(() => {
    const relint = (): void => {
      const editor = view.current
      if (editor) {
        forceLinting(editor)
      }
    }
    const stop = events.subscribe(Events.ReferencesIndexed, relint)
    return stop
  }, [events, view])
}
