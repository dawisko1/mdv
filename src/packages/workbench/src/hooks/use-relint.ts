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
 * Subscribing to the event lane rather than to the link viewer keeps this
 * honest about what it is waiting for — something happened that a diagnostic
 * might have an opinion about — and works whether or not the graph is
 * installed (ADR 027). The four events are listed one by one rather than
 * iterated: their payloads differ, and an array of them would erase the type
 * that makes `subscribe` safe.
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
    const stops = [
      events.subscribe(Events.NodeCreated, relint),
      events.subscribe(Events.NodeRemoved, relint),
      events.subscribe(Events.NodeMoved, relint),
      events.subscribe(Events.DocumentSaved, relint),
    ]
    return () => stops.forEach((stop) => stop())
  }, [events, view])
}
