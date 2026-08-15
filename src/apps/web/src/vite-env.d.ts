/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API, injected at build time. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  /** Environment variables Vite exposes to the browser bundle. */
  readonly env: ImportMetaEnv
}
