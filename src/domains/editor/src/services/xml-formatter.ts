// noinspection TypeScriptRedundantGenericType

import { collapseWhitespace, err, indentOf, ok, type Result } from '@xmled/common'
import type { DocumentFormatter, DocumentParser } from '../contracts'
import { defaultFormatOptions, type FormatOptions, type XmlElement, type XmlNode } from '../model'

/**
 * Rewrites a document into a canonical, readable shape.
 *
 * Formatting is refused when the document does not parse cleanly: rewriting
 * broken markup would destroy the user's work rather than tidy it.
 */
export class XmlFormatter implements DocumentFormatter {
  /**
   * Creates the formatter.
   *
   * @param parser - Parser producing the tree to print.
   * @param defaults - Settings applied when a call passes no override.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly defaults: FormatOptions = defaultFormatOptions,
  ) {}

  /** {@inheritDoc DocumentFormatter.format} */
  public format(source: string, overrides?: Partial<FormatOptions>): Result<string, Error> {
    const tree = this.parser.parse(source)
    const fatal = tree.diagnostics.find((item) => item.severity === 'error')
    if (fatal) {
      return err(new Error(`Cannot format a document with syntax errors: ${fatal.message}`))
    }
    const options: FormatOptions = { ...this.defaults, ...overrides }
    const lines: string[] = []
    for (const node of significantNodes(tree.roots)) {
      this.printNode(node, 0, options, lines)
    }
    return ok(lines.join(options.endOfLine) + options.endOfLine)
  }

  /** Prints one node at the given depth. */
  private printNode(node: XmlNode, depth: number, options: FormatOptions, lines: string[]): void {
    if (node.kind === 'element') {
      this.printElement(node, depth, options, lines)
      return
    }
    if (node.kind === 'text') {
      lines.push(...wrapText(collapseWhitespace(node.text), depth, options))
      return
    }
    lines.push(`${indentOf(depth, options.indent)}${node.text}`)
  }

  /** Prints an element, choosing between the inline and the block shape. */
  private printElement(
    element: XmlElement,
    depth: number,
    options: FormatOptions,
    lines: string[],
  ): void {
    const children = significantNodes(element.children)
    if (options.preserveWhitespaceIn.includes(element.name)) {
      lines.push(this.renderVerbatim(element, depth, options))
      return
    }
    if (children.length === 0) {
      lines.push(...this.renderOpenTag(element, depth, options, true))
      return
    }
    const inline = this.renderInline(element, children, depth, options)
    if (inline) {
      lines.push(inline)
      return
    }
    lines.push(...this.renderOpenTag(element, depth, options, false))
    for (const child of children) {
      this.printNode(child, depth + 1, options, lines)
    }
    lines.push(`${indentOf(depth, options.indent)}</${element.name}>`)
  }

  /** Renders `<tag …>` on one line, or one attribute per line when too wide. */
  private renderOpenTag(
    element: XmlElement,
    depth: number,
    options: FormatOptions,
    empty: boolean,
  ): string[] {
    const indent = indentOf(depth, options.indent)
    const terminator = empty && options.selfCloseEmpty ? ' />' : '>'
    const attributes = element.attributes.map(renderAttribute)
    const single = `${indent}<${element.name}${attributes.map((a) => ` ${a}`).join('')}${terminator}`
    if (single.length <= options.maxLineWidth || attributes.length === 0) {
      return empty && !options.selfCloseEmpty ? [`${single}</${element.name}>`] : [single]
    }
    const inner = indentOf(depth + 1, options.indent)
    return [
      `${indent}<${element.name}`,
      ...attributes.map((attribute) => `${inner}${attribute}`),
      `${indent}${terminator.trimStart()}`,
    ]
  }

  /** Renders `<tag>text</tag>` when the element holds one short text child. */
  private renderInline(
    element: XmlElement,
    children: readonly XmlNode[],
    depth: number,
    options: FormatOptions,
  ): string | null {
    const only = children[0]
    if (children.length !== 1 || only?.kind !== 'text') {
      return null
    }
    const indent = indentOf(depth, options.indent)
    const attributes = element.attributes
      .map((attribute) => ` ${renderAttribute(attribute)}`)
      .join('')
    const line = `${indent}<${element.name}${attributes}>${collapseWhitespace(only.text)}</${element.name}>`
    return line.length <= options.maxLineWidth ? line : null
  }

  /** Reproduces the children of a whitespace-sensitive element verbatim. */
  private renderVerbatim(element: XmlElement, depth: number, options: FormatOptions): string {
    const indent = indentOf(depth, options.indent)
    const attributes = element.attributes
      .map((attribute) => ` ${renderAttribute(attribute)}`)
      .join('')
    if (!element.closeTagRange) {
      return `${indent}<${element.name}${attributes} />`
    }
    const inner = element.children
      .map((child) => (child.kind === 'element' ? '' : child.text))
      .join('')
    return `${indent}<${element.name}${attributes}>${inner}</${element.name}>`
  }
}

/** Renders one attribute, preferring double quotes. */
function renderAttribute(attribute: { name: string; value: string; quote?: string }): string {
  const quote = attribute.value.includes('"') ? "'" : '"'
  return `${attribute.name}=${quote}${attribute.value}${quote}`
}

/** Drops whitespace-only text nodes, which carry no information to print. */
function significantNodes(nodes: readonly XmlNode[]): XmlNode[] {
  return nodes.filter((node) => node.kind !== 'text' || !node.blank)
}

/** Breaks prose into lines that fit the configured width. */
function wrapText(text: string, depth: number, options: FormatOptions): string[] {
  const indent = indentOf(depth, options.indent)
  const limit = Math.max(20, options.maxLineWidth - indent.length)
  const lines: string[] = []
  let current = ''
  for (const word of text.split(' ')) {
    if (current.length === 0) {
      current = word
    } else if (current.length + 1 + word.length <= limit) {
      current = `${current} ${word}`
    } else {
      lines.push(`${indent}${current}`)
      current = word
    }
  }
  if (current.length > 0) {
    lines.push(`${indent}${current}`)
  }
  return lines
}
