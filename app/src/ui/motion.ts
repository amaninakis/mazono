import { reducedMotion } from './moments'

/*
 * One way of moving, on the phone and the computer alike (docs/DESIGN.md → Motion): things
 * that travel to a new place start fast and land softly. The direction follows the layout:
 * sideways on the phone, whose menu runs along the bottom; up and down on the computer, whose
 * menu is a column on the side. With reduced motion everything just changes.
 */

/** Fast start, soft landing (the same curve as sheets and the phone's page slide). */
export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/** How long a highlight takes to travel to its new place. */
export const TRAVEL_MS = 260

export function mayMove() {
  return !reducedMotion()
}
