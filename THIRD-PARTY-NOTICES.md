# Third-party notices

mdv is MIT licensed (see `LICENSE`). It depends on many open-source packages,
installed by npm and listed in `package-lock.json`; each keeps its own licence,
found in its folder under `node_modules`. The desktop builds bundle Electron and
Chromium, whose licences ship in the build as `LICENSE.electron.txt` and
`LICENSES.chromium.html`.

The main ones the app itself is built on:

| Package                                    | Licence               | Used for                         |
| ------------------------------------------ | --------------------- | -------------------------------- |
| Electron                                   | MIT                   | desktop shell                    |
| React                                      | MIT                   | user interface                   |
| CodeMirror 6 (`@codemirror/*`, `@lezer/*`) | MIT                   | the editor                       |
| marked                                     | MIT                   | rendering the preview            |
| DOMPurify                                  | MPL-2.0 or Apache-2.0 | sanitising the preview           |
| highlight.js                               | BSD-3-Clause          | code highlighting in the preview |
| better-sqlite3                             | MIT                   | settings and session storage     |

## Copied into this repository

The original single-window viewer in `legacy/` carries copies of these files in
`legacy/src/web/vendor/`:

| File                              | Project                                                                   | Licence               |
| --------------------------------- | ------------------------------------------------------------------------- | --------------------- |
| `marked.min.js`                   | marked — https://github.com/markedjs/marked                               | MIT                   |
| `purify.min.js`                   | DOMPurify — https://github.com/cure53/DOMPurify                           | MPL-2.0 or Apache-2.0 |
| `highlight.min.js`                | highlight.js — https://github.com/highlightjs/highlight.js                | BSD-3-Clause          |
| `hljs-light.css`, `hljs-dark.css` | highlight.js themes (GitHub, GitHub Dark)                                 | BSD-3-Clause          |
| `github-markdown.css`             | github-markdown-css — https://github.com/sindresorhus/github-markdown-css | MIT                   |

The app icon (`src/apps/desktop/resources/icon.*`) is the original viewer's
`legacy/src/mdv.ico`.
