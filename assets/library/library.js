import { bindRandomBook } from './random-book.js';

/* Preserve ordinary links when JS or native dialogs are unavailable. */
for (const link of document.querySelectorAll('[data-dialog]')) {
  const dialog = document.getElementById(link.dataset.dialog);
  if (!dialog.showModal) continue;
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.showModal();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}

const desk = document.querySelector('.desk');
if (desk) bindRandomBook(desk, JSON.parse(desk.dataset.posts));

const cat = document.querySelector('.cat');
let nap;
cat.addEventListener('click', () => {
  clearTimeout(nap);
  cat.classList.add('pet');
  nap = setTimeout(() => cat.classList.remove('pet'), 1900);
});

const dust = document.querySelector('.dust');
for (let i = 0; i < 22; i++) {
  const mote = document.createElement('i');
  mote.style.left = Math.random() * 100 + '%';
  mote.style.top = Math.random() * 100 + '%';
  mote.style.animationDelay = -Math.random() * 8 + 's';
  mote.style.animationDuration = 4 + Math.random() * 5 + 's';
  dust.append(mote);
}

export const music = document.getElementById('soundtrack');
const positionKey = 'library.library-stroll.position';
const button = document.getElementById('music');
const statusLine = document.getElementById('sound-status');
let messageTimer;
function notify(message) {
  clearTimeout(messageTimer);
  statusLine.textContent = message;
  messageTimer = setTimeout(() => { statusLine.textContent = ''; }, 1800);
}

function updateMusic() {
  const playing = !music.paused && !music.error;
  button.setAttribute('aria-pressed', String(playing));
  button.title = (playing ? '暂停' : '播放') + ' Library Stroll · Nightmargin';
  button.setAttribute('aria-label', button.title);
}
music.volume = 0.38;
music.addEventListener('playing', updateMusic);
music.addEventListener('pause', updateMusic);
music.addEventListener('error', updateMusic);
button.hidden = false;
button.addEventListener('click', toggleMusic);

export function toggleMusic() {
  waitingForGesture = false;
  const play = music.paused;
  try { localStorage.setItem('library.music', play ? 'on' : 'off'); } catch {}
  if (play) {
    music.play().then(() => notify('♪ Library Stroll · Nightmargin'))
      .catch(() => notify('音乐暂时无法播放'));
  } else {
    music.pause();
    notify('音乐已暂停');
  }
}

// Let the game resolve the focused object before attempting autoplay.
// Interacting with the gramophone should toggle playback only once.
let waitingForGesture = false;
export function unlockMusic() {
  if (!waitingForGesture) return;
  waitingForGesture = false;
  music.play().catch(() => {});
}
document.querySelector('.room').addEventListener('click', event => {
  if (!button.contains(event.target)) unlockMusic();
});
window.addEventListener('pageshow', async () => {
  // Set the media start position before play(), including on a fresh
  // document created by Esc. Do not seek the article's own audio player.
  try {
    const position = Number(sessionStorage.getItem(positionKey));
    if (Number.isFinite(position) && position > 0) music.currentTime = position;
  } catch {}
  try {
    if (localStorage.getItem('library.music') === 'off') return;
  } catch {}
  try {
    await music.play();
  } catch (error) {
    waitingForGesture = error.name === 'NotAllowedError';
  }
});
window.addEventListener('pagehide', () => {
  waitingForGesture = false;
  music.pause();
  // Leaving again before metadata is ready must not replace a saved cue with zero.
  if (music.readyState >= HTMLMediaElement.HAVE_METADATA) {
    try { sessionStorage.setItem(positionKey, String(music.currentTime)); } catch {}
  }
});
