import type { TextRange } from '@mdv/common'
import type { Diagnostic } from './diagnostic'

/**
 * Category of a block of a Markdown document.
 */
export type MarkdownBlockKind =
  | 'front-matter'
  | 'heading'
  | 'paragraph'
  | 'code'
  | 'list-item'
  | 'quote'
  | 'table'
  | 'html'
  | 'thematic-break'

/**
 * One block of a Markdown document: the unit folding, cutting and the outline
 * reason about.
 */
export interface MarkdownBlock {
  /** Category of the block. */
  readonly kind: MarkdownBlockKind
  /** Range covering the block, from its first character to the end of its last line. */
  readonly range: TextRange
}

/**
 * A heading, written `## Title` or underlined with `===` / `---`.
 */
export interface MarkdownHeading extends MarkdownBlock {
  readonly kind: 'heading'
  /** Level from 1 to 6. */
  readonly level: number
  /** Heading text, markers and surrounding whitespace removed. */
  readonly text: string
  /**
   * Anchor the heading answers to, as GitHub derives it: lower case, spaces as
   * hyphens, punctuation dropped, `-1`, `-2` appended to repeats.
   */
  readonly slug: string
  /** Range of the heading text. */
  readonly textRange: TextRange
  /** Range of the `#` run of an ATX heading, or of the underline of a setext one. */
  readonly markerRange: TextRange
  /** How the heading was written. */
  readonly style: 'atx' | 'setext'
}

/**
 * A fenced or indented code block.
 */
export interface MarkdownCodeBlock extends MarkdownBlock {
  readonly kind: 'code'
  /** The fence written, or `indent` for an indented block. */
  readonly fence: string
  /** Language named after the opening fence, empty when none. */
  readonly language: string
  /** Range of the opening fence line, absent for an indented block. */
  readonly openRange?: TextRange
  /** Range of the closing fence line, absent when the block is never closed. */
  readonly closeRange?: TextRange
  /** Range of the code between the fences. */
  readonly contentRange: TextRange
}

/**
 * How a link was written.
 */
export type MarkdownLinkStyle = 'wiki' | 'inline' | 'image' | 'definition' | 'autolink'

/**
 * A link written in a document: `[[target#anchor|label]]`, `[label](target)`,
 * `![alt](src)`, `[ref]: target` or `<https://…>`.
 */
export interface MarkdownLink {
  /** How the link was written. */
  readonly style: MarkdownLinkStyle
  /** Destination as written, without the anchor part. */
  readonly target: string
  /** Part after `#`, absent when the link names no anchor. */
  readonly anchor?: string
  /** Visible text of the link. */
  readonly label: string
  /** Range covering the whole link. */
  readonly range: TextRange
  /** Range of the destination as written, anchor included. */
  readonly destinationRange: TextRange
  /** Range of the destination without the anchor. */
  readonly targetRange: TextRange
}

/**
 * A stretch of natural language, the only text the language check reads.
 *
 * Code, link destinations, URLs and inline HTML are cut out, so a stretch is
 * always something the document says in words.
 */
export interface MarkdownProse {
  /** The words. */
  readonly text: string
  /** Range of the stretch in the source. */
  readonly range: TextRange
}

/**
 * An inline `#tag`.
 */
export interface MarkdownTag {
  /** Tag name without the `#`. */
  readonly name: string
  /** Range of the tag, `#` included. */
  readonly range: TextRange
}

/**
 * Result of parsing one Markdown document.
 */
export interface MarkdownTree {
  /** Source the tree was produced from, as {@link readableSource} reads it. */
  readonly source: string
  /** Every block, in source order. */
  readonly blocks: readonly MarkdownBlock[]
  /** Every heading, in source order. */
  readonly headings: readonly MarkdownHeading[]
  /** Every code block, in source order. */
  readonly codeBlocks: readonly MarkdownCodeBlock[]
  /** Every link, in source order. */
  readonly links: readonly MarkdownLink[]
  /** Every stretch of prose, in source order. */
  readonly prose: readonly MarkdownProse[]
  /** Every inline tag, in source order. */
  readonly tags: readonly MarkdownTag[]
  /** Structural problems found while parsing. */
  readonly diagnostics: readonly Diagnostic[]
}

/**
 * Narrows a block to a heading.
 *
 * @param block - Block to test.
 * @returns True when the block is a heading.
 */
export function isHeading(block: MarkdownBlock): block is MarkdownHeading {
  return block.kind === 'heading'
}

/**
 * Narrows a block to a code block.
 *
 * @param block - Block to test.
 * @returns True when the block is a code block.
 */
export function isCodeBlock(block: MarkdownBlock): block is MarkdownCodeBlock {
  return block.kind === 'code'
}
