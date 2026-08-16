/**
 * Why an intent was not carried out.
 *
 * All but the last are decisions the domain made before touching a driver,
 * which is what makes them testable without a storage and reportable to the
 * user in their own words. `failed` is the storage itself saying no — a
 * network error, a permission, a full disk — carried back the same way, so a
 * caller has one thing to handle rather than a result *and* an exception.
 */
export type RefusalReason =
  | 'empty-name'
  | 'illegal-name'
  | 'already-exists'
  | 'not-found'
  | 'into-itself'
  | 'unsupported'
  | 'failed'

/**
 * A refused storage operation.
 */
export class StorageRefusal extends Error {
  /**
   * Creates the refusal.
   *
   * @param reason - Machine-readable cause.
   * @param message - What to tell the user.
   * @param path - Node the refusal concerns.
   */
  public constructor(
    public readonly reason: RefusalReason,
    message: string,
    public readonly path?: string,
  ) {
    super(message)
    this.name = 'StorageRefusal'
  }
}

/**
 * Characters no node may carry, being reserved by one platform or another.
 *
 * Spaces and hyphens are deliberately absent: both are ordinary in a document
 * name, and only a path separator or a character Windows rejects outright
 * causes real trouble.
 */
const ILLEGAL = /[<>:"/\\|?*]/

/** Names Windows reserves whatever the extension. */
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

/**
 * Checks a name the user typed.
 *
 * The strictest platform sets the rule, deliberately: a workspace created here
 * and synced to a different machine should not become unopenable there.
 *
 * @param name - Name to check.
 * @returns The refusal, or `null` when the name is usable.
 */
export function checkName(name: string): StorageRefusal | null {
  const trimmed = name.trim()
  if (trimmed.length === 0) {
    return new StorageRefusal('empty-name', 'A name is required.')
  }
  if (ILLEGAL.test(trimmed)) {
    return new StorageRefusal('illegal-name', 'A name cannot contain < > : " / \\ | ? or *.')
  }
  if (trimmed === '.' || trimmed === '..' || trimmed.endsWith('.')) {
    return new StorageRefusal('illegal-name', `“${trimmed}” is not a usable name.`)
  }
  if (RESERVED.test(trimmed)) {
    return new StorageRefusal('illegal-name', `“${trimmed}” is reserved by the operating system.`)
  }
  return null
}
