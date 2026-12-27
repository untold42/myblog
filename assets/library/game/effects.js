// One mono WAV contains four 160 ms footsteps, then four 64 ms key taps.
// Trigger short slices from the actual animation, never from a repeating timer.
const stepLength = .160
const keyLength = .064
const variants = 4
const preference = 'library.effects'

export function createEffects(url) {
  let enabled = true
  try { enabled = localStorage.getItem(preference) !== 'off' } catch {}

  const Context = window.AudioContext || window.webkitAudioContext
  let context, buffer
  let foot = 0, key = 0, lastTap = -1
  const data = fetch(url).then(response => {
    if (!response.ok) throw Error('Effects unavailable')
    return response.arrayBuffer()
  }).catch(() => null)

  // Keep the game usable when audio is unavailable or autoplay is blocked.
  function unlock() {
    if (!enabled || !Context || document.hidden) return
    if (!context) {
      try { context = new Context({latencyHint:'interactive'}) } catch { return }
      data.then(bytes => bytes && context.decodeAudioData(bytes))
        .then(decoded => { buffer = decoded })
        .catch(() => {})
    }
    if (context.state === 'suspended') context.resume().catch(() => {})
  }
  window.addEventListener('keydown',unlock,true)
  window.addEventListener('pointerdown',unlock,true)
  window.addEventListener('pagehide',()=>context?.suspend().catch(()=>{}))

  function play(offset,length,volume) {
    if (!enabled || !buffer || document.hidden || context.state !== 'running') return
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = volume
    source.connect(gain).connect(context.destination)
    source.start(0,offset,length)
  }
  return {
    get enabled() { return enabled },
    toggle() {
      enabled = !enabled
      try { localStorage.setItem(preference,enabled?'on':'off') } catch {}
      if (enabled) unlock()
    },
    step(running) {
      play(foot * stepLength,stepLength,running ? .32 : .25)
      foot = (foot+1) % variants
    },
    type(text) {
      if (!enabled || !context || !/[\p{L}\p{N}]/u.test(text)) return
      if (context.currentTime - lastTap < .078) return
      lastTap = context.currentTime
      play(variants * stepLength + key * keyLength,keyLength,.11)
      key = (key+1) % variants
    }
  }
}
