import type { ReactElement, ReactNode } from 'react'
import styles from './app-screen.module.css'

/**
 * Props of {@link AppScreen}.
 */
export interface AppScreenProps {
  /** Headline of the panel. */
  readonly title: string
  /** Sentence under the headline. */
  readonly subtitle?: string
  /** True to show the indeterminate progress bar. */
  readonly busy?: boolean
  /** Panel content: a form, a message, a set of controls. */
  readonly children?: ReactNode
  /** Row at the bottom of the panel. */
  readonly footer?: ReactNode
  /** Colour scheme, so a screen shown before boot still matches the editor. */
  readonly theme?: 'light' | 'dark' | 'system'
}

/**
 * Full-window panel shown before, or instead of, the workbench.
 *
 * Signing in, waiting for a boot and reporting that a boot failed are all the
 * same moment to a user: the application is not usable yet. They share one
 * frame, built from the same tokens as the editor, so the product never falls
 * back to unstyled text.
 *
 * @param props - Screen props.
 * @returns The rendered screen.
 */
export function AppScreen({
  title,
  subtitle,
  busy = false,
  children,
  footer,
  theme = 'dark',
}: AppScreenProps): ReactElement {
  return (
    <div className={styles.screen} data-theme={theme}>
      <section className={styles.panel} aria-busy={busy || undefined}>
        <header className={styles.header}>
          <span className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              {'</>'}
            </span>
            XMLED
          </span>
          <h1 className={styles.title}>{title}</h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </header>
        {busy ? <div className={styles.progress} role="progressbar" aria-label={title} /> : null}
        {children ? <div className={styles.body}>{children}</div> : null}
        {footer ? <footer className={styles.footer}>{footer}</footer> : null}
      </section>
    </div>
  )
}
