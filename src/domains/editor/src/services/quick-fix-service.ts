import { overlaps, type TextRange } from '@xmled/common'
import type { DiagnosticInput } from '../contracts'
import type { Diagnostic } from '../model'
import type { DiagnosticService } from './diagnostic-service'

/**
 * A replacement that resolves one finding.
 */
export interface QuickFix {
  /** Range replaced in the source. */
  readonly range: TextRange
  /** Text written in its place. */
  readonly replacement: string
  /** Text that was there before, kept so the outcome can be explained. */
  readonly original: string
  /** Rule that produced the finding. */
  readonly code: string
  /** What was wrong, in the words the diagnostic used. */
  readonly message: string
}

/**
 * What "fix everything" did.
 */
export interface FixOutcome {
  /** Document after every applicable fix was applied. */
  readonly content: string
  /** Fixes that were applied, in document order. */
  readonly applied: readonly QuickFix[]
  /** Findings left alone because nothing could be proposed for them. */
  readonly unfixable: number
}

/**
 * Applies every finding that carries an unambiguous correction.
 *
 * A finding is fixable when the rule that raised it proposed a replacement —
 * a misspelling, a repeated word, a sentence opening in lower case, the wrong
 * indefinite article. A broken reference is deliberately never fixed: the
 * editor cannot know which document was meant, and guessing would silently
 * rewrite a link to the wrong place.
 */
export class QuickFixService {
  /**
   * Creates the service.
   *
   * @param diagnostics - Aggregator every finding comes from.
   */
  public constructor(private readonly diagnostics: DiagnosticService) {}

  /**
   * Lists the corrections available for a document.
   *
   * @param input - Document under analysis.
   * @returns The fixes, in document order.
   */
  public fixesFor(input: DiagnosticInput): QuickFix[] {
    return this.diagnostics
      .collect(input)
      .filter(isFixable)
      .map((finding) => toFix(finding, input.source))
  }

  /**
   * Applies every available correction to a document.
   *
   * Replacements run from the end of the document backwards, so an earlier
   * range keeps its offsets while later ones are rewritten. Overlapping fixes
   * are dropped rather than stacked, because applying one invalidates the
   * text the other was computed against.
   *
   * @param input - Document under analysis.
   * @returns The corrected document and an account of what changed.
   */
  public fixAll(input: DiagnosticInput): FixOutcome {
    const findings = this.diagnostics.collect(input)
    const fixable = findings.filter(isFixable).map((finding) => toFix(finding, input.source))
    const ordered = [...fixable].sort((left, right) => right.range.start - left.range.start)

    const applied: QuickFix[] = []
    let content = input.source
    for (const fix of ordered) {
      if (applied.some((done) => overlaps(done.range, fix.range))) {
        continue
      }
      content = content.slice(0, fix.range.start) + fix.replacement + content.slice(fix.range.end)
      applied.push(fix)
    }

    return {
      content,
      applied: applied.reverse(),
      unfixable: findings.length - applied.length,
    }
  }
}

/**
 * Decides whether a finding can be corrected without guessing.
 *
 * @param finding - Finding to judge.
 * @returns True when a replacement is both proposed and safe to apply.
 */
export function isFixable(finding: Diagnostic): boolean {
  if (finding.source === 'link') {
    // A reference that resolves nowhere needs a decision only the author can
    // make; rewriting it to the nearest match would corrupt the graph.
    return false
  }
  const replacement = finding.suggestions?.[0]
  return replacement !== undefined && replacement.length > 0
}

/** Turns a finding into the replacement it proposed. */
function toFix(finding: Diagnostic, source: string): QuickFix {
  return {
    range: finding.range,
    replacement: finding.suggestions?.[0] ?? '',
    original: source.slice(finding.range.start, finding.range.end),
    code: finding.code ?? finding.source,
    message: finding.message,
  }
}
