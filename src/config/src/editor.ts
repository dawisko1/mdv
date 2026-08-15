import { defaultFormatOptions, type FormatOptions } from '@xmled/editor'

/**
 * Formatting settings of the auto-format command.
 *
 * They live in the configuration layer so a workspace can override them
 * without touching the domain.
 */
export const formatConfig: FormatOptions = {
  ...defaultFormatOptions,
  indent: '  ',
  maxLineWidth: 100,
  preserveWhitespaceIn: ['pre', 'code', 'literal', 'example'],
}
