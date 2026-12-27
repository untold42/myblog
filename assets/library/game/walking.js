const directions = {
  KeyW:'north', ArrowUp:'north', KeyS:'south', ArrowDown:'south',
  KeyA:'west', ArrowLeft:'west', KeyD:'east', ArrowRight:'east'
}
// Native pixels per second and time per animation frame are independent.
const walk = { speed: 88, frameMs: 150 }
const run = { speed: 144, frameMs: 105 }
const cycle = [0, 1, 0, -1]

// Never jump over a one-pixel edge, even after a frame stalls.
// Resolve axes independently so the player can slide along the furniture.
export function advance(actor, canStand, dx, dy) {
  const steps = Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))
  const x=actor.x, y=actor.y
  for(let i=0;i<steps;i++) {
    if (canStand(actor.x+dx/steps, actor.y)) actor.x += dx/steps
    if (canStand(actor.x, actor.y+dy/steps)) actor.y += dy/steps
  }
  return Math.hypot(actor.x-x,actor.y-y)
}

export function enableWalking(actor,canStand,draw,blocked,onStep) {
  const keys = new Set()
  let frame=0, last=0, phase=0, running=false

  function tick(now) {
    const held = [...keys].map(key=>directions[key])
    const dx = Number(held.includes('east'))-Number(held.includes('west'))
    const dy = Number(held.includes('south'))-Number(held.includes('north'))
    const elapsed = Math.max(0,Math.min(now-last,50))
    last=now
    const gait = running ? run : walk
    const distance = gait.speed * elapsed / 1000 / (Math.hypot(dx,dy)||1)
    const facing = held.at(-1)
    const moved = advance(actor,canStand,dx*distance,dy*distance)
    phase = moved ? (phase + elapsed/gait.frameMs) % cycle.length : 0
    const step = cycle[Math.floor(phase)]
    if (step && step !== actor.step) onStep(running)
    if (moved || actor.step!==step || actor.facing!==facing) {
      actor.facing=facing
      actor.step=step
      draw()
    }
    frame=requestAnimationFrame(tick)
  }
  function stop() {
    cancelAnimationFrame(frame)
    keys.clear()
    frame=phase=actor.step=0
    running=false
    draw()
  }
  window.addEventListener('keydown',event=>{
    running=event.shiftKey
    if (blocked() || !directions[event.code] || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (event.repeat) return
    keys.add(event.code)
    if (!frame) {
      last=performance.now()-16
      tick(performance.now())
    }
  })
  window.addEventListener('keyup',event=>{
    running=event.shiftKey
    if (keys.delete(event.code) && !keys.size) stop()
  })
  window.addEventListener('blur',stop)
  document.addEventListener('visibilitychange',stop)
  return stop
}
