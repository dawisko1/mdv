import { useEffect, useState } from 'react'
import { EditorTokens, type DocumentSlice } from '@xmled/editor/abstractions'
import { useService } from '../container/container-context'

/**
 * Follows which line of the file the held window begins on.
 *
 * The number is not always available the moment the window is: counting the
 * line breaks before a position two gigabytes in is a pass over two gigabytes,
 * and the reader asked to see the text, not to wait for a number. So the window
 * arrives without one, the count runs in the background, and this picks the
 * answer up when it lands (ADR 036).
 *
 * A view reacting to a domain announcement rather than the domain pushing into
 * a view: the editing domain says more lines are known and never learns that a
 * gutter exists (ADR 027).
 *
 * @param path - Document being shown.
 * @param window - Window currently held, absent for a document held whole.
 * @returns The line the window starts on, or `undefined` while it is unknown.
 */
export function useDocumentFirstLine(
  path: string,
  window: DocumentSlice | undefined,
): number | undefined {
  const editor = useService(EditorTokens.Facade)
  const [firstLine, setFirstLine] = useState(window?.firstLine)

  const start = window?.start
  const totalBytes = window?.totalBytes

  useEffect(() => {
    if (start === undefined || totalBytes === undefined) {
      setFirstLine(undefined)
      return undefined
    }
    let watching = true
    const ask = (): void => {
      void editor.lineAt(path, start, totalBytes).then((line) => {
        if (watching) {
          setFirstLine(line ?? undefined)
        }
      })
    }
    ask()
    // Asked again when the count moves on, because the first answer for a
    // window past the count is "not yet".
    const stop = editor.linesCounted.subscribe((counted) => {
      if (counted === path) {
        ask()
      }
    })
    return () => {
      watching = false
      stop()
    }
  }, [editor, path, start, totalBytes])

  return firstLine
}
