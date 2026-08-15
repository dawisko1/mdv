import type { Disposer } from '@xmled/common'
import type { Command } from '../model'

/**
 * Catalogue of the actions offered by the command palette.
 *
 * Every feature registers its own commands, so the palette needs no knowledge
 * of what the application can do.
 */
export class CommandRegistry {
  private readonly commands = new Map<string, Command>()

  /**
   * Adds a command, replacing any command with the same identifier.
   *
   * @param command - Command to add.
   * @returns A handle removing the command again.
   */
  public register(command: Command): Disposer {
    this.commands.set(command.id, command)
    return () => {
      this.commands.delete(command.id)
    }
  }

  /**
   * Adds several commands at once.
   *
   * @param commands - Commands to add.
   * @returns A handle removing all of them again.
   */
  public registerAll(commands: readonly Command[]): Disposer {
    const disposers = commands.map((command) => this.register(command))
    return () => disposers.forEach((dispose) => dispose())
  }

  /**
   * Lists the commands, ordered by category then title.
   *
   * @returns The registered commands.
   */
  public all(): readonly Command[] {
    return [...this.commands.values()].sort(
      (left, right) =>
        left.category.localeCompare(right.category) || left.title.localeCompare(right.title),
    )
  }

  /**
   * Filters the commands with a fuzzy, case-insensitive query.
   *
   * @param query - Text typed in the palette.
   * @returns The matching commands, the best first.
   */
  public search(query: string): readonly Command[] {
    const needle = query.trim().toLowerCase()
    if (needle.length === 0) {
      return this.all()
    }
    return this.all()
      .map((command) => ({ command, score: score(`${command.category} ${command.title}`, needle) }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => right.score - left.score)
      .map((entry) => entry.command)
  }

  /**
   * Runs a command.
   *
   * @param id - Identifier of the command.
   * @returns A promise resolved once the command finished.
   * @throws Error when no command carries the identifier.
   */
  public async run(id: string): Promise<void> {
    const command = this.commands.get(id)
    if (!command) {
      throw new Error(`Unknown command: ${id}`)
    }
    await command.run()
  }
}

/** Scores a haystack against a needle: exact substring beats a subsequence. */
function score(haystack: string, needle: string): number {
  const text = haystack.toLowerCase()
  if (text.includes(needle)) {
    return 100 - text.indexOf(needle)
  }
  let cursor = 0
  for (const character of needle) {
    cursor = text.indexOf(character, cursor) + 1
    if (cursor === 0) {
      return 0
    }
  }
  return 10
}
