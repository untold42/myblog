(function () {
let available = false;
let enabled = true;
let ctx = null;
let queue = Promise.resolve();
let bgm = null;
let bgmStarted = false;
let bgmUnlocked = false;
let ambienceStarted = false;
let lastTick = 0;

const LS_KEY = '1999.snd';

function initAudio(ttsAvailable) {
  available = Boolean(ttsAvailable);
  enabled = localStorage.getItem(LS_KEY) !== 'off';
}

function audioAvailable() {
  return available;
}

function isEnabled() {
  return enabled && available;
}

function setEnabled(v) {
  enabled = Boolean(v);
  localStorage.setItem(LS_KEY, enabled ? 'on' : 'off');
}

function ensureCtx() {
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!ctx && Ctor) ctx = new Ctor();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  } catch {
    /* ignore */
  }
  return ctx;
}

/** 首次点击/按键时调用：解锁 WebAudio、起白噪音氛围、起 BGM */
function unlockAudio() {
  ensureCtx();
  startAmbience();
  attemptBgm();
}

// ---------------- ambience : white noise + CRT hum + faint crackle ----------------
function makeNoiseBuffer(seconds, kind = 'white') {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
  } else {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function startAmbience() {
  if (!ctx || ambienceStarted) return;
  ambienceStarted = true;
  try {
    const t = ctx.currentTime;

    // 白噪音：磁带/房间底噪
    const white = ctx.createBufferSource();
    white.buffer = makeNoiseBuffer(3, 'white');
    white.loop = true;
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'highpass';
    bp1.frequency.value = 320;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'lowpass';
    bp2.frequency.value = 5200;
    const wg = ctx.createGain();
    wg.gain.value = 0.011;
    white.connect(bp1).connect(bp2).connect(wg).connect(ctx.destination);
    white.start(t);

    // 低频房间嗡声
    const rumble = ctx.createBufferSource();
    rumble.buffer = makeNoiseBuffer(3, 'brown');
    rumble.loop = true;
    const rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 180;
    const rg = ctx.createGain();
    rg.gain.value = 0.02;
    rumble.connect(rlp).connect(rg).connect(ctx.destination);
    rumble.start(t);

    // CRT 60Hz 哼声
    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 60;
    const hg = ctx.createGain();
    hg.gain.value = 0.006;
    hum.connect(hg).connect(ctx.destination);
    hum.start(t);

    // 偶发轻微静电爆音
    setInterval(() => {
      if (!ctx || ctx.state !== 'running' || Math.random() < 0.55) return;
      try {
        const now = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * 0.03);
        const b = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = b;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 2200 + Math.random() * 1800;
        const g = ctx.createGain();
        g.gain.value = 0.008;
        src.connect(f).connect(g).connect(ctx.destination);
        src.start(now);
      } catch {
        /* ignore */
      }
    }, 5200);
  } catch {
    /* ignore */
  }
}

// ---------------- BGM ----------------
let bgmGestureBound = false;

function attemptBgm() {
  if (!bgm) return;
  try {
    bgm.muted = false;
    bgm.volume = 0.3;
    const p = bgm.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    /* ignore */
  }
}

function restartBgm() {
  try {
    if (!bgm) {
      startBgm();
      return;
    }
    bgm.pause();
    try {
      bgm.currentTime = 0;
      bgm.playbackRate = 1;
    } catch {
      /* ignore */
    }
    attemptBgm();
  } catch {
    /* ignore */
  }
}

function startBgm() {
  try {
    if (!bgm) {
      bgm = new Audio('./title.mp3');
      bgm.loop = true;
      bgm.volume = 0.3;
      bgm.preload = 'auto';
    }
    if (!bgmGestureBound) {
      bgmGestureBound = true;
      // 任何一次点击/按键都重新尝试播放（解决浏览器自动播放拦截）
      const onGesture = () => {
        ensureCtx();
        startAmbience();
        attemptBgm();
      };
      window.addEventListener('pointerdown', onGesture, { capture: true });
      window.addEventListener('keydown', onGesture, { capture: true });
    }
    attemptBgm();
  } catch {
    /* ignore */
  }
}

/** C-99 操控 BGM */
function fxBgm(action) {
  try {
    if (!bgm) startBgm();
    if (!bgm) return;
    if (action === 'pause') {
      bgm.pause();
      setTimeout(() => {
        if (bgm) {
          bgm.muted = false;
          bgm.volume = 0.3;
          bgm.play().catch(() => {});
        }
      }, 4200);
    } else if (action === 'mute') {
      bgm.muted = true;
      setTimeout(() => {
        if (bgm) bgm.muted = false;
      }, 4200);
    } else if (action === 'slow') {
      bgm.playbackRate = 0.72;
      setTimeout(() => {
        if (bgm) bgm.playbackRate = 1;
      }, 5200);
    } else {
      bgm.muted = false;
      bgm.playbackRate = 1;
      bgm.volume = 0.3;
      attemptBgm();
    }
  } catch {
    /* ignore */
  }
}

// ---------------- SFX ----------------
function beep(freq = 740, dur = 0.06, type = 'square', vol = 0.035) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    /* ignore */
  }
}

function click() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.016);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.14;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900 + Math.random() * 600;
    f.Q.value = 0.8;
    src.connect(f).connect(ctx.destination);
    src.start(t);
  } catch {
    /* ignore */
  }
}

/** 打字机逐字声 */
function tick() {
  if (!ctx) return;
  const now = performance.now();
  if (now - lastTick < 16) return;
  lastTick = now;
  try {
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.006);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200 + Math.random() * 900;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = 0.045;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  } catch {
    /* ignore */
  }
}

/** 气泡冒出 / 提示音 */
function pop() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.05);
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.09);
  } catch {
    /* ignore */
  }
}

/** 物理开关的闷响 */
function switchClunk() {
  if (!ctx) return;
  click();
  try {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.09);
  } catch {
    /* ignore */
  }
}

/** 开机提示音 */
function bootChime() {
  if (!ctx) return;
  beep(620, 0.08, 'square', 0.03);
  setTimeout(() => beep(930, 0.12, 'square', 0.03), 110);
}

/** 断电 / 关机滑音 */
function powerDown() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.55);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.55);
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f).connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.62);
  } catch {
    /* ignore */
  }
}

// ---------------- TTS ----------------
/**
 * 取回后端已预生成的语音（缓存命中很快），返回 { started, duration, done }。
 * 前端据此按音频时长同步打字机。
 */
function lookupOfflineSpeechUrl(text) {
  const clean = String(text || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200);
  const map = (window.__OFFLINE_DATA__ && window.__OFFLINE_DATA__.ttsMap) || {};
  return map[clean] || '';
}

async function playSpeech(text) {
  const none = { started: false, duration: 0, done: Promise.resolve() };
  if (!isEnabled() || !text || !text.trim()) return none;
  const srcUrl = lookupOfflineSpeechUrl(text);
  if (!srcUrl) return none;
  try {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = srcUrl;
    const duration = await new Promise((resolve) => {
      let settled = false;
      const finish = (d) => {
        if (settled) return;
        settled = true;
        resolve(d);
      };
      audio.addEventListener('loadedmetadata', () =>
        finish(Number.isFinite(audio.duration) ? audio.duration : 0),
      );
      audio.addEventListener('error', () => finish(0));
      setTimeout(() => finish(Number.isFinite(audio.duration) ? audio.duration : 0), 1200);
      audio.load();
    });
    const done = new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      audio.addEventListener('ended', finish, { once: true });
      audio.addEventListener('error', finish, { once: true });
      setTimeout(finish, Math.max(2000, (duration || 12) * 1000 + 2500));
    });
    let started = false;
    try {
      await audio.play();
      started = true;
    } catch {
      started = false;
    }
    if (!started) return none;
    return { started: true, duration, done };
  } catch {
    return none;
  }
}

function speak(text) {
  if (!isEnabled() || !text || !text.trim()) return queue;
  queue = queue.then(async () => {
    const s = await playSpeech(text);
    if (s && s.started) await s.done;
  });
  return queue;
}

window.Audio1999 = { initAudio, audioAvailable, isEnabled, setEnabled, unlockAudio, startBgm, restartBgm, fxBgm, playSpeech, beep, click, tick, pop, switchClunk, bootChime, powerDown };
})();
