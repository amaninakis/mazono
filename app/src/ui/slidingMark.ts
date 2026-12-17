import type { Directive } from 'vue'
import { EASE_OUT, mayMove, TRAVEL_MS } from './motion'

/*
 * v-sliding-mark: the highlight behind the chosen item of a row or a list travels to the new
 * choice instead of jumping (the Money and Oil tabs, the side menu and the settings list on a
 * computer). One element, `.sliding-mark`, is drawn behind the items and moved there; the
 * container gets `has-mark`, so its CSS can drop the chosen item's own background. Where the
 * mark is hidden by CSS (say on a phone), the item's own background shows as before.
 *
 * The mark is placed from where the chosen item really is on screen, so it follows right to
 * left (Arabic) and any wrapping without knowing about them.
 */

interface MarkOptions {
  /** Finds the chosen item inside the container, e.g. "button.selected". */
  selector: string
  /** Pixels to leave around the item on every side. */
  inset?: number
}

interface MarkState {
  mark: HTMLElement
  options: MarkOptions
  observer: MutationObserver
  resize: ResizeObserver
  frame: number
  /** Where the mark was last put; none until the first chosen item is found. */
  place?: { x: number; y: number; width: number; height: number }
}

const states = new WeakMap<HTMLElement, MarkState>()

function measure(container: HTMLElement, options: MarkOptions) {
  const chosen = container.querySelector<HTMLElement>(options.selector)
  if (!chosen || !chosen.offsetParent) {
    return undefined
  }
  const box = container.getBoundingClientRect()
  const item = chosen.getBoundingClientRect()
  const inset = options.inset ?? 0

  return {
    x: item.left - box.left - container.clientLeft + container.scrollLeft + inset,
    y: item.top - box.top - container.clientTop + container.scrollTop + inset,
    width: item.width - 2 * inset,
    height: item.height - 2 * inset,
  }
}

function transformOf(place: { x: number; y: number }) {
  return `translate(${place.x}px, ${place.y}px)`
}

/** Put the mark under the chosen item; travel there when it was elsewhere and may move. */
function update(container: HTMLElement, travel: boolean) {
  const state = states.get(container)
  if (!state) {
    return
  }
  const place = measure(container, state.options)
  const { mark } = state
  if (!place) {
    mark.style.opacity = '0'
    state.place = undefined

    return
  }

  const from = state.place
  mark.style.opacity = '1'
  mark.style.width = `${place.width}px`
  mark.style.height = `${place.height}px`
  mark.style.transform = transformOf(place)
  state.place = place

  const moved =
    from && (from.x !== place.x || from.y !== place.y || from.width !== place.width)
  if (travel && moved && mayMove()) {
    mark.animate(
      [
        { transform: transformOf(from), width: `${from.width}px`, height: `${from.height}px` },
        {
          transform: transformOf(place),
          width: `${place.width}px`,
          height: `${place.height}px`,
        },
      ],
      { duration: TRAVEL_MS, easing: EASE_OUT },
    )
  }
}

function schedule(container: HTMLElement, travel: boolean) {
  const state = states.get(container)
  if (!state) {
    return
  }
  cancelAnimationFrame(state.frame)
  state.frame = requestAnimationFrame(() => update(container, travel))
}

export const vSlidingMark: Directive<HTMLElement, MarkOptions> = {
  mounted(container, binding) {
    const mark = document.createElement('span')
    mark.className = 'sliding-mark'
    mark.setAttribute('aria-hidden', 'true')
    container.prepend(mark)
    container.classList.add('has-mark')

    // A new choice (a class or aria-current changing) travels; a new size just moves.
    const observer = new MutationObserver(() => schedule(container, true))
    observer.observe(container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'aria-current', 'aria-selected'],
    })
    const resize = new ResizeObserver(() => schedule(container, false))
    resize.observe(container)

    states.set(container, { mark, options: binding.value, observer, resize, frame: 0 })
    schedule(container, false)
  },
  updated(container, binding) {
    const state = states.get(container)
    if (state) {
      state.options = binding.value
    }
  },
  beforeUnmount(container) {
    const state = states.get(container)
    if (!state) {
      return
    }
    state.observer.disconnect()
    state.resize.disconnect()
    cancelAnimationFrame(state.frame)
    states.delete(container)
  },
}
