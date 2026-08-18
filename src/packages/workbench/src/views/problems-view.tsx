import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { EditorTokens, type Diagnostic } from '@xmled/editor/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import styles from './problems-view.module.css'

/** The identifier the problems tab is opened under. */
export const PROBLEMS_VIEW = 'problems'

/**
 * One finding, with enough around it to act on without opening anything.
 */
interface Problem {
  /** Document it was found in. */
  readonly path: string
  /** Line it sits on, counting from one. */
  readonly line: number
  /** Offset in the held text, for putting the caret there. */
  readonly offset: number
  /**
   * Byte offset in the file, when the finding came from a sweep.
   *
   * A finding four million lines away has no offset into the window at all, so
   * reaching it is an intent the workspace translates into moving the window —
   * not a caret the view can set itself (ADR 034, ADR 040).
   */
  readonly byte?: number
  /** The line itself, so the list can be read on its own. */
  readonly snippet: string
  /** The finding. */
  readonly diagnostic: Diagnostic
}

/** What one document turned out to have wrong with it. */
interface Checked {
  /** Its findings. */
  readonly problems: readonly Problem[]
  /** True when the whole document was checked and every finding kept. */
  readonly complete: boolean
}

/** Everything found, and what it adds up to. */
interface Survey {
  /** Findings, in document order. */
  readonly problems: readonly Problem[]
  /** How many of each rule, worst first. */
  readonly byRule: readonly (readonly [string, number])[]
  /** How many documents have at least one. */
  readonly documents: number
  /** True when some document could not be checked all the way through. */
  readonly partial: boolean
}

/**
 * Every problem in the workspace, and where to fix it.
 *
 * The error count in the status bar states a number and answers nothing. The
 * question behind it is always *which* — so the count opens this, and this is
 * built to be worked through: grouped by document, each finding on its own line
 * with the text around it, and every one of them a way to get to the caret that
 * produced it (ADR 038).
 *
 * @returns The rendered view.
 */
export function ProblemsView(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const editor = useService(EditorTokens.Facade)
  const state = useWorkspaceState()
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [looking, setLooking] = useState(true)

  const root = state.root

  useEffect(() => {
    let watching = true
    setLooking(true)
    void surveyWorkspace(editor, root).then((found) => {
      if (watching) {
        setSurvey(found)
        setLooking(false)
      }
    })
    return () => {
      watching = false
    }
    // Re-run when something is saved: the point of a problems list is that it
    // shrinks as you work through it.
  }, [editor, root, state.buffers])

  const grouped = useMemo(() => groupByDocument(survey?.problems ?? []), [survey])

  if (looking && !survey) {
    return <p className={styles.empty}>Looking through the workspace…</p>
  }
  if (!survey || survey.problems.length === 0) {
    return <p className={styles.empty}>No problems found.</p>
  }

  return (
    <div className={styles.view}>
      <Breakdown survey={survey} />
      <ul className={styles.documents}>
        {[...grouped].map(([path, problems]) => (
          <li key={path}>
            <div className={styles.documentHead}>
              <span className={styles.path}>{nameOf(path)}</span>
              <span className={styles.count}>{problems.length}</span>
              <button
                type="button"
                className={styles.fix}
                title="Apply every correction this document can take without guessing"
                onClick={() => void fixDocument(workspace, path)}
              >
                Fix all here
              </button>
            </div>
            <ul className={styles.problems}>
              {problems.map((problem) => (
                <li key={`${problem.offset}:${problem.diagnostic.message}`}>
                  <button
                    type="button"
                    className={styles.problem}
                    onClick={() => void reveal(workspace, problem)}
                  >
                    <span className={styles[problem.diagnostic.severity]}>
                      {problem.diagnostic.severity === 'error' ? '●' : '▲'}
                    </span>
                    <span className={styles.line}>{problem.line}</span>
                    <span className={styles.message}>{problem.diagnostic.message}</span>
                    <span className={styles.snippet}>{problem.snippet}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The shape of the problem set, before the list of it.
 *
 * @param props - The survey to summarise.
 * @returns The rendered breakdown.
 */
function Breakdown({ survey }: { readonly survey: Survey }): ReactElement {
  const worst = Math.max(...survey.byRule.map(([, count]) => count), 1)
  return (
    <div className={styles.breakdown}>
      <p className={styles.headline}>
        {survey.problems.length} problem{survey.problems.length === 1 ? '' : 's'} in{' '}
        {survey.documents} document{survey.documents === 1 ? '' : 's'}
      </p>
      {survey.partial ? (
        <p className={styles.caveat}>
          A document was too large to finish checking, so there may be more than this.
        </p>
      ) : null}
      <ul className={styles.rules}>
        {survey.byRule.map(([rule, count]) => (
          <li key={rule} className={styles.rule}>
            <span className={styles.ruleName}>{rule}</span>
            <span className={styles.ruleCount}>{count}</span>
            {/* Which rule is doing the damage, at a glance: one fix to a rule
                that recurs is worth more than twenty to scattered ones. */}
            <div
              className={styles.ruleBar}
              style={{ ['--xm-rule-fill' as string]: `${(count / worst) * 100}%` }}
              aria-hidden="true"
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What the survey needs from the editing domain, and nothing more. */
interface Surveying {
  list(root: string): Promise<readonly { readonly path: string }[]>
  open(path: string): Promise<{
    readonly id: string
    readonly content: string
    readonly window?: { readonly totalBytes: number }
  } | null>
  diagnose(documentId: string, source: string): readonly Diagnostic[]
  diagnoseInFile(
    documentId: string,
    path: string,
    totalBytes: number,
  ): Promise<{
    readonly findings: readonly {
      readonly diagnostic: Diagnostic
      readonly line: number
      readonly snippet: string
      readonly byte: number
    }[]
    readonly complete: boolean
  }>
}

/** Reads every document under the root and collects what the editor finds. */
async function surveyWorkspace(editor: Surveying, root: string): Promise<Survey> {
  const problems: Problem[] = []
  const rules = new Map<string, number>()
  const paths = new Set<string>()
  let partial = false
  for (const descriptor of await editor.list(root)) {
    const document = await editor.open(descriptor.path)
    if (!document) {
      continue
    }
    // The strategy chooses. Checking the buffer of a document held a window at
    // a time reports the problems of the viewport as the problems of the file,
    // and a clean report is exactly what this list is opened to see (ADR 039).
    const found = document.window
      ? await checkWholeFile(editor, document.id, descriptor.path, document.window.totalBytes)
      : {
          problems: editor
            .diagnose(document.id, document.content)
            .map((diagnostic) => describe(descriptor.path, document.content, diagnostic)),
          complete: true,
        }
    partial ||= !found.complete
    for (const problem of found.problems) {
      problems.push(problem)
      paths.add(descriptor.path)
      const rule = problem.diagnostic.code ?? problem.diagnostic.source
      rules.set(rule, (rules.get(rule) ?? 0) + 1)
    }
  }
  return {
    problems,
    byRule: [...rules].sort((left, right) => right[1] - left[1]),
    documents: paths.size,
    partial,
  }
}

/**
 * Walks a document too large to hold and places its findings in the file.
 *
 * The findings come back with lines already counted against the document, which
 * is the only coordinate that means anything here: an offset into a piece is an
 * offset into something that does not exist outside the sweep (ADR 039).
 */
async function checkWholeFile(
  editor: Surveying,
  documentId: string,
  path: string,
  totalBytes: number,
): Promise<Checked> {
  const sweep = await editor.diagnoseInFile(documentId, path, totalBytes)
  return {
    problems: sweep.findings.map((finding) => ({
      path,
      // Zero, because there is no offset into the held text for a position the
      // window does not cover. The byte offset is what reaches it.
      offset: 0,
      byte: finding.byte,
      line: finding.line,
      snippet: finding.snippet,
      diagnostic: finding.diagnostic,
    })),
    complete: sweep.complete,
  }
}

/** Turns one finding into a line of the list. */
function describe(path: string, source: string, diagnostic: Diagnostic): Problem {
  const offset = diagnostic.range.start
  const from = source.lastIndexOf('\n', Math.max(0, offset - 1)) + 1
  const to = source.indexOf('\n', offset)
  return {
    path,
    offset,
    line: source.slice(0, offset).split('\n').length,
    snippet: source.slice(from, to === -1 ? source.length : to).trim(),
    diagnostic,
  }
}

/** What acting on a problem needs from the workspace. */
interface Acting {
  openPath(path: string): Promise<{ readonly documentId: string } | null>
  setCaret(documentId: string, caret: number): void
  revealByte(documentId: string, byte: number): Promise<void>
  fixAll(documentId: string): Promise<unknown>
  save(documentId: string): Promise<void>
}

/**
 * Opens the document and puts the caret on the finding.
 *
 * A finding from a sweep is a position in the *file*, which for a document held
 * a window at a time may be nowhere near what the editor holds. Asking the
 * workspace to reveal the byte is an intent: it moves the window and places the
 * caret, and this view never learns that either happened (ADR 027, ADR 040).
 */
async function reveal(workspace: Acting, problem: Problem): Promise<void> {
  const tab = await workspace.openPath(problem.path)
  if (!tab) {
    return
  }
  if (problem.byte === undefined) {
    workspace.setCaret(tab.documentId, problem.offset)
    return
  }
  await workspace.revealByte(tab.documentId, problem.byte)
}

/** Corrects one document from the list, without leaving it. */
async function fixDocument(workspace: Acting, path: string): Promise<void> {
  const tab = await workspace.openPath(path)
  if (!tab) {
    return
  }
  await workspace.fixAll(tab.documentId)
  await workspace.save(tab.documentId)
}

/** Groups the findings by the document they were found in. */
function groupByDocument(problems: readonly Problem[]): ReadonlyMap<string, readonly Problem[]> {
  const grouped = new Map<string, Problem[]>()
  for (const problem of problems) {
    grouped.set(problem.path, [...(grouped.get(problem.path) ?? []), problem])
  }
  return grouped
}

/** The file name of a path, for a heading a person reads. */
function nameOf(path: string): string {
  return path.split(/[\\/]/u).at(-1) ?? path
}
