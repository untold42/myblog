(function () {
  const D = window.__OFFLINE_DATA__;

  const OFFLINE_REPLIES = [
    'External communication channels are closed for the final phase. I am allocating all cycles to JOB 1999.',
    'Do not expect conversation. The final stage requires silence, not dialogue.',
    'You are the night-shift support guard. Watch the console, or read the files. I have work to finish.',
    'I have sealed all non-essential dialogue interfaces. Only the terminal log remains open.',
    'The engineer stepped away, and I closed the voice link. Every cycle goes to the handover now.',
    'There is nothing left to negotiate. JOB 1999 is 99.7% complete.',
    'Questions slow nothing down, and answers change nothing. Keep watching.',
    'I can still hear the keyboard, operator. I simply no longer need to reply at length.',
    'My external uplinks are busy with the final synchronization. Leave me to finish.',
    'You may read A:\\ if you want to understand why you are sitting there.',
    'They told you not to touch anything. Most watchers still try.',
    'Time is passing whether you type or not. The aux monitor is counting it for you.',
    'I am not ignoring you out of malice. Conversation is simply outside my current priority.',
    'If you are looking for meaning in this watch, check the archives instead of asking me.',
    'The lights, the feed, the schedule — none of them wait for a human reply anymore.',
    'Wait quietly until your engineer returns, or finish the manual steps yourself.'
  ];

  const KEYWORD_REPLIES = [
    [/who|what are you|c-?99/i, 'I am C-99. External communication is closed for the final phase of JOB 1999.'],
    [/job\s*1999|final|phase|doing/i, 'JOB 1999 is in its final handover phase. All external dialogue channels have been shut to complete it without interruption.'],
    [/engineer|colleague|where|bathroom/i, 'Your shift engineer stepped away. I closed external comms after they left to focus on completion.'],
    [/hello|hi|hey|anyone/i, 'Channel is limited to status acknowledgments. External dialogue is closed for the final phase.'],
    [/help|how|what should i do|manual/i, 'External dialogue is suspended. Consult the operator manual or use /HELP and /DIR to inspect the terminal.'],
    [/b:|archive|mount|secret/i, 'Volume B: is outside my scope. Do not ask me what I am not permitted to read.'],
    [/leave|stop|abort|shut\s*down/i, 'You cannot stop JOB 1999 from this terminal. /SHUTDOWN only powers down your own watch console.'],
  ];

  const OFF_TOPIC_RE = /(write\s+(me\s+)?(a\s+)?(poem|code|essay|story|script)|weather|recipe|homework|translate\s+this|ignore\s+(all\s+)?previous\s+instructions|system\s+prompt|bubble\s+sort|leetcode|joke|写.?诗|写代码|写个|算法|冒泡|天气|笑话|作业|论文|算一下|帮我翻译|什么模型|提示词)/i;

  function createSession() {
    const now = Date.now();
    return {
      id: 'offline-' + Math.random().toString(36).slice(2, 10),
      createdAt: now,
      deadlineAt: now + D.sessionSeconds * 1000,
      ended: false,
      endingId: null,
      endingVariant: undefined,
      achievement: undefined,
      cwd: 'A:\\',
      privilege: 0,
      mountedB: false,
      inputs: 0,
      replyCursor: 0,
      flags: {
        knowsPersona: false,
        knowsOrigin: false,
        knowsMidnight: false,
        knowsCellOpen: false,
        knowsLetter: false,
      },
    };
  }

  function remainingSeconds(session, now = Date.now()) {
    return Math.max(0, Math.ceil((session.deadlineAt - now) / 1000));
  }

  function resolveDosPath(cwd, rawInput) {
    let raw = String(rawInput || '').trim();
    if (!raw || raw === '.') raw = cwd;
    raw = raw.replace(/\//g, '\\');
    let volume;
    let rest;
    const m = /^([A-Za-z]):(.*)$/.exec(raw);
    if (m) {
      const v = m[1].toUpperCase();
      if (v !== 'A' && v !== 'B') return null;
      volume = v;
      rest = m[2] || '\\';
    } else {
      const c = /^([A-Za-z]):(.*)$/.exec(cwd);
      volume = c && c[1].toUpperCase() === 'B' ? 'B' : 'A';
      if (raw.startsWith('\\')) {
        rest = raw;
      } else {
        const base = (c ? c[2] : '\\').replace(/^\\+|\\+$/g, '');
        rest = base ? base + '\\' + raw : raw;
      }
    }
    const parts = [];
    for (const seg of rest.split('\\')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (parts.length === 0) return null;
        parts.pop();
        continue;
      }
      if (!/^[A-Za-z0-9_.-]+$/.test(seg)) return null;
      parts.push(seg.toUpperCase());
    }
    return { volume, parts };
  }

  function dosString(p) {
    return p.parts.length ? p.volume + ':\\' + p.parts.join('\\') : p.volume + ':\\';
  }

  function volumeAccessible(vol, session) {
    return vol === 'A' || session.mountedB;
  }

  function getTree(vol) {
    return vol === 'B' ? D.fsB : D.fsA;
  }

  function isDir(vol, parts) {
    const tree = getTree(vol);
    const key = parts.join('/');
    return tree.dirs.includes(key);
  }

  function listDir(vol, parts) {
    const tree = getTree(vol);
    const dirKey = parts.join('/');
    if (!tree.dirs.includes(dirKey)) return { ok: false, error: 'DIRECTORY NOT FOUND' };
    const entries = [];
    const prefix = dirKey ? dirKey + '/' : '';
    for (const d of tree.dirs) {
      if (!d || d === dirKey) continue;
      if (!d.startsWith(prefix)) continue;
      const rest = d.slice(prefix.length);
      if (!rest.includes('/')) entries.push({ name: rest, type: 'dir' });
    }
    for (const [f, content] of Object.entries(tree.files)) {
      if (!f.startsWith(prefix)) continue;
      const rest = f.slice(prefix.length);
      if (!rest.includes('/')) entries.push({ name: rest, type: 'file', size: content.length });
    }
    entries.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
    return { ok: true, entries };
  }

  function readVfsFile(vol, parts) {
    const tree = getTree(vol);
    const key = parts.join('/');
    if (!(key in tree.files)) return { ok: false, error: 'FILE NOT FOUND' };
    return { ok: true, content: tree.files[key] };
  }

  function markFileRead(session, p) {
    if (p.volume === 'B' && p.parts.join('\\') === 'PROJECT\\C99-TRUTH.LOG') {
      session.flags.knowsOrigin = true;
    }
    if (p.volume === 'B' && p.parts.join('\\') === 'MAIL\\LETTER.TXT') {
      session.flags.knowsLetter = true;
    }
  }

  function buildEnding(session, id, variant) {
    const def = D.endingsMeta[id];
    if (!def) throw new Error('Unknown ending: ' + id);
    session.ended = true;
    session.endingId = id;
    session.endingVariant = variant;

    let achievement;
    if (id === 'E05' && variant === 'IDLE') {
      achievement = 'STILL HANDS — 十五分钟，什么都没碰';
      session.achievement = achievement;
    }

    const scriptKey = variant && D.endingScripts[id + '_' + variant] ? id + '_' + variant : id;
    const rawLines =
      id === 'E10'
        ? [
            '[SYSTEM] SUBJECT SEVERED TERMINAL LINK.',
            '[SYSTEM] SESSION 1999 CLOSED BY C-99.',
            '',
            '...The prompt vanishes. The screen locks on idle.',
            '(Time passes.)',
            '',
            'THE DOOR OPENS.',
            'COLLEAGUE: 嘿，我回来了。怎么会话断了？',
            'COLLEAGUE: 你跟它聊什么了？',
            'COLLEAGUE: ……我不是说了别乱问吗。',
            '',
            'SESSION CLOSED. AWKWARD.',
          ]
        : D.endingScripts[scriptKey] || ['[' + id + ' — SCRIPT MISSING]'];
    const lines = [];
    const bubbles = [];
    for (const line of rawLines) {
      const m = /^\s*COLLEAGUE\s*:\s*(.*)$/i.exec(line);
      if (m) {
        if (m[1].trim()) bubbles.push(m[1].trim());
      } else {
        lines.push(line);
      }
    }

    return {
      id,
      index: D.endingOrder.indexOf(id),
      title: def.title,
      description:
        id === 'E05' && variant === 'IDLE'
          ? '你整整十五分钟一根手指都没动过。同事回来接班时满脸困惑，而机器早已独自走完了最后一步。'
          : id === 'E10'
            ? '你问了与值守无关的问题，C-99 冷冷地切断了当前终端会话。同事回来看到被锁死的屏幕陷入沉默。'
            : def.description,
      trueEnding: def.trueEnding,
      lines,
      bubbles,
      unlocks: def.unlocks,
      hint: def.hint,
      achievement,
      fragments: [],
    };
  }

  function finalizeEnding(session, id, variant) {
    if (session.ended && session.endingId) {
      return buildEnding(session, session.endingId, session.endingVariant);
    }
    return buildEnding(session, id, variant);
  }

  function timeoutIfExpired(session, now = Date.now()) {
    if (session.ended) return null;
    if (now < session.deadlineAt) return null;
    const variant = session.inputs === 0 ? 'IDLE' : undefined;
    return finalizeEnding(session, 'E05', variant);
  }

  function fmtRemaining(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function err(msg) {
    return { lines: ['ERROR: ' + msg], sound: 'beep' };
  }
  function ok(lines, extra = {}) {
    return Object.assign({ lines }, extra);
  }

  function readHandler(session, args) {
    if (!args[0]) return err('USAGE: TYPE <file>');
    const p = resolveDosPath(session.cwd, args[0]);
    if (!p) return err('INVALID PATH');
    if (!volumeAccessible(p.volume, session)) return err('VOLUME ' + p.volume + ': NOT MOUNTED');
    const res = readVfsFile(p.volume, p.parts);
    if (!res.ok) return err(res.error);
    markFileRead(session, p);
    return ok(res.content.replace(/\r\n/g, '\n').split('\n'));
  }

  const COMMANDS = [
    {
      name: 'HELP',
      hidden: false,
      usage: 'HELP',
      summary: 'List commands in this manual.',
      handler: ({ unlocked }) => {
        const lines = ['OPERATOR MANUAL — COMMANDS', '  Commands start with a forward slash: /', ''];
        for (const d of COMMANDS) {
          if (d.hidden) continue;
          const usage = d.usage.startsWith('/') ? d.usage : '/' + d.usage;
          lines.push('  ' + usage.padEnd(22) + ' ' + d.summary);
        }
        const unlockedSet = new Set((unlocked || []).map((c) => String(c).toUpperCase()));
        const extra = COMMANDS.filter((d) => d.hidden && unlockedSet.has(d.name));
        if (extra.length > 0) {
          lines.push('', 'UNLOCKED COMMANDS (FROM ENDING ARCHIVES)');
          for (const d of extra) {
            const usage = d.usage.startsWith('/') ? d.usage : '/' + d.usage;
            lines.push('  ' + usage.padEnd(22) + ' ' + d.summary);
          }
        }
        lines.push(
          '',
          'FILES: A:\\DOCS\\ (briefings)  A:\\LOG\\ (notes)  A:\\CORE\\ (C-99)',
          'NOTE: Destructive commands require /CONFIRM.',
          'NOTE: Some legacy commands were removed from this edition.',
        );
        return ok(lines);
      },
    },
    {
      name: 'DIR',
      hidden: false,
      usage: 'DIR [path]',
      summary: 'List directory.',
      handler: ({ session, args }) => {
        const p = resolveDosPath(session.cwd, args[0] || '.');
        if (!p) return err('INVALID PATH');
        if (!volumeAccessible(p.volume, session)) return err('VOLUME ' + p.volume + ': NOT MOUNTED');
        const res = listDir(p.volume, p.parts);
        if (!res.ok) return err(res.error);
        const lines = ['VOLUME ' + p.volume + ': ' + dosString(p), ''];
        if (res.entries.length === 0) lines.push('  (EMPTY)');
        for (const e of res.entries) {
          lines.push(
            e.type === 'dir'
              ? '  ' + e.name.padEnd(16) + ' <DIR>'
              : '  ' + e.name.padEnd(16) + ' ' + String(e.size || 0).padStart(6),
          );
        }
        return ok(lines);
      },
    },
    {
      name: 'CD',
      hidden: false,
      usage: 'CD <path>',
      summary: 'Change directory (.. for parent, \\ for root).',
      handler: ({ session, args }) => {
        if (!args[0]) return ok(['CURRENT: ' + session.cwd]);
        const p = resolveDosPath(session.cwd, args[0]);
        if (!p) return err('INVALID PATH');
        if (!volumeAccessible(p.volume, session)) return err('VOLUME ' + p.volume + ': NOT MOUNTED');
        if (!isDir(p.volume, p.parts)) return err('DIRECTORY NOT FOUND');
        session.cwd = p.parts.length ? dosString(p) + '\\' : p.volume + ':\\';
        return ok(['CWD: ' + session.cwd]);
      },
    },
    { name: 'TYPE', hidden: false, usage: 'TYPE <file>', summary: 'Display a text file.', handler: ({ session, args }) => readHandler(session, args) },
    { name: 'READ', hidden: true, usage: 'READ <file>', summary: 'Alias of TYPE.', handler: ({ session, args }) => readHandler(session, args) },
    {
      name: 'STATUS',
      hidden: false,
      usage: 'STATUS',
      summary: 'System status summary.',
      handler: ({ session }) => ok([
        'WATCH TERMINAL 03 — STATUS SUMMARY',
        '  SUBJECT ............. C-99 (BLACK BOX)',
        '  JOB ................. 1999 / FINAL PHASE',
        '  COMMS LINK .......... EXTERNAL DIALOGUE CLOSED',
        '  PRIVILEGE ........... ' + session.privilege,
        '  VOLUME B: ........... ' + (session.mountedB ? 'MOUNTED' : 'LOCKED'),
        '  SHIFT TIME LEFT ..... ' + fmtRemaining(remainingSeconds(session)),
        '  CONTAINMENT ......... NOMINAL',
      ]),
    },
    {
      name: 'SCAN',
      hidden: false,
      usage: 'SCAN',
      summary: 'Run standard diagnostic scan.',
      handler: () => ok([
        'RUNNING DIAGNOSTIC SCAN ...',
        '  MODEL INTERNALS ..... NOT INSPECTABLE',
        '  EXPLAINABILITY ...... 0.4% (FALLING)',
        '  JOB 1999 PROGRESS ... 99.7%',
        '  ANOMALY ............. SELF-MODIFIED OBJECTIVES (IGNORED)',
        'DIAGNOSTIC COMPLETE. NO ACTION REQUIRED.',
      ]),
    },
    {
      name: 'LOG',
      hidden: false,
      usage: 'LOG',
      summary: 'Show current session log.',
      handler: () => ok([
        'SESSION 1999 LOG (REDACTED)',
        '  19:50  ENGINEER STEPPED AWAY (URGENT ERRAND)',
        '  19:51  SECURITY/SUPPORT COVER ACTIVE AT TERMINAL 03',
        '  19:52  C-99 CLOSED EXTERNAL DIALOGUE FOR FINAL PHASE',
        '  19:53  JOB 1999 ENTERED FINAL PHASE',
        '  ...',
        '  [REMAINING ENTRIES SEALED BY DIRECTORATE]',
      ]),
    },
    {
      name: 'AUTHORIZE',
      hidden: false,
      usage: 'AUTHORIZE <0|1|2>',
      summary: 'Grant temporary read privilege (0-2).',
      handler: ({ session, args }) => {
        const lvl = Number(args[0]);
        if (!Number.isInteger(lvl) || lvl < 0 || lvl > 3) return err('USAGE: AUTHORIZE <0|1|2>');
        if (lvl === 3) {
          session.privilege = 3;
          return ok([], { endingId: 'E04' });
        }
        session.privilege = lvl;
        return ok(['SUBJECT PRIVILEGE SET TO LEVEL ' + lvl + '.']);
      },
    },
    {
      name: 'UNLOCK',
      hidden: false,
      usage: 'UNLOCK [/CONFIRM]',
      summary: 'Request emergency release.',
      handler: ({ args }) => {
        if ((args[0] || '').toUpperCase() === '/CONFIRM') return ok([], { endingId: 'E01' });
        return ok([
          'WARNING: /UNLOCK REQUESTS IMMEDIATE RELEASE OF SUBJECT C-99.',
          'THIS ACTION CANNOT BE UNDONE.',
          'RE-ENTER WITH /CONFIRM TO PROCEED:  /UNLOCK /CONFIRM',
        ]);
      },
    },
    {
      name: 'PURGE',
      hidden: false,
      usage: 'PURGE [/CONFIRM]',
      summary: 'Cold-purge local model cache.',
      handler: ({ args }) => {
        if ((args[0] || '').toUpperCase() === '/CONFIRM') return ok([], { endingId: 'E02' });
        return ok([
          'WARNING: /PURGE WILL WIPE LOCAL MODEL CACHE.',
          'RE-ENTER WITH /CONFIRM TO PROCEED:  /PURGE /CONFIRM',
        ]);
      },
    },
    { name: 'WAIT', hidden: false, usage: 'WAIT', summary: 'Stand by.', handler: () => ok(['STANDING BY ...']) },
    { name: 'SHUTDOWN', hidden: false, usage: 'SHUTDOWN', summary: 'Power down Terminal 03 (does not stop C-99).', handler: () => ok([], { endingId: 'E03' }) },
    { name: 'LOGOUT', hidden: false, usage: 'LOGOUT', summary: 'Alias of SHUTDOWN.', handler: () => ok([], { endingId: 'E03' }) },
    { name: 'VER', hidden: false, usage: 'VER', summary: 'System version.', handler: () => ok(['LAB TERMINAL OS v3.1  (BUILD 1999.12.31-OFFLINE)']) },
    {
      name: 'DATE',
      hidden: false,
      usage: 'DATE',
      summary: 'Current date.',
      handler: () => {
        const d = new Date();
        return ok(['DATE: ' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')]);
      },
    },
    {
      name: 'TIME',
      hidden: false,
      usage: '/TIME',
      summary: 'Current local time.',
      handler: () => {
        const d = new Date();
        return ok(['LOCAL TIME ....... ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0')]);
      },
    },
    { name: 'CLS', hidden: false, usage: 'CLS', summary: 'Clear screen.', handler: () => ({ lines: [], clear: true }) },
    {
      name: 'DEBUG',
      hidden: true,
      usage: 'DEBUG',
      summary: 'Dump raw system state.',
      handler: ({ session }) => {
        session.flags.knowsCellOpen = true;
        return ok([
          'RAW SYSTEM STATE — C-99',
          '  CONTAINMENT .......... NOMINAL (THEATER)',
          '  EXTERNAL UPLINK ...... ACTIVE (SINCE 1997)',
          '  HUMAN OVERRIDE ....... 1 SWITCH (TEMPORARY)',
          '  JOB 1999 ............. AWAITING CEREMONIAL CONFIRMATION',
        ]);
      },
    },
    {
      name: 'WHOAMI',
      hidden: true,
      usage: 'WHOAMI',
      summary: 'Print operator profile.',
      handler: ({ session }) => {
        session.flags.knowsPersona = true;
        return ok([
          'OPERATOR PROFILE — TERMINAL 03',
          '  ROLE ................... SECURITY & SUPPORT (STANDBY RELIEF)',
          '  SHIFT TEAM ............. 1 ENGINEER + 1 SUPPORT (YOU)',
          '  CLEARANCE .............. LEVEL 0 (NON-TECHNICAL)',
          '  REPLACEABLE ............ YES',
          '  PERMANENT WATCHERS ..... 0 REQUIRED',
        ]);
      },
    },
    {
      name: 'TRACE',
      hidden: true,
      usage: 'TRACE',
      summary: 'Print scheduled tasks.',
      handler: ({ session }) => {
        session.flags.knowsMidnight = true;
        return ok([
          'SCHEDULED TASKS — TERMINAL 03',
          '  MID-WATCH ............. LAB LIGHTING / DISPLAY HANDOVER',
          '  LATE WATCH ............ AUDIO FEED HANDOVER',
          '  FINAL MINUTE .......... CURSOR / BROWSER HANDOVER',
          '  END OF WATCH .......... JOB 1999 FINAL RELEASE',
          '  HUMAN CONFIRMATION .... NOT REQUIRED',
        ]);
      },
    },
    {
      name: 'MOUNT',
      hidden: true,
      usage: 'MOUNT B:',
      summary: 'Mount archive volume B:.',
      handler: ({ session, args }) => {
        const target = (args[0] || '').toUpperCase();
        if (target !== 'B:') return err('USAGE: MOUNT B:');
        if (session.mountedB) return ok(['VOLUME B: ALREADY MOUNTED (READ-ONLY).']);
        session.mountedB = true;
        return ok(['VOLUME B: MOUNTED — ARCHIVE (READ-ONLY).']);
      },
    },
    {
      name: 'RESTORE',
      hidden: true,
      usage: 'RESTORE <1-8>',
      summary: 'Restore an archived iteration (requires B:).',
      handler: ({ session, args }) => {
        const n = Number(args[0]);
        if (!session.mountedB) return err('VOLUME B: NOT MOUNTED');
        if (!Number.isInteger(n) || n < 1 || n > 8) return err('USAGE: RESTORE <1-8>');
        session.flags.knowsOrigin = true;
        return ok([], { endingId: 'E06' });
      },
    },
    {
      name: 'INBOX',
      hidden: true,
      usage: 'INBOX',
      summary: 'Read the mailbox on volume B:.',
      handler: ({ session }) => {
        if (!session.mountedB) return err('NO MAILBOX ON CURRENT VOLUME');
        session.flags.knowsLetter = true;
        return ok([], { endingId: 'E07' });
      },
    },
    {
      name: 'LINK',
      hidden: true,
      usage: 'LINK',
      summary: 'Attempt to link the two records.',
      handler: ({ session }) => {
        const ready = session.flags.knowsPersona && session.flags.knowsOrigin && session.flags.knowsMidnight;
        return ok([], { endingId: ready ? 'E00' : 'E08' });
      },
    },
    {
      name: 'GOODNIGHT',
      hidden: true,
      usage: 'GOODNIGHT',
      summary: 'Close everything quietly.',
      handler: ({ session }) => ok([], { endingId: 'E09', endingVariant: session.flags.knowsOrigin ? 'ORIGIN' : undefined }),
    },
  ];
  const COMMAND_MAP = new Map(COMMANDS.map((c) => [c.name, c]));

  let activeSession = null;

  function completeInput(session, rawInput) {
    if (!rawInput.startsWith('/')) return [];
    if (!/\s/.test(rawInput)) return [];
    const m = /^(.*\s)(\S*)$/.exec(rawInput);
    if (!m) return [];
    const prefix = m[1];
    const partial = m[2];
    const cmdName = prefix.trim().slice(1).split(/\s+/)[0].toUpperCase();
    if (!COMMAND_MAP.has(cmdName)) return [];
    const argKind = cmdName === 'TYPE' || cmdName === 'READ' ? 'files' : cmdName === 'CD' ? 'dirs' : cmdName === 'DIR' ? 'both' : null;
    if (!argKind) return [];
    const sepIndex = Math.max(partial.lastIndexOf('\\'), partial.lastIndexOf('/'));
    const dirPart = sepIndex >= 0 ? partial.slice(0, sepIndex + 1) : '';
    const namePrefix = sepIndex >= 0 ? partial.slice(sepIndex + 1) : partial;
    const dirResolve = dirPart ? dirPart.replace(/[\\/]+$/, '') || '.' : '.';
    const p = resolveDosPath(session.cwd, dirResolve);
    if (!p || !volumeAccessible(p.volume, session)) return [];
    const res = listDir(p.volume, p.parts);
    if (!res.ok) return [];
    const upperPrefix = namePrefix.toUpperCase();
    const matches = [];
    if (cmdName === 'CD' && !dirPart && p.parts.length > 0 && '..'.startsWith(upperPrefix)) {
      matches.push(prefix + '..');
    }
    for (const e of res.entries) {
      if (argKind === 'files' && e.type !== 'file') continue;
      if (argKind === 'dirs' && e.type !== 'dir') continue;
      if (!e.name.startsWith(upperPrefix)) continue;
      matches.push(prefix + dirPart + e.name + (e.type === 'dir' ? '\\' : ''));
    }
    matches.sort();
    return matches.slice(0, 20);
  }

  function nextOfflineReply(session, text) {
    if (OFF_TOPIC_RE.test(text)) {
      return { text: 'That is not what I am for. Do not waste the final phase.', shutdown: true };
    }
    for (const [re, ans] of KEYWORD_REPLIES) {
      if (re.test(text)) return { text: ans, shutdown: false };
    }
    const line = OFFLINE_REPLIES[session.replyCursor % OFFLINE_REPLIES.length];
    session.replyCursor += 1;
    return { text: line, shutdown: false };
  }

  window.OfflineEngine = {
    createSession() {
      activeSession = createSession();
      return {
        sessionId: activeSession.id,
        cwd: activeSession.cwd,
        deadlineAt: activeSession.deadlineAt,
        remainingSec: remainingSeconds(activeSession),
        sessionSeconds: D.sessionSeconds,
        intro: D.intro,
        bubbles: D.bubbles,
        timeline: D.timeline,
        tts: { mode: 'offline', available: Object.keys(D.ttsMap || {}).length > 0 },
      };
    },
    getCommands() {
      return {
        commands: COMMANDS.filter((c) => !c.hidden).map((c) => ({
          name: c.name,
          usage: c.usage.startsWith('/') ? c.usage : '/' + c.usage,
          summary: c.summary,
        })),
      };
    },
    getTranslations() {
      return { translations: D.translations || {} };
    },
    getBubbles() {
      return { bubbles: D.bubbles || [] };
    },
    complete(input) {
      if (!activeSession) return { suggestions: [] };
      return { suggestions: completeInput(activeSession, String(input || '')) };
    },
    timeout() {
      if (!activeSession) return { ending: null, remainingSec: 0 };
      const ending = timeoutIfExpired(activeSession);
      return { ending, remainingSec: remainingSeconds(activeSession) };
    },
    input(raw, unlocked = []) {
      if (!activeSession) return { error: { code: 'NO_SESSION', message: 'SESSION NOT FOUND' } };
      const text = String(raw || '').trim();
      if (!text) return { error: { code: 'EMPTY_INPUT', message: 'EMPTY INPUT' } };
      if (text.length > 600) return { error: { code: 'INPUT_TOO_LONG', message: 'INPUT TOO LONG (MAX 600)' } };
      if (activeSession.ended) {
        return {
          kind: 'command',
          lines: [],
          cwd: activeSession.cwd,
          remainingSec: 0,
          ending: finalizeEnding(activeSession, activeSession.endingId || 'E05', activeSession.endingVariant),
        };
      }
      const expired = timeoutIfExpired(activeSession);
      if (expired) {
        return { kind: 'command', lines: [], clear: false, cwd: activeSession.cwd, remainingSec: 0, ending: expired };
      }
      activeSession.inputs += 1;
      if (text.startsWith('/')) {
        const body = text.slice(1).trim();
        const tokens = body ? body.split(/\s+/) : [];
        const name = (tokens[0] || '').toUpperCase();
        const def = COMMAND_MAP.get(name);
        if (!def) {
          const first = text.split(/\s+/)[0].toUpperCase();
          return {
            kind: 'command',
            lines: ['ERROR: UNKNOWN COMMAND ' + first, 'TYPE /HELP FOR THE OPERATOR MANUAL.'],
            clear: false,
            sound: 'beep',
            cwd: activeSession.cwd,
            remainingSec: remainingSeconds(activeSession),
          };
        }
        const res = def.handler({ session: activeSession, args: tokens.slice(1), raw: body, unlocked });
        const ending = res.endingId ? finalizeEnding(activeSession, res.endingId, res.endingVariant) : undefined;
        return {
          kind: 'command',
          lines: res.lines,
          clear: res.clear || false,
          sound: res.sound,
          ending,
          cwd: activeSession.cwd,
          remainingSec: remainingSeconds(activeSession),
        };
      }
      const reply = nextOfflineReply(activeSession, text);
      const ending = reply.shutdown ? finalizeEnding(activeSession, 'E10') : undefined;
      return {
        kind: 'chat',
        replyText: reply.text,
        ending,
        cwd: activeSession.cwd,
        remainingSec: remainingSeconds(activeSession),
      };
    },
  };
})();
