# mdv (legacy viewer)

> The original single-window viewer, kept for reference. It is superseded by the
> app at the root of this repository, whose `install.ps1` replaces it. Building it
> needs the .NET SDK (`dotnet build src`); the vendored scripts in `src/web/vendor`
> are listed in [`../THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md).

Tiny Markdown viewer/editor for Windows. ~25 KB exe + WebView2 (built into Windows 10/11).

```powershell
.\install.ps1
```

Then right-click any `.md` → **Open with** → **Choose another app** → **mdv** → *Always use this app*.

## Keys

| | |
|---|---|
| `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Raw / Split / Rendered |
| `Ctrl+E` | Toggle rendered ↔ split |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / Save as |
| `Ctrl+O` / `Ctrl+N` / `Ctrl+W` | Open / New window / Close |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | Bold / Italic / Link |
| `Tab` / `Shift+Tab` | Indent / outdent |
| `Ctrl+F`, `Ctrl+P`, `Ctrl+wheel` | Find, Print, Zoom |

- GitHub-flavored rendering (tables, task lists, alerts, syntax highlighting), follows the Windows light/dark theme.
- Click task checkboxes in the preview to toggle them in the source.
- Lists continue on Enter. Split view scroll-syncs by block and the divider is draggable.
- Reloads automatically when the file changes on disk (if you have no unsaved edits).
- Relative images work; relative `.md` links open in place; drop a file on the window to open it.
- Opening another file while you have unsaved edits opens a new window instead of prompting.

Uninstall: `.\install.ps1 -Uninstall`
