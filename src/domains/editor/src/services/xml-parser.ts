import { isBlank, range, type TextRange } from '@xmled/common'
import type { DocumentParser } from '../contracts'
import type {
  Diagnostic,
  XmlAttribute,
  XmlDocumentTree,
  XmlElement,
  XmlNode,
  XmlToken,
} from '../model'
import { XmlScanner } from './xml-scanner'

interface OpenElement {
  readonly name: string
  readonly attributes: XmlAttribute[]
  readonly children: XmlNode[]
  readonly openTagRange: TextRange
  readonly nameRange: TextRange
  readonly depth: number
}

interface ParseState {
  readonly source: string
  readonly tokens: readonly XmlToken[]
  index: number
  readonly stack: OpenElement[]
  readonly roots: XmlNode[]
  readonly diagnostics: Diagnostic[]
}

/**
 * Builds a tolerant syntax tree from the token stream.
 *
 * Structural problems are reported as diagnostics instead of exceptions: a
 * half-typed document still yields a usable tree.
 */
export class XmlParser implements DocumentParser {
  /**
   * Creates the parser.
   *
   * @param scanner - Lexer producing the token stream.
   */
  public constructor(private readonly scanner: XmlScanner = new XmlScanner()) {}

  /** {@inheritDoc DocumentParser.parse} */
  public parse(source: string): XmlDocumentTree {
    const state: ParseState = {
      source,
      tokens: this.scanner.scan(source),
      index: 0,
      stack: [],
      roots: [],
      diagnostics: [],
    }
    while (state.index < state.tokens.length) {
      this.consumeNode(state)
    }
    this.closeDanglingElements(state)
    const roots = state.roots
    return {
      source,
      roots,
      elements: collectElements(roots),
      diagnostics: state.diagnostics,
    }
  }

  /** Routes one token to the handler of its construct. */
  private consumeNode(state: ParseState): void {
    const token = state.tokens[state.index]
    if (!token) {
      state.index += 1
      return
    }
    switch (token.kind) {
      case 'start-tag-open':
        this.consumeStartTag(state)
        return
      case 'end-tag-open':
        this.consumeEndTag(state)
        return
      case 'text':
        this.appendChild(state, {
          kind: 'text',
          text: token.value,
          range: range(token.start, token.end),
          blank: isBlank(token.value),
        })
        state.index += 1
        return
      case 'comment':
      case 'cdata':
      case 'doctype':
      case 'processing-instruction':
        this.appendChild(state, {
          kind: token.kind,
          text: token.value,
          range: range(token.start, token.end),
        })
        state.index += 1
        return
      default:
        state.index += 1
    }
  }

  /** Reads an opening tag and either pushes or completes its element. */
  private consumeStartTag(state: ParseState): void {
    const open = state.tokens[state.index]
    const nameToken = state.tokens[state.index + 1]
    state.index += 1
    if (!open || nameToken?.kind !== 'tag-name') {
      return
    }
    state.index += 1
    const attributes = this.consumeAttributes(state)
    const terminator = this.consumeTagTerminator(state, open, nameToken.value)
    const element: OpenElement = {
      name: nameToken.value,
      attributes,
      children: [],
      openTagRange: range(open.start, terminator.end),
      nameRange: range(nameToken.start, nameToken.end),
      depth: state.stack.length,
    }
    if (terminator.selfClosing) {
      this.appendChild(state, sealElement(element, terminator.end, true))
      return
    }
    state.stack.push(element)
  }

  /** Reads the attribute list of an opening tag. */
  private consumeAttributes(state: ParseState): XmlAttribute[] {
    const attributes: XmlAttribute[] = []
    for (;;) {
      const token = state.tokens[state.index]
      if (!token || token.kind !== 'attribute-name') {
        return attributes
      }
      state.index += 1
      attributes.push(this.consumeAttributeValue(state, token))
    }
  }

  /** Reads the optional `= "value"` part following an attribute name. */
  private consumeAttributeValue(state: ParseState, nameToken: XmlToken): XmlAttribute {
    const nameRange = range(nameToken.start, nameToken.end)
    const equals = state.tokens[state.index]
    if (equals?.kind !== 'attribute-equals') {
      return { name: nameToken.value, value: '', range: nameRange, nameRange }
    }
    state.index += 1
    const valueToken = state.tokens[state.index]
    if (valueToken?.kind !== 'attribute-value') {
      return {
        name: nameToken.value,
        value: '',
        range: range(nameToken.start, equals.end),
        nameRange,
      }
    }
    state.index += 1
    const quoted = /^["']/.test(valueToken.value)
    const inner = quoted ? valueToken.value.slice(1, -1) : valueToken.value
    return {
      name: nameToken.value,
      value: inner,
      range: range(nameToken.start, valueToken.end),
      nameRange,
      valueRange: quoted
        ? range(valueToken.start + 1, valueToken.start + 1 + inner.length)
        : range(valueToken.start, valueToken.end),
      ...(quoted ? { quote: valueToken.value[0] } : {}),
    }
  }

  /** Reads `>` or `/>`, reporting an unterminated tag when neither is present. */
  private consumeTagTerminator(
    state: ParseState,
    open: XmlToken,
    name: string,
  ): { readonly end: number; readonly selfClosing: boolean } {
    const token = state.tokens[state.index]
    if (token?.kind === 'self-close') {
      state.index += 1
      return { end: token.end, selfClosing: true }
    }
    if (token?.kind === 'tag-close') {
      state.index += 1
      return { end: token.end, selfClosing: false }
    }
    state.diagnostics.push({
      message: `Unterminated tag <${name}>`,
      range: range(open.start, state.tokens[state.index - 1]?.end ?? open.end),
      severity: 'error',
      source: 'xml',
      code: 'unterminated-tag',
    })
    return { end: state.tokens[state.index - 1]?.end ?? open.end, selfClosing: false }
  }

  /** Reads a closing tag and unwinds the stack down to its match. */
  private consumeEndTag(state: ParseState): void {
    const open = state.tokens[state.index]
    const nameToken = state.tokens[state.index + 1]
    state.index += 1
    if (!open) {
      return
    }
    if (nameToken?.kind !== 'tag-name') {
      state.diagnostics.push({
        message: 'Closing tag without a name',
        range: range(open.start, open.end),
        severity: 'error',
        source: 'xml',
        code: 'nameless-close',
      })
      return
    }
    state.index += 1
    const closeToken = state.tokens[state.index]
    const end = closeToken?.kind === 'tag-close' ? closeToken.end : nameToken.end
    if (closeToken?.kind === 'tag-close') {
      state.index += 1
    }
    this.unwindTo(
      state,
      nameToken.value,
      range(open.start, end),
      range(nameToken.start, nameToken.end),
    )
  }

  /** Closes the innermost element matching a name, reporting what was skipped. */
  private unwindTo(
    state: ParseState,
    name: string,
    closeTagRange: TextRange,
    closeNameRange: TextRange,
  ): void {
    const matchIndex = findLastIndex(state.stack, (element) => element.name === name)
    if (matchIndex < 0) {
      state.diagnostics.push({
        message: `Unexpected closing tag </${name}>`,
        range: closeTagRange,
        severity: 'error',
        source: 'xml',
        code: 'unexpected-close',
      })
      return
    }
    while (state.stack.length - 1 > matchIndex) {
      const abandoned = state.stack.pop()
      if (!abandoned) {
        break
      }
      state.diagnostics.push({
        message: `Missing closing tag </${abandoned.name}>`,
        range: abandoned.openTagRange,
        severity: 'error',
        source: 'xml',
        code: 'missing-close',
      })
      this.appendChild(state, sealElement(abandoned, closeTagRange.start, false))
    }
    const matched = state.stack.pop()
    if (matched) {
      this.appendChild(
        state,
        sealElement(matched, closeTagRange.end, false, closeTagRange, closeNameRange),
      )
    }
  }

  /** Reports every element still open once the input is exhausted. */
  private closeDanglingElements(state: ParseState): void {
    while (state.stack.length > 0) {
      const abandoned = state.stack.pop()
      if (!abandoned) {
        return
      }
      state.diagnostics.push({
        message: `Missing closing tag </${abandoned.name}>`,
        range: abandoned.openTagRange,
        severity: 'error',
        source: 'xml',
        code: 'missing-close',
      })
      this.appendChild(state, sealElement(abandoned, state.source.length, false))
    }
  }

  /** Attaches a node to the innermost open element or to the document. */
  private appendChild(state: ParseState, node: XmlNode): void {
    const parent = state.stack[state.stack.length - 1]
    if (parent) {
      parent.children.push(node)
    } else {
      state.roots.push(node)
    }
  }
}

/** Freezes an open element into its immutable form. */
function sealElement(
  open: OpenElement,
  end: number,
  selfClosing: boolean,
  closeTagRange?: TextRange,
  closeNameRange?: TextRange,
): XmlElement {
  return {
    kind: 'element',
    name: open.name,
    attributes: open.attributes,
    children: open.children,
    range: range(open.openTagRange.start, end),
    openTagRange: open.openTagRange,
    nameRange: open.nameRange,
    selfClosing,
    depth: open.depth,
    ...(closeTagRange ? { closeTagRange } : {}),
    ...(closeNameRange ? { closeNameRange } : {}),
  }
}

/** Walks the tree depth-first, listing elements in document order. */
function collectElements(nodes: readonly XmlNode[]): XmlElement[] {
  const found: XmlElement[] = []
  const visit = (list: readonly XmlNode[]): void => {
    for (const node of list) {
      if (node.kind === 'element') {
        found.push(node)
        visit(node.children)
      }
    }
  }
  visit(nodes)
  return found
}

/** Finds the last index satisfying a predicate. */
function findLastIndex<T>(items: readonly T[], predicate: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]
    if (item !== undefined && predicate(item)) {
      return index
    }
  }
  return -1
}
