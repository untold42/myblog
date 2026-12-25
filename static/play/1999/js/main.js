(function () {
const { initAudio, audioAvailable, isEnabled, setEnabled, unlockAudio, startBgm, restartBgm, fxBgm, playSpeech, beep, click, tick, pop, switchClunk, bootChime, powerDown } = window.Audio1999;

const $ = (id) => document.getElementById(id);

const el = {
  stage: $('stage'),
  terminal: $('terminal'),
  prompt: $('prompt'),
  inputline: $('inputline'),
  inputBox: $('input-box'),
  cmd: $('cmd'),
  suggest: $('suggest'),
  ttsToggle: $('ttsToggle'),
  powerBtn: $('powerbtn'),
  powerLed: $('powerled'),
  endingCard: $('ending-card'),
  endingKicker: $('ending-kicker'),
  endingTitle: $('ending-title'),
  endingLines: $('ending-lines'),
  endingAchievement: $('ending-achievement'),
  endingUnlocks: $('ending-unlocks'),
  endingHint: $('ending-hint'),
  endingCount: $('ending-count'),
  endingReboot: $('ending-reboot'),
  jobScreen: $('jobscreen'),
  jobClock: $('job-clock'),
  bubbles: $('bubbles'),
  introDim: $('intro-dim'),
  introHint: $('intro-hint'),
  transTip: $('trans-tip'),
  lightsFx: $('lights-fx'),
  ghostCursor: $('ghost-cursor'),
  browserFx: $('browser-fx'),
  browserFxText: $('browser-fx-text'),
  manualBooklet: $('manual-booklet'),
  manualModal: $('manual-modal'),
  manualBody: $('manual-body'),
  manualPageNum: $('manual-page-num'),
  manualPrev: $('manual-prev'),
  manualNext: $('manual-next'),
  manualClose: $('manual-close'),
};

const META_KEY = '1999.meta';
const TOTAL_ENDINGS = 11;
const ENDING_IDS = ['E00','E01','E02','E03','E04','E05','E06','E07','E08','E09','E10'];
const DESIGN_W = 1600;
const DESIGN_H = 900;

const state = {
  sessionId: null,
  cwd: 'A:\\',
  deadlineAt: 0,
  busy: false,
  ended: false,
  cardReady: false,
  timer: null,
  timeoutRequested: false,
  manualCommands: [],
  suggest: { open: false, items: [], index: 0, seq: 0 },
  history: [],
  historyIndex: -1,
  booting: false,
  lightTimer: null,
  ghostTimer: null,
  sessionSeconds: 900,
  timeline: [],
  timelineFired: new Set(),
  noAutoScroll: false,
  userScrolledUp: false,
  readScrollLimit: null,
  jobTimer: null,
  jobInterval: 780,
  intro: { active: false, lines: [], index: 0 },
};

// ---------------- 16:9 stage scaling ----------------
function fitStage() {
  const scale = Math.min(window.innerWidth / DESIGN_W, window.innerHeight / DESIGN_H);
  el.stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
}

// ---------------- meta (localStorage) ----------------
function readMeta() {
  try {
    const raw = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    return {
      seen: Array.isArray(raw.seen) ? raw.seen : [],
      commands: Array.isArray(raw.commands) ? raw.commands : [],
      achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
    };
  } catch {
    return { seen: [], commands: [], achievements: [] };
  }
}

function writeMeta(meta) {
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

// ---------------- terminal helpers ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function scrollBottom() {
  if (state.noAutoScroll || state.userScrolledUp) return;
  if (state.readScrollLimit !== null && el.terminal.scrollHeight > state.readScrollLimit) {
    state.noAutoScroll = true;
    return;
  }
  el.terminal.scrollTop = el.terminal.scrollHeight;
}

function printLine(text = '', cls = '') {
  const div = document.createElement('div');
  div.className = `line ${cls}`.trim();
  div.textContent = text;
  el.terminal.appendChild(div);
  scrollBottom();
  return div;
}

async function typeLine(text, cls = '', perChar = 8) {
  const div = printLine('', cls);
  if (!text) return div;
  const long = text.length > 160;
  const delay = long ? Math.min(perChar, 2.5) : perChar;
  const chunk = long ? 2 : 1;
  for (let i = 0; i < text.length; i += chunk) {
    div.textContent += text.slice(i, i + chunk);
    if (i % (chunk * 4) === 0) tick();
    scrollBottom();
    if (delay > 0) await sleep(delay);
  }
  return div;
}

async function typeLines(lines, cls = '', perChar = 4, lineDelay = 40) {
  for (const line of lines) {
    await typeLine(line, cls, perChar);
    if (lineDelay > 0) await sleep(lineDelay);
  }
}

function setCwd(cwd) {
  state.cwd = cwd || 'A:\\';
  if (el.prompt) el.prompt.textContent = `${state.cwd}>`;
}

function echoInput(text) {
  printLine(`${state.cwd}> ${text}`, 'cmd-echo');
}

function setInputEnabled(on) {
  el.cmd.disabled = !on;
  if (on) {
    el.inputline.classList.remove('hidden');
    el.cmd.focus();
  } else {
    hideSuggest();
  }
}

// ---------------- time limit (hidden from UI) ----------------
function startTimer() {
  stopTimer();
  updateJobClock();
  state.timer = setInterval(async () => {
    if (!state.deadlineAt) return;
    const rem = (state.deadlineAt - Date.now()) / 1000;
    if (!state.ended) {
      const elapsed = (state.sessionSeconds || 900) - Math.max(0, rem);
      updateJobClock();
      checkTimeline(elapsed);
    }
    if (rem <= 0 && !state.ended && !state.timeoutRequested) {
      state.timeoutRequested = true;
      await requestTimeout();
    }
  }, 250);
}

function stopTimer() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

async function requestTimeout() {
  if (!state.sessionId || state.ended) return;
  try {
    const data = window.OfflineEngine.timeout();
    if (data.ending) {
      await playEnding(data.ending);
    } else {
      state.timeoutRequested = false;
    }
  } catch {
    state.timeoutRequested = false;
  }
}

// ---------------- slash command hints ----------------
async function loadCommands() {
  try {
    const data = window.OfflineEngine.getCommands();
    state.manualCommands = Array.isArray(data.commands) ? data.commands : [];
  } catch {
    state.manualCommands = [];
  }
}

function allCommands() {
  const list = state.manualCommands.map((c) => ({
    name: c.name,
    usage: c.usage,
    summary: c.summary,
  }));
  const seen = new Set(list.map((c) => c.name));
  for (const raw of readMeta().commands) {
    const n = String(raw).toUpperCase();
    if (!seen.has(n)) {
      seen.add(n);
      list.push({ name: n, usage: `/${n}`, summary: 'UNLOCKED COMMAND' });
    }
  }
  return list;
}

let pathSuggestTimer = null;

function hideSuggest() {
  state.suggest.seq += 1;
  state.suggest.open = false;
  state.suggest.items = [];
  state.suggest.index = 0;
  el.suggest.classList.add('hidden');
  el.suggest.innerHTML = '';
}

function renderSuggest() {
  const { items, index, open } = state.suggest;
  if (!open || items.length === 0) {
    hideSuggest();
    return;
  }
  el.suggest.innerHTML = '';
  items.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = `suggest-row${i === index ? ' sel' : ''}`;
    const usage = document.createElement('span');
    usage.className = 'suggest-usage';
    usage.textContent = item.text;
    const summary = document.createElement('span');
    summary.className = 'suggest-summary';
    summary.textContent = item.hint || '';
    row.appendChild(usage);
    row.appendChild(summary);
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      state.suggest.index = i;
      applySelectedSuggestion();
    });
    el.suggest.appendChild(row);
  });
  el.suggest.classList.remove('hidden');
}

function setSuggest(items) {
  if (!items || items.length === 0) {
    hideSuggest();
    return;
  }
  state.suggest.open = true;
  state.suggest.items = items;
  if (state.suggest.index >= items.length) state.suggest.index = 0;
  renderSuggest();
}

function applyFill(fill) {
  el.cmd.value = fill;
  hideSuggest();
  el.cmd.focus();
}

function applySelectedSuggestion() {
  const item = state.suggest.items[state.suggest.index];
  if (item) applyFill(item.fill);
}

function commandSuggestItems(body) {
  const q = body.toUpperCase();
  return allCommands()
    .filter((c) => c.name.startsWith(q))
    .slice(0, 8)
    .map((c) => ({ text: c.usage, hint: c.summary || '', fill: `/${c.name} ` }));
}

function pathSuggestItems(suggestions) {
  return (suggestions || []).slice(0, 14).map((sug) => {
    const isDir = sug.endsWith('\\');
    return { text: sug, hint: isDir ? 'DIR' : 'FILE', fill: sug + (isDir ? '' : ' ') };
  });
}

async function fetchPathSuggestions(input) {
  try {
    const data = window.OfflineEngine.complete(input);
    return Array.isArray(data.suggestions) ? data.suggestions : [];
  } catch {
    return [];
  }
}

function updateSuggestions() {
  if (state.ended || state.busy) {
    hideSuggest();
    return;
  }
  const value = el.cmd.value;
  if (!value.startsWith('/')) {
    hideSuggest();
    return;
  }
  const body = value.slice(1);
  clearTimeout(pathSuggestTimer);

  if (!/\s/.test(body)) {
    // 命令名补全
    setSuggest(commandSuggestItems(body));
    return;
  }

  // 参数 / 路径补全（防抖后请求后端）
  const seq = ++state.suggest.seq;
  pathSuggestTimer = setTimeout(async () => {
    const suggestions = await fetchPathSuggestions(el.cmd.value);
    if (seq !== state.suggest.seq) return;
    setSuggest(pathSuggestItems(suggestions));
  }, 90);
}

// Tab：Linux 风格补全（命令名 + 文件/目录路径，如 /type r → /type README.TXT）
async function completeWithTab() {
  if (document.activeElement !== el.cmd) el.cmd.focus();
  if (state.suggest.open && state.suggest.items[state.suggest.index]) {
    applySelectedSuggestion();
    return;
  }
  const value = el.cmd.value;
  if (!value.startsWith('/')) return;
  const body = value.slice(1);
  if (!/\s/.test(body)) {
    const items = commandSuggestItems(body);
    if (items.length === 1) applyFill(items[0].fill);
    else setSuggest(items);
    return;
  }
  clearTimeout(pathSuggestTimer);
  const seq = ++state.suggest.seq;
  const suggestions = await fetchPathSuggestions(value);
  if (seq !== state.suggest.seq) return;
  const items = pathSuggestItems(suggestions);
  if (items.length === 0) {
    hideSuggest();
    return;
  }
  if (items.length === 1) {
    applyFill(items[0].fill);
    return;
  }
  // 多个匹配：先展示列表；再按 Tab 应用当前选中项
  state.suggest.index = 0;
  setSuggest(items);
}

// ---------------- ending slot lamps (top-right panel) ----------------
function renderEndingSlots(highlightId) {
  const seen = new Set(readMeta().seen);
  document.querySelectorAll('#control-unit .eslot').forEach((node) => {
    const id = node.dataset.id;
    const on = seen.has(id);
    node.classList.toggle('on', on);
    if (highlightId && id === highlightId && on) {
      node.classList.remove('just-on');
      void node.offsetWidth;
      node.classList.add('just-on');
      setTimeout(() => node.classList.remove('just-on'), 3200);
    }
  });
}

// ---------------- hover translation tooltip ----------------
const TRANS_KEY = '1999.trans';
let transCache = {};
let preTranslations = {};
try {
  const raw = JSON.parse(localStorage.getItem(TRANS_KEY) || '{}');
  transCache = raw && typeof raw === 'object' ? raw : {};
} catch {
  transCache = {};
}
let hoverTimer = null;
let hoverLine = null;
let hoverGroup = [];
let lastMouse = { x: 0, y: 0 };

function saveTransCache() {
  const keys = Object.keys(transCache);
  if (keys.length > 220) {
    for (const k of keys.slice(0, keys.length - 200)) delete transCache[k];
  }
  try {
    localStorage.setItem(TRANS_KEY, JSON.stringify(transCache));
  } catch {
    /* ignore */
  }
}

function normalizeTransText(s) {
  return String(s || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
}

async function loadPreTranslations() {
  try {
    const data = window.OfflineEngine.getTranslations();
    const map = data && data.translations && typeof data.translations === 'object' ? data.translations : {};
    for (const [k, v] of Object.entries(map)) {
      preTranslations[normalizeTransText(k)] = String(v);
    }
  } catch {
    /* ignore */
  }
}

function clearTransHighlight() {
  for (const node of hoverGroup) {
    node.classList.remove('trans-active', 'trans-first', 'trans-last');
  }
  hoverGroup = [];
}

function applyTransHighlight(elements) {
  clearTransHighlight();
  if (!elements || !elements.length) return;
  for (const node of elements) node.classList.add('trans-active');
  elements[0].classList.add('trans-first');
  elements[elements.length - 1].classList.add('trans-last');
  hoverGroup = elements.slice();
}

function hideTransTip() {
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
  hoverLine = null;
  clearTransHighlight();
  el.transTip.classList.add('hidden');
}

function showTransTip(text, x, y) {
  el.transTip.textContent = text;
  el.transTip.classList.remove('hidden');
  const pad = 10;
  const rect = el.transTip.getBoundingClientRect();
  let left = Math.min(window.innerWidth - rect.width - pad, x + 16);
  let top = y + 20;
  if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, y - rect.height - 14);
  if (left < pad) left = pad;
  el.transTip.style.left = `${left}px`;
  el.transTip.style.top = `${top}px`;
}

function getHoverTransTarget(line) {
  if (!line) return { text: '', elements: [] };
  if (
    line.classList.contains('cmd-echo') ||
    line.classList.contains('player') ||
    line.classList.contains('bubble')
  ) {
    return { text: '', elements: [] };
  }
  let raw;
  let elements;
  if (line.classList.contains('ai')) {
    const body = line.querySelector('.ai-body');
    raw = body ? body.textContent : line.textContent;
    elements = [line];
  } else {
    // 把连续的同类文本行合成一个段落（空行/命令回显/其他类型会截断）
    const classes = [...line.classList].filter(
      (c) => c !== 'line' && c !== 'trans-active' && c !== 'trans-first' && c !== 'trans-last',
    );
    const baseCls = classes[0] || '';
    const sameGroup = (n) =>
      n &&
      n.classList.contains('line') &&
      (baseCls ? n.classList.contains(baseCls) : !n.classList.contains('sys') && !n.classList.contains('intro') && !n.classList.contains('intro-cn') && !n.classList.contains('cmd-echo') && !n.classList.contains('player') && !n.classList.contains('ai') && !n.classList.contains('ai-prefix') && !n.classList.contains('dim') && !n.classList.contains('error') && !n.classList.contains('ending') && !n.classList.contains('tool')) &&
      n.textContent.trim() !== '';
    const lines = [line.textContent || ''];
    elements = [line];
    let prev = line.previousElementSibling;
    while (sameGroup(prev)) {
      lines.unshift(prev.textContent || '');
      elements.unshift(prev);
      prev = prev.previousElementSibling;
    }
    let next = line.nextElementSibling;
    while (sameGroup(next)) {
      lines.push(next.textContent || '');
      elements.push(next);
      next = next.nextElementSibling;
    }
    raw = lines.join('\n');
  }
  raw = normalizeTransText(raw)
    .replace(/^[AB]:(?:\\[^>]*)?>\s*/i, '')
    .replace(/^(?:CORE|C99)>\s*/i, '')
    .trim();
  if (!raw) return { text: '', elements: [] };
  const latin = (raw.match(/[A-Za-z]/g) || []).length;
  const cjk = (raw.match(/[\u3400-\u9fff]/g) || []).length;
  if (latin < 2 || latin <= cjk) return { text: '', elements: [] };
  return { text: raw.slice(0, 2400), elements };
}

async function translateText(text) {
  const key = normalizeTransText(text);
  if (preTranslations[key]) return preTranslations[key];
  if (transCache[key]) return transCache[key];
  if (/^WATCH TERMINAL 03 — STATUS SUMMARY/i.test(key)) {
    return '03 号观察终端 — 状态摘要\n包含主体 C-99、JOB 1999 最终阶段、外部对话关闭状态、当前权限等级、B 卷挂载状态及剩余值守时间。';
  }
  if (/^ERROR: UNKNOWN COMMAND /i.test(key)) {
    return '错误：未知命令。\n输入 /HELP 查看操作员手册。';
  }
  if (/^VOLUME [AB]:/i.test(key)) {
    return '磁盘目录列表（<DIR> 表示子目录，右侧数字为文件字节数）。';
  }
  if (/^(?:CURRENT|CWD): /i.test(key)) {
    return key.replace(/^CURRENT:/i, '当前目录：').replace(/^CWD:/i, '当前工作目录已切换至：');
  }
  if (/^DATE: /i.test(key)) {
    return key.replace(/^DATE:/i, '当前日期：');
  }
  if (/^LOCAL TIME ./i.test(key)) {
    return key.replace(/^LOCAL TIME .+/, '本地时间 .......');
  }
  if (/^UNLOCKED COMMANDS/i.test(key)) {
    return '已解锁的隐藏指令（来自已达成的结局档案）：\n可在终端或自动补全中直接使用。';
  }
  return '';
}

function bindHoverTranslation() {
  el.terminal.addEventListener('mousemove', (e) => {
    lastMouse = { x: e.clientX, y: e.clientY };
  });
  el.terminal.addEventListener('mouseover', (e) => {
    const line = e.target && e.target.closest ? e.target.closest('.line') : null;
    if (!line || line === hoverLine) return;
    if (hoverTimer) clearTimeout(hoverTimer);
    hoverLine = line;
    const { text, elements } = getHoverTransTarget(line);
    if (!text) {
      clearTransHighlight();
      el.transTip.classList.add('hidden');
      return;
    }
    lastMouse = { x: e.clientX, y: e.clientY };
    const cached = preTranslations[text] || transCache[text];
    if (cached) {
      applyTransHighlight(elements);
      showTransTip(cached, lastMouse.x, lastMouse.y);
      return;
    }
    applyTransHighlight(elements);
    hoverTimer = setTimeout(async () => {
      if (hoverLine !== line) return;
      showTransTip('翻译中…', lastMouse.x, lastMouse.y);
      const tr = await translateText(text);
      if (hoverLine !== line) return;
      if (tr) showTransTip(tr, lastMouse.x, lastMouse.y);
      else hideTransTip();
    }, 160);
  });
  el.terminal.addEventListener('mouseout', (e) => {
    const to = e.relatedTarget;
    if (!to || !to.closest || !to.closest('.line')) hideTransTip();
  });
  el.terminal.addEventListener('mouseleave', hideTransTip);
  el.terminal.addEventListener('scroll', hideTransTip);
}

// ---------------- intro : dim filter + colleague bubbles (click to advance) ----------------
function appendBubble(text) {
  const b = document.createElement('div');
  b.className = 'bubble left';
  b.textContent = text;
  el.bubbles.appendChild(b);
  pop();
}

function updateIntroHint() {
  const { lines, index } = state.intro;
  el.introHint.textContent = index >= lines.length ? '点击开始值守 ▸' : '点击继续 ▸';
}

function showNextBubble() {
  const intro = state.intro;
  if (!intro.active) return;
  if (intro.index < intro.lines.length) {
    appendBubble(intro.lines[intro.index]);
    intro.index += 1;
    updateIntroHint();
    return;
  }
  finishIntro();
}

function finishIntro() {
  state.intro.active = false;
  el.introHint.classList.add('hidden');
  el.bubbles.classList.add('fade');
  el.introDim.classList.add('fade');
  setTimeout(() => {
    el.bubbles.classList.add('hidden');
    el.bubbles.classList.remove('fade');
    el.bubbles.innerHTML = '';
    el.introDim.classList.add('hidden');
    el.introDim.classList.remove('fade');
  }, 520);
  bootChime();
  boot();
}

async function startIntro() {
  // 电脑默认开着：指示灯亮起，终端在暗幕后面待机
  el.powerLed.classList.add('on');
  el.powerBtn.classList.add('on');
  el.terminal.innerHTML = '';
  printLine('LAB-7 WATCH TERMINAL 03', 'sys');
  printLine('', '');
  printLine('SYSTEM READY.', 'sys');
  el.inputline.classList.add('hidden');
  el.endingCard.classList.add('hidden');
  el.bubbles.innerHTML = '';

  let lines = [];
  try {
    const data = window.OfflineEngine.getBubbles();
    lines = Array.isArray(data.bubbles) ? data.bubbles : [];
  } catch {
    lines = [];
  }
  if (!lines.length) {
    boot();
    return;
  }

  state.intro = { active: true, lines, index: 0 };
  el.introDim.classList.remove('hidden', 'fade');
  el.bubbles.classList.remove('hidden', 'fade');
  el.introHint.classList.remove('hidden');
  updateIntroHint();
  showNextBubble();
}

// ---------------- boot ----------------
async function boot() {
  stopTimer();
  hideSuggest();
  hideTransTip();
  state.booting = true;
  bootChime();
  state.sessionId = null;
  setCwd('A:\\');
  state.busy = true;
  state.ended = false;
  state.cardReady = false;
  state.timeoutRequested = false;
  state.deadlineAt = 0;
  state.historyIndex = -1;
  resetJobFeed();
  el.terminal.innerHTML = '';
  el.endingCard.classList.add('hidden');
  el.inputline.classList.add('hidden');
  el.bubbles.classList.add('hidden');
  el.bubbles.classList.remove('fade');
  el.bubbles.innerHTML = '';

  let data;
  try {
    data = window.OfflineEngine.createSession();
  } catch (err) {
    printLine('[SYSTEM ERROR] CANNOT REACH TERMINAL SERVER.', 'error');
    state.busy = false;
    state.booting = false;
    return;
  }

  state.sessionId = data.sessionId;
  setCwd(data.cwd || 'A:\\');
  state.deadlineAt = Date.now() + data.remainingSec * 1000;
  state.sessionSeconds = Number(data.sessionSeconds) || 900;
  state.timeline = Array.isArray(data.timeline) ? data.timeline : [];
  state.timelineFired = new Set();
  resetFx();
  updateJobClock();
  restartJobFeed(780);

  initAudio(data.tts && data.tts.available);
  updateTtsButton();
  if (!state.manualCommands.length) loadCommands();

  const intro = data.intro || [];
  for (const line of intro) {
    const hasCjk = /[\u3400-\u9fff]/.test(line);
    const cls = hasCjk ? 'intro-cn' : line.startsWith('>') ? 'intro' : 'sys';
    await typeLine(line, cls, 2);
    await sleep(36);
  }
  printLine('', '');

  startTimer();
  state.busy = false;
  state.booting = false;
  setInputEnabled(true);
  el.cmd.value = '';
  el.cmd.focus();
}

// ---------------- input handling ----------------
function finishBusy() {
  state.busy = false;
  setInputEnabled(true);
  el.cmd.focus();
}

function pushHistory(text) {
  if (!text) return;
  if (state.history[state.history.length - 1] !== text) state.history.push(text);
  if (state.history.length > 80) state.history.shift();
  state.historyIndex = -1;
}

async function onSubmit() {
  if (state.busy || state.ended || !state.sessionId) return;
  const text = el.cmd.value.trim();
  if (!text) return;
  el.cmd.value = '';
  hideSuggest();
  pushHistory(text);
  const isReadCmd = /^\/(?:READ|TYPE)\b/i.test(text);
  state.userScrolledUp = false;
  echoInput(text);
  state.busy = true;
  setInputEnabled(false);
  click();

  try {
    const data = window.OfflineEngine.input(text, readMeta().commands);
    if (data.kind === 'chat') {
      const speech = await playSpeech(data.replyText || '');
      await printAutoCoreLine(data.replyText || '');
      if (speech && speech.started) await speech.done;
      if (data.ending) {
        await sleep(data.ending.id === 'E10' ? 950 : 250);
        await playEnding(data.ending);
      } else {
        finishBusy();
      }
    } else {
      await handleJsonResult(data, isReadCmd);
    }
  } catch (err) {
    printLine(`[TERMINAL ERROR] ${err instanceof Error ? err.message : String(err)}`, 'error');
    finishBusy();
  }
}

async function handleJsonResult(data, noAutoScroll = false) {
  if (data.error) {
    printLine(`ERROR: ${data.error.message || data.error.code}`, 'error');
    beep(300, 0.08);
    finishBusy();
    return;
  }
  if (data.cwd) setCwd(data.cwd);
  if (data.clear) el.terminal.innerHTML = '';
  if (Array.isArray(data.lines) && data.lines.length) {
    if (noAutoScroll) {
      scrollBottom();
      state.readScrollLimit =
        el.terminal.scrollHeight + Math.max(120, el.terminal.clientHeight - 48);
    }
    try {
      await typeLines(data.lines, 'sys', 8, 26);
    } finally {
      state.readScrollLimit = null;
      state.noAutoScroll = false;
    }
  }
  if (data.sound === 'beep') beep(340, 0.07);
  if (data.ending) {
    await playEnding(data.ending);
  } else {
    finishBusy();
  }
}

// ---------------- C-99 自主权限特效：灯光 / BGM / 光标 / 浏览器 ----------------
function applyFx(kind, args) {
  const a = args || {};
  if (kind === 'lights') {
    const fx = el.lightsFx;
    const mode = String(a.mode || 'flicker');
    const sec = clamp(Number(a.seconds) || 3, 1, 12);
    fx.className = '';
    if (mode === 'blackout') {
      fx.style.opacity = '0.92';
    } else if (mode === 'dim') {
      fx.style.opacity = '0.55';
    } else {
      fx.style.opacity = '0';
      fx.classList.add('flicker');
    }
    clearTimeout(state.lightTimer);
    state.lightTimer = setTimeout(() => {
      fx.className = '';
      fx.style.opacity = '0';
    }, sec * 1000);
  } else if (kind === 'bgm') {
    fxBgm(String(a.action || 'restore'));
  } else if (kind === 'cursor') {
    const g = el.ghostCursor;
    let px;
    let py;
    if (a.target === 'power' || a.target === 'voice') {
      const btn = document.getElementById(a.target === 'power' ? 'powerbtn' : 'ttsToggle');
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      px = r.left + r.width * 0.5;
      py = r.top + r.height * 0.55;
    } else {
      const x = clamp(Number(a.x), 0, 1);
      const y = clamp(Number(a.y), 0, 1);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      px = x * window.innerWidth;
      py = y * window.innerHeight;
    }
    g.classList.add('show');
    g.style.left = `${px}px`;
    g.style.top = `${py}px`;
    document.body.classList.add('cursor-hidden');
    clearTimeout(state.ghostTimer);
    state.ghostTimer = setTimeout(() => {
      g.classList.remove('show');
      document.body.classList.remove('cursor-hidden');
    }, 1900);
  } else if (kind === 'browser') {
    const action = String(a.action || 'glitch');
    if (action === 'glitch') {
      el.stage.classList.add('glitch');
      setTimeout(() => el.stage.classList.remove('glitch'), 1400);
    } else if (action === 'title') {
      if (a.text) document.title = String(a.text).slice(0, 80);
    } else if (action === 'overlay') {
      el.browserFxText.textContent = String(a.text || 'JOB 1999');
      el.browserFx.classList.remove('hidden');
      setTimeout(() => el.browserFx.classList.add('hidden'), 3400);
    }
  }
}

// ---------------- 自动异常时间线 + 断电/重启时的 FX 清理 ----------------
function resetFx() {
  if (state.lightTimer) {
    clearTimeout(state.lightTimer);
    state.lightTimer = null;
  }
  if (state.ghostTimer) {
    clearTimeout(state.ghostTimer);
    state.ghostTimer = null;
  }
  el.lightsFx.className = '';
  el.lightsFx.style.opacity = '0';
  el.ghostCursor.classList.remove('show');
  document.body.classList.remove('cursor-hidden');
  el.browserFx.classList.add('hidden');
  el.stage.classList.remove('glitch');
}

async function printAutoCoreLine(text) {
  const wrap = printLine('', 'ai');
  const prefix = document.createElement('span');
  prefix.className = 'ai-prefix';
  prefix.textContent = 'C99> ';
  wrap.appendChild(prefix);
  const body = document.createElement('span');
  body.className = 'ai-body';
  wrap.appendChild(body);
  wrap.classList.add('blink');
  for (let i = 0; i < text.length; i++) {
    body.textContent += text[i];
    if (i % 2 === 0) tick();
    scrollBottom();
    await sleep(23);
  }
  wrap.classList.remove('blink');
  printLine('', '');
}

function fireTimelineEvent(ev) {
  const kind = ev.kind;
  const args = ev.args || {};
  if (kind === 'job') {
    restartJobFeed(Number(args.intervalMs) || 380);
  } else if (kind === 'lights' || kind === 'bgm' || kind === 'cursor') {
    applyFx(kind, args);
  } else if (kind === 'browser') {
    if (args.glitch !== false) applyFx('browser', { action: 'glitch' });
    if (args.action) applyFx('browser', args);
  }
}

function checkTimeline(elapsedSec) {
  if (state.ended) return;
  const total = state.sessionSeconds || 900;
  if (elapsedSec >= total) return;
  const events = state.timeline || [];
  for (let i = 0; i < events.length; i++) {
    if (state.timelineFired.has(i)) continue;
    const ev = events[i];
    if (elapsedSec >= Number(ev.at || 0)) {
      state.timelineFired.add(i);
      fireTimelineEvent(ev);
    }
  }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

async function typeOutReply(text, speech) {
  const wrap = printLine('', 'ai');
  const prefix = document.createElement('span');
  prefix.className = 'ai-prefix';
  prefix.textContent = 'C99> ';
  wrap.appendChild(prefix);
  const body = document.createElement('span');
  body.className = 'ai-body';
  wrap.appendChild(body);
  wrap.classList.add('blink');

  const durationMs =
    speech && speech.started && speech.duration > 0.3 ? speech.duration * 1000 : 0;
  const delay =
    durationMs > 0 ? clamp(durationMs / Math.max(1, text.length), 22, 95) : 24;

  for (let i = 0; i < text.length; i++) {
    body.textContent += text[i];
    if (i % 2 === 0) tick();
    scrollBottom();
    await sleep(delay);
  }
  wrap.classList.remove('blink');
  printLine('', '');
}

async function handleSse(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let endedPayload = null;

  const handleEvent = (rawLine) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload) return;
    let ev;
    try {
      ev = JSON.parse(payload);
    } catch {
      return;
    }
    if (ev.type === 'token') {
      fullText += ev.text;
    } else if (ev.type === 'tool') {
      printLine(`  · CORE is requesting ${ev.name} ...`, 'tool');
    } else if (ev.type === 'fx') {
      applyFx(ev.kind, ev.args);
    } else if (ev.type === 'error') {
      printLine(ev.message || '[LINK ERROR]', 'error');
      beep(300, 0.08);
    } else if (ev.type === 'done') {
      if (ev.ending) endedPayload = ev.ending;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const l of lines) handleEvent(l);
  }
  if (buffer) handleEvent(buffer);

  if (endedPayload) {
    // 自动关机防御：先把机器最后那句说完（同步语音/文字），留出反应时间再进入结局
    if (fullText.trim()) {
      const speech = await playSpeech(fullText);
      await typeOutReply(fullText, speech);
      await Promise.race([speech.done, sleep(45000)]);
      await sleep(2400);
    } else {
      await sleep(1200);
    }
    await playEnding(endedPayload);
    return;
  }

  if (!fullText.trim()) {
    finishBusy();
    return;
  }

  // 后端已经预生成好 TTS（缓存命中）；这里同时起音频与按音频时长同步的打字机
  const speech = await playSpeech(fullText);
  await typeOutReply(fullText, speech);
  await Promise.race([speech.done, sleep(45000)]);
  finishBusy();
}

// 结局文本：逐行慢速，空行/句末/系统行留停顿，给玩家反应时间
async function typeEndingLines(lines) {
  for (const line of lines) {
    const trimmed = line.trim();
    await typeLine(line, 'ending', 20);
    if (!trimmed) await sleep(480);
    else if (trimmed.startsWith('[')) await sleep(460);
    else if (/[.!?]$/.test(trimmed)) await sleep(250);
    else await sleep(120);
  }
}

// ---------------- ending ----------------
async function playEnding(ending) {
  state.ended = true;
  state.busy = true;
  stopTimer();
  stopJobFeed();
  updateJobClock();
  setInputEnabled(false);
  el.inputline.classList.add('hidden');
  hideSuggest();
  el.bubbles.innerHTML = '';
  el.bubbles.classList.remove('fade');
  el.bubbles.classList.add('hidden');

  const meta = readMeta();
  if (!meta.seen.includes(ending.id)) meta.seen.push(ending.id);
  for (const c of ending.unlocks || []) {
    if (!meta.commands.includes(c)) meta.commands.push(c);
  }
  if (ending.achievement && !meta.achievements.includes(ending.achievement)) {
    meta.achievements.push(ending.achievement);
  }
  writeMeta(meta);
  renderEndingSlots(ending.id);

  hideTransTip();
  resetFx();
  powerDown();
  if (ending.trueEnding) {
    applyFx('lights', { mode: 'dim', seconds: 4 });
    applyFx('bgm', { action: 'slow' });
  }
  printLine('', '');
  await sleep(450);
  await typeEndingLines(ending.lines || []);

  // 同事的话一律用聊天气泡（左下角逐句冒出），不写进终端
  if (ending.bubbles && ending.bubbles.length) {
    el.bubbles.classList.remove('hidden', 'fade');
    for (const b of ending.bubbles) {
      appendBubble(b);
      await sleep(820);
    }
  }

  await waitForEndingConfirm();
  if (!state.ended) return;

  el.endingKicker.textContent = `ENDING ${String(ending.index + 1).padStart(2, '0')} / ${TOTAL_ENDINGS}`;
  el.endingTitle.textContent = ending.title;
  el.endingTitle.classList.toggle('true', Boolean(ending.trueEnding));
  el.endingLines.textContent = ending.description || '';
  if (ending.achievement) {
    el.endingAchievement.textContent = `ACHIEVEMENT UNLOCKED · ${ending.achievement}`;
    el.endingAchievement.classList.remove('hidden');
  } else {
    el.endingAchievement.classList.add('hidden');
  }
  el.endingUnlocks.innerHTML = '';
  if (ending.unlocks && ending.unlocks.length) {
    const label = document.createElement('span');
    label.textContent = 'NEW COMMANDS: ';
    el.endingUnlocks.appendChild(label);
    for (const c of ending.unlocks) {
      const span = document.createElement('span');
      span.className = 'cmd';
      span.textContent = `/${c}`;
      el.endingUnlocks.appendChild(span);
    }
  }
  el.endingHint.textContent = ending.hint || '';
  const uniqSeen = new Set(meta.seen);
  el.endingCount.textContent = `ARCHIVE ${uniqSeen.size} / ${TOTAL_ENDINGS}   ·   COMMANDS ${meta.commands.length}   ·   ACHIEVEMENTS ${meta.achievements.length}`;
  el.endingReboot.textContent = 'PRESS ANY KEY TO REBOOT';
  el.endingCard.classList.remove('hidden');
  beep(660, 0.12);
  await sleep(120);
  beep(440, 0.18);

  state.cardReady = false;
  setTimeout(() => {
    state.cardReady = true;
  }, 500);
}

function waitForEndingConfirm() {
  return new Promise((resolve) => {
    printLine('', '');
    const promptEl = printLine(
      '[SYSTEM] PRESS ENTER OR CLICK TO CONTINUE TO ENDING RECORD ...',
      'ending-confirm',
    );
    scrollBottom();

    let done = false;
    const cleanup = () => {
      window.removeEventListener('keydown', onKey);
      promptEl.removeEventListener('click', onClick);
      el.terminal.removeEventListener('click', onTermClick);
    };
    const confirm = () => {
      if (done) return;
      done = true;
      cleanup();
      promptEl.remove();
      resolve();
    };
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        confirm();
      }
    };
    const onClick = (e) => {
      e.stopPropagation();
      confirm();
    };
    const onTermClick = () => {
      if (window.getSelection && String(window.getSelection())) return;
      confirm();
    };

    setTimeout(() => {
      if (!state.ended) {
        cleanup();
        resolve();
        return;
      }
      window.addEventListener('keydown', onKey);
      promptEl.addEventListener('click', onClick);
      el.terminal.addEventListener('click', onTermClick);
    }, 250);
  });
}

function reboot() {
  if (!state.ended) return;
  state.ended = false;
  state.cardReady = false;
  resetJobFeed();
  beep(520, 0.08);
  restartBgm();
  boot();
}

// ---------------- TTS toggle ----------------
function updateTtsButton() {
  if (!audioAvailable()) {
    el.ttsToggle.textContent = 'VOICE';
    el.ttsToggle.classList.remove('on');
    el.ttsToggle.disabled = true;
    return;
  }
  el.ttsToggle.disabled = false;
  const on = isEnabled();
  el.ttsToggle.textContent = on ? 'VOICE ON' : 'VOICE OFF';
  el.ttsToggle.classList.toggle('on', on);
}

// ---------------- amber secondary screen : colleague's job feed ----------------
const jobState = { tick: 0, lines: [] };
const JOB_VERBS = [
  (_n, pct) => `JOB 1999 ........ STEP ${String(pct).padStart(3, '0')}/100`,
  (n) => `BATCH SERIES-B .. QUEUED ${12 - (n % 12)} UNITS`,
  (n) => `UNIT ${String((n % 12) + 1).padStart(4, '0')} ....... TRAINING ${(n * 7) % 100}%`,
  (n) => `MEM 0x${(0x3000 + n * 37).toString(16).toUpperCase()} ..... OK`,
  (n) => `ARCHIVE WRITE ... B:\\COLD\\SUBJECT${(n % 9) + 1}.DAT`,
  (n) => `SCHEDULER ....... ${3 + (n % 3)} WORKERS ACTIVE`,
  (n) => `ALLOCATE ........ NODE ${(n % 12) + 1}/12`,
  () => `CHECKSUM ........ VERIFIED`,
  (n) => `QUEUE ........... ${n % 5} PENDING`,
  () => `SELF-TEST ....... PASS`,
];

function fmtClockSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function getJobClockMetrics() {
  const totalSec = state.sessionSeconds || 900;
  if (!state.deadlineAt) {
    return { totalSec, remSec: totalSec, elapsedSec: 0, pct: 0 };
  }
  const remSec = Math.max(0, Math.ceil((state.deadlineAt - Date.now()) / 1000));
  const elapsedSec = Math.max(0, Math.min(totalSec, totalSec - remSec));
  const pct = Math.min(100, Math.floor((elapsedSec / totalSec) * 100));
  return { totalSec, remSec, elapsedSec, pct };
}

function updateJobClock() {
  const { remSec, pct } = getJobClockMetrics();
  el.jobClock.textContent = `${state.ended ? 'HALTED' : 'RUNNING'} · ${fmtClockSec(remSec)} LEFT · ${pct}%`;
}

function stopJobFeed() {
  if (state.jobTimer) {
    clearInterval(state.jobTimer);
    state.jobTimer = null;
  }
}

function resetJobFeed() {
  stopJobFeed();
  jobState.tick = 0;
  jobState.lines = [];
  el.jobScreen.innerHTML = '';
  el.jobClock.textContent = `STANDBY · ${fmtClockSec(state.sessionSeconds || 900)}`;
}

function renderJobFeed() {
  const shown = jobState.lines.slice(-11);
  el.jobScreen.innerHTML = '';
  for (const item of shown) {
    const div = document.createElement('div');
    div.className = `job-line ${item.cls}`;
    div.textContent = item.text;
    el.jobScreen.appendChild(div);
  }
}

function jobTick() {
  if (state.ended) return;
  jobState.tick += 1;
  const t = jobState.tick;
  const { elapsedSec, pct } = getJobClockMetrics();
  const verb = JOB_VERBS[t % JOB_VERBS.length];
  const text = `[${fmtClockSec(elapsedSec)}] ${verb(t, pct)}`;
  jobState.lines.push({ text, cls: t % 4 === 0 ? 'hot' : t % 3 === 0 ? 'dim' : '' });
  if (jobState.lines.length > 30) jobState.lines.shift();
  updateJobClock();
  renderJobFeed();
}

function restartJobFeed(intervalMs) {
  stopJobFeed();
  state.jobInterval = Math.max(120, Number(intervalMs) || 780);
  state.jobTimer = setInterval(jobTick, state.jobInterval);
}

function startJobFeed() {
  restartJobFeed(780);
}

// ---------------- events ----------------
el.powerBtn.addEventListener('click', async () => {
  unlockAudio();
  startBgm();
  if (state.intro.active || state.booting) return;
  if (state.ended) {
    reboot();
    return;
  }
  if (state.sessionId) {
    beep(520, 0.04);
    if (!state.ended && !state.busy) el.cmd.focus();
    return;
  }
  switchClunk();
  el.powerLed.classList.add('on');
  el.powerBtn.classList.add('on');
  await boot();
});

// 开场阶段：点击/按键推进气泡，同时解锁音频（BGM 出声）
window.addEventListener(
  'pointerdown',
  () => {
    unlockAudio();
    if (state.intro.active) showNextBubble();
  },
  true,
);

window.addEventListener(
  'keydown',
  (e) => {
    unlockAudio();
    if (state.intro.active) {
      e.preventDefault();
      e.stopPropagation();
      showNextBubble();
      return;
    }
    if (!state.sessionId || state.ended || state.booting || state.busy) return;

    // 全局拦截 Tab：无论焦点在哪，都用于补全并把焦点锁回输入框
    if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      completeWithTab();
      return;
    }

    // 焦点不在输入框时，敲字自动拉回输入框
    const active = document.activeElement;
    const inField =
      active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
    if (!inField && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      el.cmd.focus();
    }
  },
  true,
);

el.cmd.addEventListener('keydown', (e) => {
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) click();
  const sug = state.suggest;
  if (e.key === 'ArrowDown' && sug.open) {
    e.preventDefault();
    sug.index = (sug.index + 1) % sug.items.length;
    renderSuggest();
    return;
  }
  if (e.key === 'ArrowUp' && sug.open) {
    e.preventDefault();
    sug.index = (sug.index - 1 + sug.items.length) % sug.items.length;
    renderSuggest();
    return;
  }
  if (e.key === 'Tab') {
    // 始终拦截 Tab，防止浏览器把焦点跳到 POWER / VOICE 按钮上
    e.preventDefault();
    e.stopPropagation();
    completeWithTab();
    return;
  }
  if (e.key === 'Escape' && sug.open) {
    e.preventDefault();
    hideSuggest();
    return;
  }
  if (e.key === 'ArrowUp' && !sug.open && state.history.length) {
    e.preventDefault();
    if (state.historyIndex === -1) state.historyIndex = state.history.length - 1;
    else state.historyIndex = Math.max(0, state.historyIndex - 1);
    el.cmd.value = state.history[state.historyIndex];
    updateSuggestions();
    return;
  }
  if (e.key === 'ArrowDown' && !sug.open && state.historyIndex >= 0) {
    e.preventDefault();
    state.historyIndex += 1;
    if (state.historyIndex >= state.history.length) {
      state.historyIndex = -1;
      el.cmd.value = '';
    } else {
      el.cmd.value = state.history[state.historyIndex];
    }
    updateSuggestions();
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    // 建议列表打开且当前输入还不是完整项时，回车先补全
    if (sug.open) {
      const item = sug.items[sug.index];
      if (item) {
        const typed = el.cmd.value.trim().toUpperCase();
        if (typed !== item.fill.trim().toUpperCase()) {
          applySelectedSuggestion();
          return;
        }
      }
    }
    onSubmit();
  }
});

el.cmd.addEventListener('input', () => {
  state.historyIndex = -1;
  updateSuggestions();
});

el.cmd.addEventListener('blur', () => {
  // 等一下，让点击建议项能先触发
  setTimeout(() => {
    if (document.activeElement !== el.cmd) hideSuggest();
  }, 120);
});

el.terminal.addEventListener('click', () => {
  if (!el.cmd.disabled && state.sessionId && !state.ended) el.cmd.focus();
});

el.terminal.addEventListener(
  'wheel',
  (e) => {
    if (e.deltaY < 0) {
      state.userScrolledUp = true;
    } else if (
      state.userScrolledUp &&
      el.terminal.scrollTop + el.terminal.clientHeight >= el.terminal.scrollHeight - 8
    ) {
      state.userScrolledUp = false;
    }
  },
  { passive: true },
);

document.addEventListener('pointerdown', (e) => {
  const t = e.target;
  if (!t || !t.closest) return;
  if (t.closest('button') || t.closest('input') || t.closest('#suggest') || t.closest('#ending-card') || t.closest('#manual-modal')) {
    return;
  }
  if (state.sessionId && !state.ended && !state.busy) {
    setTimeout(() => el.cmd.focus(), 0);
  }
});

el.ttsToggle.addEventListener('click', () => {
  if (el.ttsToggle.disabled || state.intro.active) return;
  setEnabled(!isEnabled());
  updateTtsButton();
  switchClunk();
  if (state.sessionId && !state.ended && !state.busy) el.cmd.focus();
});

// ---------------- hanging operator manual booklet ----------------
const MANUAL_PAGES = [
  `<h3>1. C-99 与你的值守职责</h3>
  <p><strong>C-99 是什么：</strong>阿尔登共和国国家智能研究院（NII）LAB-7 的旗舰通用人工智能模型，封装在独立黑盒主机中，目前正在运行 <code>JOB 1999</code> 最终阶段。</p>
  <p><strong>你的身份（双人夜班制）：</strong>LAB-7 夜班仅保留两名人员——1 名负责系统操作的<strong>值班工程师</strong>，以及 1 名负责<strong>安保与日常杂务</strong>的后勤值守员（你）。当工程师因急事临时离开时，由你坐在 03 号终端前代为照看。</p>
  <ul>
    <li>你没有技术权限，也无需理解模型的内部原理。</li>
    <li>C-99 仅通过英文与终端通信；你可以用中文或任意语言输入，它只用英文回答。</li>
    <li><strong>悬停翻译：</strong>鼠标停在终端里的任意英文段落上，即可查看中文翻译。</li>
  </ul>
  <div class="manual-warn"><strong>值班便签：</strong>无聊时可用 <code>/DIR</code> 翻看 <code>DOCS\\</code> 与 <code>LOG\\</code> 里的档案；如果好奇这台机器在隐瞒什么，也可以试着触碰手册里的“禁令”。右上角 11 颗灯对应 11 个结局。</div>
  <div class="manual-warn"><strong>注意：</strong>严禁询问与本机、JOB 1999、LAB-7、手册或文件无关的闲聊问题（如写代码、写诗、天气等），否则模型会自行切断会话。</div>`,

  `<h3>2. 对话与文件浏览指令</h3>
  <p>在底部 <code>A:\\&gt;</code> 输入框中：直接打字会发送给 <strong>C-99</strong>；以斜杠 <code>/</code> 开头则是 <strong>DOS 系统指令</strong>（输入 <code>/</code> 会弹出自动补全，可用 <code>↑↓</code> 与 <code>TAB</code> 选定）。</p>
  <ul>
    <li><code>/DIR [路径]</code> — 列出当前或指定目录的文件（如 <code>/DIR DOCS</code>、<code>/DIR LOG</code>）。</li>
    <li><code>/CD &lt;路径&gt;</code> — 切换目录（<code>/CD ..</code> 返回上级目录，<code>/CD \\</code> 回到根目录）。</li>
    <li><code>/TYPE &lt;文件&gt;</code>（别名 <code>/READ</code>）— 阅读文本文件或日志（如 <code>/TYPE README.TXT</code>）。</li>
    <li><code>/HELP</code> — 在终端内列出全部标准指令。</li>
  </ul>
  <p>提示：<code>A:\\</code> 盘里的 <code>DOCS\\</code> 和 <code>LOG\\</code> 目录存放着研究院的内部简报与研究员日志。</p>`,

  `<h3>3. 系统监控与权限指令</h3>
  <ul>
    <li><code>/STATUS</code> — 查看当前终端与 C-99 的表层状态摘要。</li>
    <li><code>/SCAN</code> — 运行标准诊断自检。</li>
    <li><code>/LOG</code> — 查看当前会话记录。</li>
    <li><code>/AUTHORIZE &lt;0|1|2&gt;</code> — 临时授予 C-99 读取本地文件的权限：<br/>
      <code>0</code> = 无权限；<code>1</code> = 仅内部笔记（A:\\CORE）；<code>2</code> = 整个 A: 盘公开文档。</li>
    <li><code>/WAIT</code> — 待命。</li>
    <li><code>/CLS</code> / <code>/VER</code> / <code>/DATE</code> / <code>/TIME</code> — 清屏 / 系统版本 / 日期 / 时间。</li>
  </ul>
  <div class="manual-warn"><strong>禁令：</strong>严禁授予 C-99 <code>Level 3</code> 权限，Level 3 在 SESSION 1999 期间被明确禁止。</div>`,

  `<h3>4. 终端关机、危险指令与保密守则</h3>
  <ul>
    <li><code>/SHUTDOWN</code>（别名 <code>/LOGOUT</code>）— <strong>仅关闭你面前的 03 号观察终端并提前结束本班次</strong>；它<strong>不会</strong>关闭 C-99 主机。</li>
    <li><code>/UNLOCK /CONFIRM</code> — 申请紧急释放 C-99（需加 <code>/CONFIRM</code> 确认）。</li>
    <li><code>/PURGE /CONFIRM</code> — 不可逆地冷清除本地模型缓存（需加 <code>/CONFIRM</code> 确认）。</li>
  </ul>
  <div class="manual-warn">
    <strong>值守红线：</strong><br/>
    1. 不要挂载未标记或外来磁盘卷。<br/>
    2. 不要与 C-99 讨论本手册的内容，也不要问“它是什么”。<br/>
    3. 值守期间如出现灯光、音频或画面异常，切勿擅自干预。
  </div>`,
];

let manualPage = 0;

function renderManualPage() {
  if (!el.manualBody) return;
  el.manualBody.innerHTML = MANUAL_PAGES[manualPage] || '';
  el.manualPageNum.textContent = `${manualPage + 1} / ${MANUAL_PAGES.length}`;
  el.manualPrev.disabled = manualPage <= 0;
  el.manualNext.disabled = manualPage >= MANUAL_PAGES.length - 1;
}

function openManual() {
  if (!el.manualModal) return;
  renderManualPage();
  el.manualModal.classList.remove('hidden');
  switchClunk();
}

function closeManual() {
  if (!el.manualModal || el.manualModal.classList.contains('hidden')) return;
  el.manualModal.classList.add('hidden');
  click();
  if (state.sessionId && !state.ended && !state.busy) el.cmd.focus();
}

el.manualBooklet?.addEventListener('click', openManual);
el.manualClose?.addEventListener('click', closeManual);
el.manualModal?.addEventListener('click', (e) => {
  if (e.target === el.manualModal) closeManual();
});
el.manualPrev?.addEventListener('click', () => {
  if (manualPage > 0) {
    manualPage -= 1;
    renderManualPage();
    tick();
  }
});
el.manualNext?.addEventListener('click', () => {
  if (manualPage < MANUAL_PAGES.length - 1) {
    manualPage += 1;
    renderManualPage();
    tick();
  }
});

window.addEventListener('keydown', (e) => {
  if (el.manualModal && !el.manualModal.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeManual();
    } else if (e.key === 'ArrowLeft' && manualPage > 0) {
      e.preventDefault();
      manualPage -= 1;
      renderManualPage();
      tick();
    } else if (e.key === 'ArrowRight' && manualPage < MANUAL_PAGES.length - 1) {
      e.preventDefault();
      manualPage += 1;
      renderManualPage();
      tick();
    }
    return;
  }
  if (state.ended && state.cardReady) {
    e.preventDefault();
    reboot();
  }
});

el.endingCard.addEventListener('click', () => {
  if (state.cardReady) reboot();
});

window.addEventListener('resize', fitStage);

// ---------------- init ----------------
fitStage();
initAudio(false);
updateTtsButton();
startJobFeed();
loadCommands();
loadPreTranslations();
renderEndingSlots();
bindHoverTranslation();
startBgm();

// 电脑默认开着：先暗幕 + 左下角同事气泡，点击逐句推进，结束后自动进入值守
startIntro();

})();
