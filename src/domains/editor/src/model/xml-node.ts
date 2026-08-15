import type { TextRange } from '@xmled/common'
import type { Diagnostic } from './diagnostic'

/**
 * Attribute of an element together with the ranges of its parts.
 */
export interface XmlAttribute {
  /** Attribute name as written. */
  readonly name: string
  /** Attribute value with the surrounding quotes removed. */
  readonly value: string
  /** Range covering name, equals sign and value. */
  readonly range: TextRange
  /** Range covering the name alone. */
  readonly nameRange: TextRange
  /** Range covering the value inside the quotes, absent when unassigned. */
  readonly valueRange?: TextRange
  /** Quote character used, absent for unquoted values. */
  readonly quote?: string
}

/**
 * Element node: a tag with attributes and children.
 */
export interface XmlElement {
  readonly kind: 'element'
  /** Tag name as written. */
  readonly name: string
  /** Attributes in source order. */
  readonly attributes: readonly XmlAttribute[]
  /** Child nodes in source order. */
  readonly children: readonly XmlNode[]
  /** Range covering the element including both tags. */
  readonly range: TextRange
  /** Range covering the opening tag. */
  readonly openTagRange: TextRange
  /** Range covering the closing tag, absent when self-closed or unclosed. */
  readonly closeTagRange?: TextRange
  /** Range covering the name inside the opening tag. */
  readonly nameRange: TextRange
  /** Range covering the name inside the closing tag. */
  readonly closeNameRange?: TextRange
  /** True when the element was written as `<tag />`. */
  readonly selfClosing: boolean
  /** Nesting depth, zero for roots. */
  readonly depth: number
}

/**
 * Character data node.
 */
export interface XmlText {
  readonly kind: 'text'
  /** Raw text, entities left untouched. */
  readonly text: string
  /** Range covering the text. */
  readonly range: TextRange
  /** True when the text carries no visible characters. */
  readonly blank: boolean
}

/**
 * Comment, CDATA section, doctype, or processing instruction.
 */
export interface XmlProse {
  readonly kind: 'comment' | 'cdata' | 'doctype' | 'processing-instruction'
  /** Raw source of the node, delimiters included. */
  readonly text: string
  /** Range covering the node. */
  readonly range: TextRange
}

/**
 * Any node of a parsed document.
 */
export type XmlNode = XmlElement | XmlText | XmlProse

/**
 * Result of parsing one document.
 */
export interface XmlDocumentTree {
  /** Source the tree was produced from. */
  readonly source: string
  /** Top level nodes in source order. */
  readonly roots: readonly XmlNode[]
  /** Every element of the document, in source order. */
  readonly elements: readonly XmlElement[]
  /** Structural problems found while parsing. */
  readonly diagnostics: readonly Diagnostic[]
}

/**
 * Narrows a node to an element.
 *
 * @param node - Node to test.
 * @returns True when the node is an element.
 */
export function isElement(node: XmlNode): node is XmlElement {
  return node.kind === 'element'
}

/**
 * Narrows a node to character data.
 *
 * @param node - Node to test.
 * @returns True when the node is a text node.
 */
export function isText(node: XmlNode): node is XmlText {
  return node.kind === 'text'
}
