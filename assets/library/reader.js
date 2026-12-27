import { bindRandomBook } from './random-book.js'
import { canExplore } from './mode.js'

// Outside the canvas, catalogue items are ordinary links as well as game choices.
const entries = Array.from(document.querySelectorAll('[data-choice]'))
const back = document.querySelector('[data-back]')
const home = document.querySelector('[data-home]')
const launch = document.querySelector('[data-launch]')
const random = document.querySelector('[data-random]')
bindRandomBook(random, entries.map(a => a.href))

// The ordinary link also works on touch devices and without JavaScript.
function updateHomeLink() {
  document.documentElement.classList.toggle('can-explore', canExplore.matches)
  if (!home) return
  home.href = home.pathname + (canExplore.matches ? '?view=return' : '')
  home.querySelector('span').textContent = canExplore.matches ? '返回图书馆' : '返回主页'
}
updateHomeLink()
canExplore.addEventListener('change', updateHomeLink)

let selected = 0

function highlight(index) {
  entries[selected]?.classList.remove('selected')
  selected = (index + entries.length) % entries.length
  entries[selected].classList.add('selected')
}
entries.forEach((entry,i) => {
  entry.addEventListener('focus', () => highlight(i))
  entry.addEventListener('pointermove', () => { if (i !== selected) highlight(i) })
})
if (entries.length) highlight(0)

// Go back to the actual game document when possible. This preserves its
// activated audio player, including in browsers that block autoplay on an
// Esc-triggered load. Direct visits still have ordinary Hugo return links.
document.addEventListener('click', event => {
  const link = event.target.closest('a')
  const nav = window.navigation
  if (!link || !nav || event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if (link === home && canExplore.matches) {
    let spot
    try { spot = JSON.parse(sessionStorage.getItem('library.readingSpot')) } catch { return }
    const game = nav.entries().find(entry => entry.key === spot?.entryKey)
    if (!game?.url || game.index >= nav.currentEntry.index ||
        new URL(game.url).pathname !== link.pathname) return
    event.preventDefault()
    nav.traverseTo(game.key).committed.catch(() => location.assign(link.href))
  } else if (link === back && nav.entries()[nav.currentEntry.index-1]?.url === link.href) {
    event.preventDefault()
    nav.back().committed.catch(() => location.assign(link.href))
  }
})

document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
      event.target.closest('input,textarea,select,[contenteditable],audio,video')) return
  if (event.code === 'Escape' && back && !document.fullscreenElement) {
    event.preventDefault()
    if (!event.repeat) back.click()
    return
  }
  if (event.code === 'KeyR' && random && !random.hidden) {
    event.preventDefault()
    if (!event.repeat) random.click()
    return
  }
  if (event.code === 'KeyF' && (entries.length || launch)) {
    event.preventDefault()
    if (!event.repeat) (entries[selected] || launch).click()
    return
  }
  if (!entries.length) return
  const forward = ['KeyS','ArrowDown','ArrowRight'].includes(event.code)
  if (!forward && !['KeyW','ArrowUp','ArrowLeft'].includes(event.code)) return
  event.preventDefault()
  highlight(selected + (forward ? 1 : -1))
  entries[selected].focus({preventScroll:true})
  entries[selected].scrollIntoView({block:'nearest'})
})

for (const button of document.querySelectorAll('.faudio-play')) {
  const audio = document.getElementById(button.getAttribute('aria-controls'))
  const state = button.querySelector('.audio-state')
  audio.controls = false
  button.hidden = false
  function update() {
    button.setAttribute('aria-pressed', String(!audio.paused))
    state.textContent = audio.paused ? '播放' : '暂停'
  }
  button.addEventListener('click', () => {
    if (audio.paused) audio.play().catch(() => { state.textContent = '重试' })
    else audio.pause()
  })
  audio.addEventListener('playing',update)
  audio.addEventListener('pause',update)
  audio.addEventListener('ended',update)
}
