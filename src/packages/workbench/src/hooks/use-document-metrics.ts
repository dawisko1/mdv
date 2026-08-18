import { useEffect, useState } from 'react'
import {
  EditorTokens,
  type DocumentProblems,
  type DocumentMetrics,
  type DocumentSlice,
} from '@xmled/editor/abstractions'
import { useService } from '../container/container-context'

/**
 * Measures the document in focus, whichever way it is being held.
 *
 * The strategy chooses. A document held whole is measured from the text in hand
 * and the answer is there immediately; a document held a window at a time cannot
 * be measured that way at all, so the answer is `null` until a pass over the file
 * has produced one (ADR 039).
 *
 * `null` is not "nothing" — it is "not yet", and the caller has to show the
 * difference. A word count of the window would be the wrong answer wearing the
 * right answer's clothes.
 *
 * @param path - Where the document lives.
 * @param content - Text currently held.
 * @param window - Which part of the document that text is, when it is part.
 * @returns The measurements, or `null` while they are being taken.
 */
export function useDocumentMetrics(
  path: string,
  content: string,
  window: DocumentSlice | undefined,
): DocumentMetrics | null {
  const editor = useService(EditorTokens.Facade)
  const [metrics, setMetrics] = useState<DocumentMetrics | null>(null)

  useEffect(() => {
    let watching = true
    const ask = (): void => {
      const answer = editor.metricsOf(path, content, window)
      if (watching) {
        setMetrics(answer)
      }
    }
    ask()
    // Asked again when a pass finishes, because the first answer for a document
    // too large to hold is always "not yet".
    const stop = editor.metricsMeasured.subscribe((measured) => {
      if (measured === path) {
        ask()
      }
    })
    return () => {
      watching = false
      stop()
    }
  }, [editor, path, content, window])

  return metrics
}

/**
 * Reports what is wrong with the document in focus, whichever way it is held.
 *
 * The same shape as {@link useDocumentMetrics} and for the same reason: the
 * findings of a window are the findings of a window, and a short problems list
 * looks exactly like a clean one (ADR 039).
 *
 * @param documentId - Document being checked.
 * @param path - Where it lives.
 * @param content - Text currently held.
 * @param window - Which part of the document that text is, when it is part.
 * @returns The findings, or `null` while a sweep is running.
 */
export function useDocumentProblems(
  documentId: string,
  path: string,
  content: string,
  window: DocumentSlice | undefined,
): DocumentProblems | null {
  const editor = useService(EditorTokens.Facade)
  const [problems, setProblems] = useState<DocumentProblems | null>(null)

  useEffect(() => {
    let watching = true
    const ask = (): void => {
      const answer = editor.problemsOf(documentId, path, content, window)
      if (watching) {
        setProblems(answer)
      }
    }
    ask()
    const stop = editor.documentsChecked.subscribe((checked) => {
      if (checked === path) {
        ask()
      }
    })
    return () => {
      watching = false
      stop()
    }
  }, [editor, documentId, path, content, window])

  return problems
}
