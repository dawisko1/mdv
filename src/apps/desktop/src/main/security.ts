import type { Session } from 'electron'

/**
 * Content security policy of the packaged application.
 *
 * `style-src` allows inline styles because CodeMirror injects its theme as a
 * style element at runtime; scripts stay restricted to the bundle.
 */
/**
 * The Content-Security-Policy of the packaged app.
 *
 * Exported because a page loaded from a file never passes through
 * `onHeadersReceived`: the renderer build writes this same policy into
 * `index.html` as a meta tag, which is what actually applies once packaged.
 * Images may come from the web, which a note's `![](https://…)` needs; scripts,
 * frames and connections may not.
 */
export const PRODUCTION_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
].join('; ')

/**
 * Content security policy while developing.
 *
 * The Vite dev server injects an inline module script for React Refresh and
 * talks to the renderer over a websocket, neither of which the production
 * policy allows.
 */
const DEVELOPMENT_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' ws: http://localhost:* http://127.0.0.1:*",
  "object-src 'none'",
].join('; ')

/**
 * Applies the content security policy to every response of a session.
 *
 * Sending the policy as a header rather than a meta tag keeps the decision in
 * the main process, which is the only place that knows whether the renderer is
 * served by the dev server or read from the bundle.
 *
 * @param session - Session the header is added to.
 * @param development - True when the renderer comes from the dev server.
 */
export function applyContentSecurityPolicy(session: Session, development: boolean): void {
  const policy = development ? DEVELOPMENT_POLICY : PRODUCTION_POLICY
  session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [policy],
      },
    })
  })
}

/** The only kinds of address a link in a note may hand to the operating system. */
const EXTERNAL_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:'])

/**
 * Tests whether an address may be opened outside the app.
 *
 * A note is untrusted input: `[x](file:///C:/Windows/System32/calc.exe)` or a
 * `//server/share` path handed to the operating system would run a program or
 * reach out to a network share. Only web pages and mail are let through.
 *
 * @param url - Address a link asked to open.
 * @returns True when it is a web or mail address.
 */
export function isExternalLink(url: string): boolean {
  try {
    return EXTERNAL_PROTOCOLS.has(new URL(url).protocol)
  } catch {
    return false
  }
}
