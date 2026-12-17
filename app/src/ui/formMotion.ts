import { EASE_OUT, mayMove } from './motion'

/*
 * How forms (the sheets: a new task, a pressing, a sale, a cost…) open and close
 * (docs/DESIGN.md → Motion).
 *
 * On a computer a form grows as a circle from what was pressed to open it (the side menu's
 * «Καταγραφή εργασίας», «+ Νέα παραγωγή», «− Έξοδο», a row of a list) and shrinks back into it
 * when it closes, if that is still on screen; otherwise it slides as on a phone. On a phone
 * forms slide up and down as before, and the + gives a quick press that never holds the form
 * back.
 */

const OPEN_MS = 300
const CLOSE_MS = 220
/** A press older than this did not open the form (it came from a link or a reload). */
const PRESS_FRESH_MS = 1000

let lastPress: { element: Element; at: number } | undefined
/** What the open form came from, to close back into. */
let origin: Element | undefined

function computerLayout() {
  return window.matchMedia?.('(min-width: 768px)').matches ?? false
}

/** Remember what is pressed, in case it opens a form. */
export function watchPresses() {
  document.addEventListener(
    'click',
    (event) => {
      const pressed = (event.target as Element | null)?.closest?.(
        'a, button, [role="button"], tr, li',
      )
      lastPress = pressed ? { element: pressed, at: performance.now() } : undefined
    },
    true,
  )
}

/** The circle at the middle of `from`, in the sheet's own coordinates. */
function circleAt(sheet: HTMLElement, from: Element) {
  const box = sheet.getBoundingClientRect()
  const pressed = from.getBoundingClientRect()
  const x = pressed.left + pressed.width / 2 - box.left
  const y = pressed.top + pressed.height / 2 - box.top
  const radius = Math.hypot(
    Math.max(Math.abs(x), Math.abs(box.width - x)),
    Math.max(Math.abs(y), Math.abs(box.height - y)),
  )

  return {
    small: `circle(24px at ${x}px ${y}px)`,
    gone: `circle(0px at ${x}px ${y}px)`,
    big: `circle(${radius}px at ${x}px ${y}px)`,
  }
}

function onScreen(element: Element | undefined): element is Element {
  if (!element?.isConnected) {
    return false
  }
  const box = element.getBoundingClientRect()

  return box.width > 0 && box.height > 0
}

/** A form opens (Transition @enter on the sheet layer). */
export function formOpens(layer: Element) {
  const pressed =
    lastPress && performance.now() - lastPress.at < PRESS_FRESH_MS
      ? lastPress.element
      : undefined
  lastPress = undefined
  origin = undefined
  layer.classList.remove('from-origin')
  const sheet = layer.querySelector<HTMLElement>('.sheet')
  if (!sheet || !computerLayout() || !mayMove() || !onScreen(pressed)) {
    return
  }

  origin = pressed
  layer.classList.add('from-origin')
  const { small, big } = circleAt(sheet, pressed)
  sheet.animate([{ clipPath: small }, { clipPath: big }], {
    duration: OPEN_MS,
    easing: EASE_OUT,
  })
}

/** A form closes (Transition @leave): back into what opened it, when it is still there. */
export function formCloses(layer: Element) {
  const sheet = layer.querySelector<HTMLElement>('.sheet')
  const into = origin
  origin = undefined
  if (!sheet || !computerLayout() || !mayMove() || !onScreen(into)) {
    layer.classList.remove('from-origin')
    return
  }

  layer.classList.add('from-origin')
  const { big, gone } = circleAt(sheet, into)
  sheet.animate([{ clipPath: big }, { clipPath: gone, opacity: 0 }], {
    duration: CLOSE_MS,
    easing: 'cubic-bezier(0.4, 0, 1, 1)',
    fill: 'forwards',
  })
}

/**
 * The phone's +: a ring spreads from it the moment it is touched, while the finger is still
 * down, so it shows before the form slides up over it; the form never waits for it. The press
 * itself (it gives a little) is CSS (`.nav-new:active`).
 */
export function plusPressed(event: PointerEvent) {
  const button = (event.currentTarget as Element | null)?.querySelector<HTMLElement>(
    '.nav-new-button',
  )
  if (!button || computerLayout() || !mayMove()) {
    return
  }
  const lift = '0 4px 12px rgba(42, 26, 38, 0.22)'
  button.animate(
    [
      { boxShadow: `0 0 0 0 color-mix(in srgb, var(--accent) 40%, transparent), ${lift}` },
      { boxShadow: `0 0 0 14px transparent, ${lift}` },
    ],
    { duration: 260, easing: EASE_OUT },
  )
}
