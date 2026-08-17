import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { IndexerTokens, type FileHit, type SearchOutcome } from '@xmled/indexer/abstractions'
import { NotificationTokens } from '@xmled/notifications/abstractions'
import { StorageTokens } from '@xmled/storage/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { Button, EmptyState, Field, Surface, Toolbar } from '@xmled/ui'
import { useOptionalService, useService } from '../container/container-context'
import styles from './search-view.module.css'

/** What the panel is looking for. */
type Scope = 'everywhere' | 'in-files' | 'file-names'

/** Identity reported with anything this view raises. */
const SEARCH_CODE = 'SEARCH'

/** How long typing settles before a search runs. */
const SETTLE_MS = 200

/**
 * Workspace-wide search and replace.
 *
 * A tab rather than a floating panel, so it can sit beside a document, be
 * dragged into another pane, opened twice with different queries, and closed
 * the way everything else closes (ADR 030).
 *
 * It finds through the indexer, which owns the corpus, and writes through
 * storage, which owns the files: the replacement is planned by one and applied
 * by the other, so neither grows a capability that is not its own.
 *
 * @returns The rendered search panel.
 */
export function SearchView(): ReactElement {
  const indexer = useOptionalService(IndexerTokens.Facade)
  const storage = useService(StorageTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const notifications = useService(NotificationTokens.Centre)

  const [scope, setScope] = useState<Scope>('everywhere')
  const [text, setText] = useState('')
  const [include, setInclude] = useState('')
  const [replacement, setReplacement] = useState('')
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null)
  const [files, setFiles] = useState<readonly FileHit[]>([])
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)

  const query = useMemo(
    () => ({ text, include: scope === 'in-files' ? include : '' }),
    [include, scope, text],
  )

  useEffect(() => {
    if (!indexer || query.text.trim().length === 0) {
      setOutcome(null)
      setFiles([])
      return undefined
    }
    // Settled rather than run on every keystroke: a search reads every document
    // in the workspace, and a half-typed word is not worth a full pass.
    const timer = setTimeout(() => {
      setBusy(true)
      void (
        scope === 'file-names'
          ? indexer.searchFiles(query).then(setFiles)
          : indexer.search(query).then(setOutcome)
      ).finally(() => setBusy(false))
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [indexer, query, revision, scope])

  const replaceEverywhere = useCallback(async (): Promise<void> => {
    if (!indexer) {
      return
    }
    const { plans, skipped } = await indexer.planReplacement(query, replacement)
    let written = 0
    let changed = 0
    const failures: string[] = []
    for (const plan of plans) {
      // `write` reports a failure by throwing rather than by returning a
      // refusal, so each document is guarded on its own: one unwritable file
      // must not silently swallow the rest of the replacement.
      try {
        await storage.write(plan.resource.locator, plan.contents)
        written += plan.replaced
        changed += 1
      } catch (failure) {
        failures.push(
          `${plan.resource.label}: ${failure instanceof Error ? failure.message : String(failure)}`,
        )
      }
    }
    if (skipped.length > 0) {
      // A document too large to hold cannot be given a whole new text, and
      // saying nothing would leave the user believing it had changed (ADR 034).
      notifications.warn(
        `Left ${skipped.length} large ${skipped.length === 1 ? 'document' : 'documents'} unchanged`,
        `${skipped.map((resource) => resource.label).join(', ')} — too large to replace in one pass`,
        SEARCH_CODE,
      )
    }
    if (failures.length > 0) {
      notifications.failure(
        `Could not replace in ${failures.length} ${failures.length === 1 ? 'document' : 'documents'}`,
        failures.join('\n'),
        SEARCH_CODE,
      )
    }
    if (changed > 0) {
      notifications.success(
        `Replaced ${written} ${written === 1 ? 'occurrence' : 'occurrences'}`,
        `${changed} ${changed === 1 ? 'document' : 'documents'} changed`,
        SEARCH_CODE,
      )
    }
    await workspace.refreshFiles()
    // The results describe a workspace that no longer exists: every document
    // just listed has had the text replaced out of it, so leaving them on
    // screen invites the user to replace again in files that no longer match.
    setRevision((current) => current + 1)
  }, [indexer, notifications, query, replacement, storage, workspace])

  if (!indexer) {
    return <EmptyState title="Search unavailable" hint="No corpus is installed in this host." />
  }

  return (
    <Surface className={styles.search}>
      <Toolbar title="Search" />
      <div className={styles.controls}>
        <div className={styles.scopes} role="group" aria-label="What to search">
          {SCOPES.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={scope === option.id}
              className={`${styles.scope} ${scope === option.id ? styles.current : ''}`}
              onClick={() => setScope(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Field
          label="Find"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Text to look for"
        />
        {scope === 'in-files' ? (
          <Field
            label="In files matching"
            value={include}
            onChange={(event) => setInclude(event.target.value)}
            placeholder="Part of a path, such as notes/"
          />
        ) : null}
        {scope !== 'file-names' ? (
          <div className={styles.replace}>
            <Field
              label="Replace with"
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
            />
            <Button
              variant="primary"
              disabled={busy || (outcome?.matched ?? 0) === 0}
              onClick={() => void replaceEverywhere()}
            >
              Replace all
            </Button>
          </div>
        ) : null}
      </div>
      <div className={styles.results}>
        {scope === 'file-names' ? (
          <FileResults hits={files} onOpen={(path) => void workspace.openPath(path)} />
        ) : (
          <TextResults
            outcome={outcome}
            onOpen={(path) => void workspace.openPath(path)}
            searching={busy}
          />
        )}
      </div>
    </Surface>
  )
}

/** The three things a person means by "search". */
const SCOPES: readonly { readonly id: Scope; readonly label: string }[] = [
  { id: 'everywhere', label: 'All documents' },
  { id: 'in-files', label: 'In files…' },
  { id: 'file-names', label: 'File names' },
]

/** Renders the matches found in document contents. */
function TextResults({
  outcome,
  onOpen,
  searching,
}: {
  readonly outcome: SearchOutcome | null
  readonly onOpen: (path: string) => void
  readonly searching: boolean
}): ReactElement {
  if (!outcome) {
    return <EmptyState title="Nothing searched yet" hint="Type something to look for." />
  }
  if (outcome.hits.length === 0) {
    return (
      <EmptyState
        title={searching ? 'Searching…' : 'No matches'}
        hint="Nothing in the workspace contains that."
      />
    )
  }
  return (
    <>
      <p className={styles.summary}>
        {outcome.matched} in {outcome.hits.length}{' '}
        {outcome.hits.length === 1 ? 'document' : 'documents'}
        {outcome.truncated ? ' (showing the first results)' : ''}
      </p>
      {outcome.hits.map((hit) => (
        <section key={hit.resource.id} className={styles.hit}>
          <h3 className={styles.file}>{hit.resource.label}</h3>
          {hit.matches.map((match) => (
            <button
              key={`${match.start}`}
              type="button"
              className={styles.match}
              onClick={() => onOpen(hit.resource.locator)}
            >
              <span className={styles.line}>{match.line}</span>
              <span className={styles.preview}>{match.preview.trim()}</span>
            </button>
          ))}
        </section>
      ))}
    </>
  )
}

/** Renders the documents whose name matched. */
function FileResults({
  hits,
  onOpen,
}: {
  readonly hits: readonly FileHit[]
  readonly onOpen: (path: string) => void
}): ReactElement {
  if (hits.length === 0) {
    return <EmptyState title="No files" hint="No document name contains that." />
  }
  return (
    <>
      {hits.map((hit) => (
        <button
          key={hit.resource.id}
          type="button"
          className={styles.match}
          onClick={() => onOpen(hit.resource.locator)}
        >
          <span className={styles.preview}>{hit.resource.label}</span>
          <span className={styles.line}>{hit.resource.locator}</span>
        </button>
      ))}
    </>
  )
}
