# Docs app

Static shell around the TypeDoc output.

```bash
npm run docs            # regenerate into src/apps/docs/public/api
npm run dev --workspace=@xmled/docs
```

`public/api` is generated and git-ignored — the comments in the source are the
only source of truth (ADR 012).
