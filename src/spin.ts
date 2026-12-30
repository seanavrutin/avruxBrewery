const FULL = Math.PI * 2
const REST_MS = 3000
const RETURN_MS = 1200

/**
 * Lets a finger spin the bottle: it follows the drag, coasts after a flick, and turns back to the front
 * once left alone. `radius` is the bottle's, in screen pixels. Returns the cleanup.
 */
export function spin(area: HTMLElement, radius: () => number, draw: (turn: number) => void) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const listening = new AbortController()
  let turn = still ? 0 : -2.6
  let speed = 0
  let held: { id: number; x: number; time: number } | null = null
  let frame = 0
  let timer = 0

  const stop = () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }

  function goHome() {
    const from = turn
    const home = Math.round(turn / FULL) * FULL
    const start = performance.now()
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, Math.max(0, now - start) / RETURN_MS)
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
      turn = t === 1 ? 0 : from + (home - from) * eased
      draw(turn)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  function coast() {
    let last = performance.now()
    const step = (now: number) => {
      const seconds = Math.max(0, now - last) / 1000
      last = now
      turn += speed * seconds
      speed *= Math.exp(-seconds / 0.8)
      draw(turn)
      if (Math.abs(speed) > 0.15) frame = requestAnimationFrame(step)
      else if (turn) timer = window.setTimeout(goHome, REST_MS)
    }
    frame = requestAnimationFrame(step)
  }

  const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', handler: (event: PointerEvent) => void) =>
    area.addEventListener(type, handler, { signal: listening.signal })

  on('pointerdown', (event) => {
    if (held || event.button !== 0) return
    stop()
    speed = 0
    held = { id: event.pointerId, x: event.clientX, time: event.timeStamp }
    area.setPointerCapture(event.pointerId)
  })
  on('pointermove', (event) => {
    if (held?.id !== event.pointerId) return
    const moved = (event.clientX - held.x) / radius()
    const seconds = Math.max(1, event.timeStamp - held.time) / 1000
    speed = speed * 0.4 + (moved / seconds) * 0.6
    held = { id: event.pointerId, x: event.clientX, time: event.timeStamp }
    turn += moved
    draw(turn)
  })
  const release = (event: PointerEvent) => {
    if (held?.id !== event.pointerId) return
    // A finger that paused before lifting was looking, not flicking
    const flicked = event.type === 'pointerup' && event.timeStamp - held.time < 80 && !still
    speed = flicked ? Math.max(-20, Math.min(20, speed)) : 0
    held = null
    coast()
  }
  on('pointerup', release)
  on('pointercancel', release)

  // Arrives with a turn, which also shows that it can
  goHome()
  return () => {
    stop()
    listening.abort()
  }
}
