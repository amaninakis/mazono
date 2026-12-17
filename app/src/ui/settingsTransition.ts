import type { Router } from 'vue-router'
import { nextTick } from 'vue'
import { settingsMove } from '../core/pages'
import { EASE_OUT, mayMove } from './motion'

/*
 * Settings grows from the gear as a circle, on the phone (the gear in the title row) and on the
 * computer (the gear at the foot of the side menu), and shrinks back into it when you leave.
 * It uses the browser's own page transition: the page before and after are drawn as pictures,
 * and the new one is revealed through a growing circle (or the old one hidden through a
 * shrinking one). The pictures are animated from here, where the feature is checked first;
 * browsers without it, and reduced motion, just open the page.
 */

const OPEN_MS = 340
const CLOSE_MS = 260
const GEARS = '.brand-settings, .bottom-nav a.computer-only[href$="/settings"]'

/** The gear that was pressed (it may be gone once the page changes). */
let pressedGear: DOMRect | undefined

function visibleGear(): DOMRect | undefined {
  for (const gear of document.querySelectorAll<HTMLElement>(GEARS)) {
    const box = gear.getBoundingClientRect()
    if (box.width > 0 && box.height > 0) {
      return box
    }
  }

  return undefined
}

/** The circle at the gear, small and big enough to cover the screen. */
function circles(gear: DOMRect) {
  const x = gear.left + gear.width / 2
  const y = gear.top + gear.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

  return {
    small: `circle(20px at ${x}px ${y}px)`,
    big: `circle(${radius}px at ${x}px ${y}px)`,
  }
}

/**
 * Reveal the new page through a growing circle, or hide the old one through a shrinking
 * circle. The other picture stays still underneath (instead of the browser's crossfade).
 */
function animateCircle(move: 'open' | 'close', gear: DOMRect) {
  const { small, big } = circles(gear)
  const root = document.documentElement
  const moving =
    move === 'open' ? '::view-transition-new(root)' : '::view-transition-old(root)'
  const still = move === 'open' ? '::view-transition-old(root)' : '::view-transition-new(root)'
  const duration = move === 'open' ? OPEN_MS : CLOSE_MS
  const steady = { opacity: 1, mixBlendMode: 'normal' }

  root.animate([steady, steady], { duration, pseudoElement: still })
  root.animate(
    move === 'open'
      ? [
          { ...steady, clipPath: small },
          { ...steady, clipPath: big },
        ]
      : [
          { ...steady, zIndex: 1, clipPath: big },
          { ...steady, zIndex: 1, clipPath: small, opacity: 0.6 },
        ],
    {
      duration,
      easing: move === 'open' ? EASE_OUT : 'cubic-bezier(0.4, 0, 1, 1)',
      fill: 'forwards',
      pseudoElement: moving,
    },
  )
}

export function growSettingsFromGear(router: Router) {
  if (typeof document === 'undefined' || !('startViewTransition' in document)) {
    return
  }

  document.addEventListener(
    'click',
    (event) => {
      const gear = (event.target as Element | null)?.closest?.(GEARS)
      pressedGear = gear ? gear.getBoundingClientRect() : undefined
    },
    true,
  )

  /** Ends the page change the transition is waiting for. */
  let pageChanged: (() => void) | undefined

  router.beforeEach(async (to, from) => {
    const move = settingsMove(from.path, to.path)
    // The first page of a visit, and pages opened from elsewhere, just open.
    const gear = move === 'open' ? pressedGear : visibleGear()
    pressedGear = undefined
    if (!move || !gear || !from.matched.length || !mayMove()) {
      return true
    }

    const root = document.documentElement
    root.dataset.motion = move === 'open' ? 'settings-open' : 'settings-close'

    return await new Promise<boolean>((resolve) => {
      const transition = document.startViewTransition(
        async () =>
          await new Promise<void>((changed) => {
            pageChanged = changed
            resolve(true)
          }),
      )
      void transition.ready.then(() => animateCircle(move, gear)).catch(() => undefined)
      void transition.finished.finally(() => {
        delete root.dataset.motion
      })
    })
  })

  router.afterEach(async () => {
    if (pageChanged) {
      const changed = pageChanged
      pageChanged = undefined
      await nextTick()
      changed()
    }
  })
}
