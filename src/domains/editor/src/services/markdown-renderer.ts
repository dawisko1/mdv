import { Marked, type Tokens, type TokenizerAndRendererExtension } from 'marked'
import type { DocumentRenderer } from '../contracts'
import { inlineTargetOf, readableSource, slugify, wikiTargetOf, type DocumentId } from '../model'

/** A `[[wiki link]]` as the renderer's lexer reads it. */
interface WikiToken extends Tokens.Generic {
  readonly type: 'wikilink'
  readonly raw: string
  readonly target: string
  readonly anchor: string
  readonly label: string
}

const WIKI = /^\[\[([^\]|\n#]*)(?:#([^\]|\n]*))?(?:\|([^\]\n]+))?\]\]/u

/**
 * Renders a document to HTML for the preview.
 *
 * Every link that points at a document of the workspace is written as an
 * anchor carrying `data-mdv-document` (and `data-mdv-anchor`), so the view can
 * open it in place instead of navigating away; a link to a heading carries
 * the same slug the parser derives, so a preview and a graph agree on what an
 * anchor means. Task boxes carry `data-mdv-task`, their position among the
 * document's tasks, which is what toggling one needs.
 *
 * The HTML is not sanitised here. Sanitising is a property of where HTML is
 * put, and that is the view's business; the domain says what the document
 * means, not how safe a particular DOM is.
 */
export class MarkdownRenderer implements DocumentRenderer {
  /** {@inheritDoc DocumentRenderer.render} */
  public render(source: string, documentId: DocumentId): string {
    const slugs = new Map<string, number>()
    let tasks = 0
    const marked = new Marked({ gfm: true, breaks: false })
    marked.use({
      extensions: [wikiLinks(documentId)],
      renderer: {
        heading(token: Tokens.Heading): string {
          const base = slugify(token.text)
          const seen = slugs.get(base) ?? 0
          slugs.set(base, seen + 1)
          const id = seen === 0 ? base : `${base}-${seen}`
          const body = this.parser.parseInline(token.tokens)
          return `<h${token.depth} id="${attribute(id)}">${body}</h${token.depth}>\n`
        },
        link(token: Tokens.Link): string {
          return anchorFor(
            documentId,
            token.href,
            this.parser.parseInline(token.tokens),
            token.title,
          )
        },
        checkbox(token: Tokens.Checkbox): string {
          const index = tasks
          tasks += 1
          return `<input type="checkbox" data-mdv-task="${index}"${token.checked ? ' checked' : ''}> `
        },
      },
    })
    return marked.parse(readableSource(source.replace(/^\uFEFF/u, '')), { async: false })
  }
}

/** The lexer extension reading `[[target#anchor|label]]`. */
function wikiLinks(documentId: DocumentId): TokenizerAndRendererExtension {
  return {
    name: 'wikilink',
    level: 'inline',
    start: (text: string) => {
      const at = text.indexOf('[[')
      return at < 0 ? undefined : at
    },
    tokenizer: (text: string): WikiToken | undefined => {
      const match = WIKI.exec(text)
      if (!match) {
        return undefined
      }
      const target = (match[1] ?? '').trim()
      const anchor = (match[2] ?? '').trim()
      return {
        type: 'wikilink',
        raw: match[0],
        target,
        anchor,
        label: (match[3] ?? '').trim() || [target, anchor].filter(Boolean).join(' › '),
      }
    },
    renderer: (token: Tokens.Generic): string => {
      const wiki = token as WikiToken
      const id = wiki.target === '' ? documentId : wikiTargetOf(wiki.target)
      return documentLink(id ?? wiki.target, wiki.anchor, escape(wiki.label), 'wikilink')
    },
  }
}

/** Writes the anchor element for an inline link, wherever it points. */
function anchorFor(
  documentId: DocumentId,
  href: string,
  body: string,
  title: string | null | undefined,
): string {
  const titled = title ? ` title="${attribute(title)}"` : ''
  const hash = href.indexOf('#')
  const path = hash < 0 ? href : href.slice(0, hash)
  const anchor = hash < 0 ? '' : href.slice(hash + 1)
  if (path === '' && anchor !== '') {
    return `<a href="#${attribute(slugify(anchor))}" data-mdv-anchor="${attribute(slugify(anchor))}"${titled}>${body}</a>`
  }
  const target = inlineTargetOf(documentId, path)
  if (target !== null) {
    return documentLink(target, anchor, body, 'doclink', titled)
  }
  return `<a href="${attribute(href)}" data-mdv-external="true"${titled}>${body}</a>`
}

/** An anchor that opens a document of the workspace. */
function documentLink(
  target: DocumentId,
  anchor: string,
  body: string,
  kind: string,
  extra = '',
): string {
  const slug = anchor === '' ? '' : ` data-mdv-anchor="${attribute(slugify(anchor))}"`
  return `<a href="#" class="${kind}" data-mdv-document="${attribute(target)}"${slug}${extra}>${body}</a>`
}

/** Escapes text for an element body. */
function escape(text: string): string {
  return text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;')
}

/** Escapes text for a double-quoted attribute. */
function attribute(text: string): string {
  return escape(text).replace(/"/gu, '&quot;')
}
