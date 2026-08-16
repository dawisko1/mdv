/**
 * Notifications.
 *
 * One place the product says what it wants to tell the user, and no opinion
 * about how that is shown. An edge subscribes and renders in whatever way its
 * platform makes sense of — a stack of toasts in a window, a status line, a
 * system notification on a phone — so a message written once reaches every
 * host without being written again (ADR 026).
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` exports this name as a type, and
// two star exports of one name resolve to neither at run time.
export { NotificationCentre } from './notification-centre'
export * from './provider'
