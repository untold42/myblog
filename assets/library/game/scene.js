import { buildMap, views, visitors, width, height } from './map.js'
import { enableWalking } from './walking.js'
import { createInterface } from './dialogue.js'
import { createEffects } from './effects.js'
import { music, toggleMusic, unlockMusic } from '../library.js'
import { canExplore } from '../mode.js'

const canvas = document.getElementById('library-game')
const gameUI = document.getElementById('game-ui')
const gramophone = new Image()
let musicFrame=0
const main = canvas.parentElement
const ctx = canvas.getContext('2d', {alpha:false})
const view = new URL(location.href).searchParams.get('view')
const [x,y,facing] = view==='desk' ? [344,212,'north'] :
  visitors.find(person=>person.id===view)?.start || views[Number(view)-1] || views[0]
const actor = { x, y, facing, step:0 }
let showingMap = view === 'all'
let map, shade, ui, stop

// Keep the original framing for the nine numbered reference views.
function resize() {
  if (canvas.hidden) return
  const w = main.clientWidth, h = main.clientHeight
  if (!w || !h) return
  const original = views[Number(view)-1]
  canvas.width = showingMap ? width : original ? 320 : Math.max(320, Math.min(480,2*Math.round(120*w/h)))
  canvas.height = showingMap ? height : 240
  const scale = Math.min(w/canvas.width,h/canvas.height)
  canvas.style.width = Math.floor(canvas.width*scale)+'px'
  canvas.style.height = Math.floor(canvas.height*scale)+'px'
  ctx.imageSmoothingEnabled = false
  // Fit the vignette to the diagonal so the wings stay readable on wide screens.
  const radius = Math.hypot(canvas.width/2,canvas.height/2)
  shade = ctx.createRadialGradient(canvas.width/2,120,radius*.28,canvas.width/2,120,radius)
  shade.addColorStop(0,'#00000000')
  shade.addColorStop(.55,'#0000000e')
  shade.addColorStop(1,'#00000048')
  draw()
}

function drawActor() {
  const {x,y,facing,step}=actor
  const bx=Math.round(x)-16, by=Math.round(y)-32-Math.abs(step)
  const bulb = {north:11, south:16, west:9, east:23}[facing]
  const light=ctx.createRadialGradient(bx+bulb,by+26,0,bx+bulb,by+26,10)
  light.addColorStop(0, facing==='north' ? '#ff98272c' : '#ffa41f92')
  light.addColorStop(1,'#f9550000')
  ctx.fillStyle=light
  ctx.fillRect(bx+bulb-10,by+16,20,20)
  const pose = step === 0 ? facing : facing + (step > 0 ? 'A' : 'B')
  map.stamp(ctx,pose,bx,by)
}

function drawGramophone(x,y) {
  ctx.drawImage(gramophone,x,y)
  if (music.paused || showingMap || document.hidden ||
      Math.abs(actor.x-x)>canvas.width/2+36 || Math.abs(actor.y-y)>164) return
  const beat = Math.floor(music.currentTime*8)
  const angle = beat*Math.PI/4
  ctx.fillStyle='#e5b4ff'
  ctx.fillRect(x+14+Math.round(7*Math.cos(angle)),y+19+Math.round(1.5*Math.sin(angle)),2,1)
  // Rise from the bell in single-pixel steps, in sync with audio time.
  const t=beat%16
  const nx=x+2+Math.round(2*Math.cos(t*.45)), ny=y-1-t
  ctx.fillStyle=beat%32<16?'#ffd878':'#ee9dff'
  ctx.fillRect(nx,ny,3,2)
  ctx.fillRect(nx+2,ny-5,1,6)
  ctx.fillRect(nx+3,ny-5,2,2)
  if (!musicFrame) musicFrame=setTimeout(()=>{musicFrame=0;draw()},125)
}

function draw() {
  if (canvas.hidden) return
  ctx.fillStyle='black'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.save()
  if (!showingMap) ctx.translate(canvas.width/2-Math.round(actor.x),128-Math.round(actor.y))
  ctx.drawImage(map.ground,0,0)
  let placed = false
  for (const p of map.props) {
    if (!placed && p.depth>actor.y) {
      drawActor()
      placed=true
    }
    if (p.name==='gramophone') drawGramophone(p.x,p.y)
    else map.stamp(ctx,p.name,p.x,p.y)
  }
  if (!placed) drawActor()
  const target = map.nearby(actor.x,actor.y)
  if (target?.type==='visitor' && !showingMap && !ui.active) {
    const {x,top}=target
    ctx.fillStyle='#2d1332'
    ctx.fillRect(x-7,top-13,15,9)
    ctx.fillStyle='#ffe3a6'
    ctx.fillRect(x-6,top-12,13,7)
    ctx.fillRect(x-1,top-5,3,1)
    ctx.fillRect(x,top-4,1,1)
    ctx.fillStyle='#571848'
    for (const offset of [-3,0,3]) ctx.fillRect(x+offset,top-9,1,1)
  } else if (target && !showingMap && !ui.active) {
    const tx = target.type==='shelf'
      ? Math.round(Math.max(target.x+4,Math.min(actor.x,target.x+target.w-4)))
      : Math.round(target.x+target.w/2)
    const ty = target.y-(target.type==='reception'?56:target.type==='gramophone'?43:37)
    ctx.fillStyle='#ffe17b'
    for (let i=0;i<3;i++) ctx.fillRect(tx-2+i,ty+i,5-2*i,1)
  }
  ctx.restore()
  if (!showingMap) {
    ctx.fillStyle=shade
    ctx.fillRect(0,0,canvas.width,canvas.height)
  }
}

function toggleMap() {
  stop()
  showingMap = !showingMap
  resize()
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await main.requestFullscreen()
  } catch {
    ui.controls()
  }
}

function returnHome() {
  const [x,y,facing]=views[0]
  Object.assign(actor,{x,y,facing,step:0})
  draw()
}

// Returning from a book should leave Niko by the same shelf. A direct
// visit to the homepage always starts at the entrance.
function linkReadingRoom() {
  const key='library.readingSpot'
  // If the browser evicted the game, a history traversal loads it again.
  if (view==='return' || performance.getEntriesByType('navigation')[0]?.type==='back_forward') {
    try {
      const {x,y,facing}=JSON.parse(sessionStorage.getItem(key) || '{}')
      if (Number.isFinite(x) && Number.isFinite(y) && map.canStand(x,y) &&
          ['north','south','east','west'].includes(facing)) Object.assign(actor,{x,y,facing})
    } catch {}
  }
  main.addEventListener('click',event=>{
    if (!canvas.hidden && event.target.closest('#choices a, a.shelf, a.desk')) {
      const spot={x:actor.x,y:actor.y,facing:actor.facing,entryKey:window.navigation?.currentEntry?.key}
      try { sessionStorage.setItem(key,JSON.stringify(spot)) } catch {}
    }
  })
  window.addEventListener('pageshow',event=>{
    if (event.persisted && ui.active) ui.close()
  })
}

function interact() {
  const target = map.nearby(actor.x,actor.y)
  if (target?.type==='gramophone') {
    actor.facing=actor.y>=target.y ? 'north' : actor.x<target.x ? 'east' : 'west'
    toggleMusic()
    draw()
    return
  }
  unlockMusic()
  if (!target) return
  if (target.type==='visitor') {
    const dx=target.x-actor.x, dy=target.y-actor.y
    actor.facing = Math.abs(dx)>Math.abs(dy) && !target.desk
      ? (dx>0?'east':'west') : (dy>0?'south':'north')
  } else actor.facing='north'
  ui.interact(target)
  draw()
}

function input(event) {
  if (canvas.hidden || event.ctrlKey || event.metaKey || event.altKey) return
  const code=event.code
  if (ui.active) {
    event.preventDefault()
    ui.key(event)
    return
  }
  if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(code)) {
    unlockMusic()
    ui.dismiss()
    if (showingMap) event.preventDefault()
    return
  }
  if (!ui.isConfirm(code) && !['Escape','KeyX','KeyM','KeyU','KeyB','KeyH'].includes(code)) return
  event.preventDefault()
  if (event.repeat) return
  ui.dismiss()
  if (code==='KeyB') toggleMusic()
  else if (code==='KeyU' && document.fullscreenEnabled) toggleFullscreen()
  else if (code==='KeyM' || showingMap) toggleMap()
  else if (code==='KeyH') ui.controls()
  else if (code==='Escape' || code==='KeyX') ui.pauseMenu()
  else if (ui.isConfirm(code)) interact()
}

async function start() {
  const atlas = new Image()
  atlas.src = canvas.dataset.atlas
  gramophone.src = new URL('gramophone.svg',import.meta.url)
  await Promise.all([atlas.decode(),gramophone.decode()])
  map = buildMap(atlas)
  linkReadingRoom()
  const effects = createEffects(canvas.dataset.effects)
  ui = createInterface({map,effects,freeze:()=>stop(),toggleMap,toggleFullscreen,returnHome,draw})
  window.addEventListener('keydown',input)
  stop=enableWalking(actor,map.canStand,draw,()=>canvas.hidden || ui.active || showingMap,effects.step)
  music.addEventListener('playing',draw)
  music.addEventListener('pause',draw)
  canvas.addEventListener('click',()=>{
    ui.dismiss()
    if (showingMap) toggleMap()
    else interact()
  })
  new ResizeObserver(resize).observe(main)
  document.addEventListener('fullscreenchange',resize)
  if (!view) ui.controls()
}

function showIllustration() {
  main.classList.remove('in-game')
  main.setAttribute('aria-label',main.dataset.site)
  canvas.hidden = gameUI.hidden = true
  if (ui?.active) ui.close()
  stop?.()
}

// Keep one scene if a desktop window crosses the mobile breakpoint and back.
let startup
async function updateMode() {
  if (!canExplore.matches) return showIllustration()
  main.classList.add('in-game')
  try {
    startup ??= start()
    await startup
    if (!canExplore.matches) return
    main.setAttribute('aria-label','夜间图书馆')
    canvas.hidden = gameUI.hidden = false
    resize()
  } catch (error) {
    showIllustration()
    console.error(error)
  }
}
updateMode()
canExplore.addEventListener('change',updateMode)
