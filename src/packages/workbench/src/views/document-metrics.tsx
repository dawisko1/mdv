import type { ReactElement } from 'react'
import type { DocumentMetrics } from '@xmled/editor/abstractions'
import { useDocumentInFocus } from '../hooks/use-document-in-focus'
import { useDocumentMetrics } from '../hooks/use-document-metrics'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import styles from './document-metrics.module.css'

/** The identifier the metrics tab is opened under. */
export const METRICS_VIEW = 'metrics'

/**
 * One reading, and how to say it.
 */
interface Reading {
  /** What it counts. */
  readonly label: string
  /** How many. */
  readonly value: number
  /** True when the number is an estimate rather than a count. */
  readonly approximate?: boolean
}

/**
 * The readings of a document, in the order someone would ask for them.
 *
 * @param metrics - What was measured.
 * @returns The readings to show.
 */
function readingsOf(metrics: DocumentMetrics): readonly Reading[] {
  return [
    { label: 'Lines', value: metrics.lines },
    { label: 'Words', value: metrics.words },
    { label: 'Characters', value: metrics.characters },
    { label: 'Characters of text', value: metrics.textCharacters },
    { label: 'Elements', value: metrics.tags },
    { label: 'Distinct elements', value: metrics.elementNames },
    { label: 'Attributes', value: metrics.attributes },
    { label: 'LLM tokens', value: metrics.estimatedTokens, approximate: true },
  ]
}

/**
 * Full metrics of the active document, as a tab of its own.
 *
 * A tab rather than a panel for the same reason the graph is one: it can be
 * dragged, split beside the document and closed like anything else (ADR 030).
 *
 * @returns The rendered view.
 */
export function DocumentMetricsView(): ReactElement {
  const state = useWorkspaceState()
  // Not the active tab: this view is one, so asking which tab is active would
  // get itself and report that nothing is open (ADR 038).
  const tab = useDocumentInFocus()
  const buffer = tab ? state.buffers[tab.documentId] : undefined
  // Never measured off the buffer: for a document held a window at a time the
  // buffer is the viewport, and its size is not the document's (ADR 039).
  const metrics = useDocumentMetrics(tab?.path ?? '', buffer?.content ?? '', buffer?.window)

  if (!tab || !buffer) {
    return <p className={styles.empty}>Open a document to measure it.</p>
  }
  if (!metrics) {
    // Not "nothing" — "not yet". Showing the window's counts here would be the
    // wrong answer wearing the right answer's clothes (ADR 039).
    return <p className={styles.empty}>Measuring {tab.title}…</p>
  }
  const readings = readingsOf(metrics)
  const widest = Math.max(...readings.map((reading) => reading.value), 1)

  return (
    <div className={styles.view}>
      <h2 className={styles.title}>{tab.title}</h2>
      {buffer.window ? (
        <p className={styles.caveat}>
          Measured over the whole file, not the part currently loaded.
        </p>
      ) : null}
      <dl className={styles.readings}>
        {readings.map((reading) => (
          <div key={reading.label} className={styles.reading}>
            <dt className={styles.label}>
              {reading.label}
              {reading.approximate ? <span className={styles.approx}> (approx.)</span> : null}
            </dt>
            <dd className={styles.value}>{reading.value.toLocaleString()}</dd>
            {/* A bar per reading, on one shared scale. The counts are of
                different things, so the bars compare magnitudes and nothing
                more — which is what a glance is for. */}
            <div
              className={styles.bar}
              style={{ ['--xm-metric-fill' as string]: `${(reading.value / widest) * 100}%` }}
              aria-hidden="true"
            />
          </div>
        ))}
      </dl>
      <p className={styles.note}>
        Token counts are an estimate. Every model tokenises differently, so treat this as a budget
        rather than a bill.
      </p>
    </div>
  )
}

/**
 * The one-line summary shown at the end of the status bar.
 *
 * @param metrics - What was measured.
 * @returns The line to show.
 */
export function metricsSummary(metrics: DocumentMetrics): string {
  return `${metrics.lines.toLocaleString()} ln · ${metrics.words.toLocaleString()} w · ~${metrics.estimatedTokens.toLocaleString()} tok`
}

/**
 * The full set, for the tooltip that opens on hover.
 *
 * @param metrics - What was measured.
 * @returns One reading per line.
 */
export function metricsDetail(metrics: DocumentMetrics): string {
  return readingsOf(metrics)
    .map(
      (reading) =>
        `${reading.label}${reading.approximate ? ' (approx.)' : ''}: ${reading.value.toLocaleString()}`,
    )
    .join('\n')
}
