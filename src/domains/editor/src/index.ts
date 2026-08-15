/**
 * Editor domain.
 *
 * Everything the editing experience needs — scanning, parsing, formatting,
 * completion, diagnostics, and tag matching — is expressed without any reference
 * to React, CodeMirror, or Electron. The view layer consumes
 * {@link EditorFacade} only.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'
export * from './facade/editor-facade'
export * from './provider'

export { XmlScanner } from './services/xml-scanner'
export { XmlParser } from './services/xml-parser'
export { XmlFormatter } from './services/xml-formatter'
export { SchemaIndex } from './services/schema-index'
export { CompletionService } from './services/completion-service'
export { LanguageChecker } from './services/language-checker'
export { DiagnosticService } from './services/diagnostic-service'
export { TagMatcher } from './services/tag-matcher'
export { OutlineService } from './services/outline-service'
export { MisspellingDictionary } from './dictionary/misspelling-dictionary'
export { FileDocumentRepository } from './repositories/file-document-repository'
