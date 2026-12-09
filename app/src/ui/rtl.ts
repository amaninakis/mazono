/**
 * Right-to-left helpers. In Arabic the page is mirrored (`dir="rtl"` on <html>): the start of
 * a row is on the right, "next" is to the left, and a scrolled row's scrollLeft runs from 0
 * down to minus its width.
 */
export function isRtl(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dir === 'rtl'
}

/** 1 when "forward" is to the right (left-to-right languages), -1 when it is to the left. */
export function forwardSign(): 1 | -1 {
  return isRtl() ? -1 : 1
}

/** How far a row is scrolled from its start, in either direction. */
export function scrolledFromStart(element: HTMLElement): number {
  return Math.abs(element.scrollLeft)
}

/** Scrolls a row by the smallest amount that brings `child` at least `margin` px inside it. */
export function scrollIntoRow(
  element: HTMLElement,
  child: HTMLElement,
  margin: number,
  behavior: ScrollBehavior,
) {
  const outer = element.getBoundingClientRect()
  const inner = child.getBoundingClientRect()
  if (inner.left < outer.left + margin) {
    element.scrollBy({ left: inner.left - (outer.left + margin), behavior })
  } else if (inner.right > outer.right - margin) {
    element.scrollBy({ left: inner.right - (outer.right - margin), behavior })
  }
}

/** Scrolls a row so `child` is in its middle (as far as the row can go). */
export function centreInRow(
  element: HTMLElement,
  child: HTMLElement,
  behavior: ScrollBehavior,
) {
  const outer = element.getBoundingClientRect()
  const inner = child.getBoundingClientRect()
  const delta = inner.left + inner.width / 2 - (outer.left + outer.width / 2)
  element.scrollBy({ left: delta, behavior })
}

/**
 * An arrow from one thing to the next in reading order ("985 → 187"), turned round right to
 * left.
 */
export function forwardArrow(): string {
  return isRtl() ? '←' : '→'
}
