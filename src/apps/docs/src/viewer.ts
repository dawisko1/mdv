import { marked } from 'marked'
import mermaid from 'mermaid'
import { collectionOf, collections, type Collection, type Document } from './collections'

/** Where the reader is: a collection, and optionally a document inside it. */
interface Route {
  /** Slug of the collection being read. */
  readonly collection: string
  /** Slug of the document being read, empty for the first one. */
  readonly document: string
}

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })

/**
 * Starts the documentation viewer.
 *
 * A hash route rather than a server route: the site is static, and a reader
 * who bookmarks a decision should get that decision back.
 *
 * @param root - Element the viewer renders into.
 */
export function startViewer(root: HTMLElement): void {
  const render = (): void => {
    void show(root, routeOf(window.location.hash))
  }
  window.addEventListener('hashchange', render)
  render()
}

/** Reads the route out of a URL fragment. */
function routeOf(hash: string): Route {
  const [collection = '', document = ''] = hash.replace(/^#\/?/, '').split('/')
  return { collection: collection || (collections[0]?.id ?? ''), document }
}

/**
 * Renders the navigation and the chosen document.
 *
 * @param root - Element the viewer renders into.
 * @param route - Collection and document to show.
 */
async function show(root: HTMLElement, route: Route): Promise<void> {
  const collection = collectionOf(route.collection) ?? collections[0]
  if (!collection) {
    root.innerHTML = '<p class="empty">No documents were bundled with this build.</p>'
    return
  }
  const document_ =
    collection.documents.find((entry) => entry.id === route.document) ?? collection.documents[0]

  root.innerHTML = `
    <nav class="rail">${tabsFor(collection)}</nav>
    <aside class="list">${listFor(collection, document_)}</aside>
    <article class="page" id="page"></article>
  `
  const page = root.querySelector('#page')
  if (page instanceof HTMLElement) {
    await paint(page, document_, collection)
  }
}

/** Builds the collection switcher. */
function tabsFor(current: Collection): string {
  return collections
    .map(
      (collection) =>
        `<a class="tab${collection.id === current.id ? ' current' : ''}" href="#/${collection.id}"
           title="${escape(collection.blurb)}">${escape(collection.title)}</a>`,
    )
    .join('')
}

/** Builds the list of documents in one collection. */
function listFor(collection: Collection, current: Document | undefined): string {
  if (collection.documents.length === 0) {
    return '<p class="empty">Nothing here yet.</p>'
  }
  return collection.documents
    .map(
      (entry) =>
        `<a class="entry${entry.id === current?.id ? ' current' : ''}"
           href="#/${collection.id}/${entry.id}">${escape(entry.title)}</a>`,
    )
    .join('')
}

/**
 * Renders one document, drawing any mermaid figures it contains.
 *
 * @param page - Element the document renders into.
 * @param document_ - Document to show.
 * @param collection - Collection it belongs to.
 */
async function paint(
  page: HTMLElement,
  document_: Document | undefined,
  collection: Collection,
): Promise<void> {
  if (!document_) {
    page.innerHTML = `<p class="empty">${escape(collection.title)} holds no documents.</p>`
    return
  }
  page.innerHTML = await marked.parse(document_.source)
  await drawFigures(page)
}

/**
 * Turns fenced mermaid blocks into figures.
 *
 * The C4 diagrams are mermaid, so a viewer that printed their source would be
 * no better than reading the file.
 *
 * @param page - Element holding the rendered markdown.
 */
async function drawFigures(page: HTMLElement): Promise<void> {
  const blocks = [...page.querySelectorAll('pre > code.language-mermaid')]
  for (const [index, block] of blocks.entries()) {
    const host = block.parentElement
    if (!host) {
      continue
    }
    try {
      const { svg } = await mermaid.render(`figure-${index}-${Date.now()}`, block.textContent ?? '')
      const figure = window.document.createElement('figure')
      figure.className = 'diagram'
      figure.innerHTML = svg
      makeInspectable(figure)
      host.replaceWith(figure)
    } catch (failure) {
      // A diagram that will not parse is still worth reading as source, and
      // one broken figure must not blank the page it sits on.
      host.classList.add('broken')
      host.title = failure instanceof Error ? failure.message : String(failure)
    }
  }
}

/** Escapes text placed into the markup this module builds. */
function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** How much one press of a zoom control changes the scale. */
const ZOOM_STEP = 0.25

/** Bounds on the scale, so a diagram can neither vanish nor swallow the page. */
const ZOOM_RANGE = { min: 0.4, max: 6 }

/**
 * Gives one diagram controls to zoom, pan and enlarge it.
 *
 * A C4 container diagram is wider than any column of prose it sits in, so
 * scaling it to fit made it unreadable — which is the state it was in. The
 * figure keeps its place in the document and gains the three things that make a
 * large picture usable: a scale, somewhere to drag it, and a way to fill the
 * screen with it.
 *
 * @param figure - Figure holding the rendered SVG.
 */
function makeInspectable(figure: HTMLElement): void {
  const stage = window.document.createElement('div')
  stage.className = 'stage'
  while (figure.firstChild) {
    stage.append(figure.firstChild)
  }

  let scale = 1
  let offset = { x: 0, y: 0 }
  const paint = (): void => {
    stage.style.transform = `translate(${offset.x}px, ${offset.y}px) scale(${scale})`
  }
  const zoomTo = (wanted: number): void => {
    scale = Math.min(ZOOM_RANGE.max, Math.max(ZOOM_RANGE.min, wanted))
    paint()
  }

  figure.append(
    controls(figure, {
      zoomTo,
      current: () => scale,
      reset: () => {
        scale = 1
        offset = { x: 0, y: 0 }
        paint()
      },
    }),
    stage,
  )

  // Dragging rather than scrollbars: a reader following an edge across a
  // diagram is tracing a line, not scrolling a page.
  figure.addEventListener('pointerdown', (event: PointerEvent) => {
    if (event.target instanceof HTMLButtonElement) {
      return
    }
    // After the button guard, so the controls still click: the default action on
    // an SVG is to begin a native drag, which fights the pan.
    event.preventDefault()
    const from = { x: event.clientX - offset.x, y: event.clientY - offset.y }
    figure.setPointerCapture(event.pointerId)
    figure.classList.add('grabbing')
    const move = (moved: PointerEvent): void => {
      offset = { x: moved.clientX - from.x, y: moved.clientY - from.y }
      paint()
    }
    const release = (): void => {
      figure.releasePointerCapture(event.pointerId)
      figure.classList.remove('grabbing')
      figure.removeEventListener('pointermove', move)
      figure.removeEventListener('pointerup', release)
    }
    figure.addEventListener('pointermove', move)
    figure.addEventListener('pointerup', release)
  })

  // Only with a modifier: the page still scrolls when the pointer happens to be
  // over a figure, which is what a reader scrolling past one expects.
  figure.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return
      }
      event.preventDefault()
      zoomTo(scale - Math.sign(event.deltaY) * ZOOM_STEP)
    },
    { passive: false },
  )
}

/**
 * Builds the control strip of a figure.
 *
 * @param figure - Figure the controls act on.
 * @param actions - What each control does.
 * @returns The strip, ready to append.
 */
function controls(
  figure: HTMLElement,
  actions: {
    zoomTo(wanted: number): void
    current(): number
    reset(): void
  },
): HTMLElement {
  const strip = window.document.createElement('div')
  strip.className = 'figureControls'

  const button = (label: string, title: string, run: () => void): HTMLButtonElement => {
    const control = window.document.createElement('button')
    control.type = 'button'
    control.textContent = label
    control.title = title
    control.setAttribute('aria-label', title)
    control.addEventListener('click', run)
    return control
  }

  strip.append(
    button('−', 'Zoom out', () => actions.zoomTo(actions.current() - ZOOM_STEP)),
    button('+', 'Zoom in', () => actions.zoomTo(actions.current() + ZOOM_STEP)),
    button('⤾', 'Reset the view', actions.reset),
    button('⛶', 'Enlarge to fill the screen', () => {
      if (window.document.fullscreenElement === figure) {
        void window.document.exitFullscreen()
      } else {
        void figure.requestFullscreen?.()
      }
    }),
  )
  return strip
}
