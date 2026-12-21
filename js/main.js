import { Chip8 } from './chip8.js';
import { SYSTEMS, systemById } from './systems.js';
import { addGame, getGame, listGames, removeGame, updateGame } from './library.js';
import { openUpload, closeUpload, isUploadOpen } from './upload.js';
import { confirmDialog, promptDialog, isDialogOpen } from './dialog.js';
import { startUpdateChecks, maybeShowUpdate } from './update.js';
import { VERSION } from './version.js';

const $ = (sel) => document.querySelector(sel);
const output = $('#output');
const terminal = $('#terminal');
const consoleWin = $('#console-window');
const consoleBody = $('#console-body');

const THEMES = ['green', 'amber', 'cyan', 'white'];
let session = null;        // the running game, if any
let currentView = 'home';
let libraryFilter = 'all'; // console filter on the My Games screen
let catalogCache = null;
const downloading = new Map(); // catalog id -> progress text while downloading

// ---------------------------------------------------------------- helpers

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of [].concat(children)) if (c != null && c !== false) node.append(c instanceof Node ? c : String(c));
  return node;
}

function print(content = '', cls = '') {
  const line = el('div', { className: 'line ' + cls }, content);
  output.append(line);
  return line;
}

function button(label, onClick, cls = '') {
  const b = el('button', { type: 'button', className: 'btn ' + cls }, label);
  b.addEventListener('click', onClick);
  return b;
}

const pad = (s, n) => String(s).padEnd(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The status line at the bottom of the screen.
function message(text, kind = '') {
  const m = $('#msg-text');
  m.textContent = '> ' + text;
  m.className = kind;
}

async function refreshStatus() {
  $('#status-games').textContent = plural((await listGames()).length, 'GAME').toUpperCase();
}

// ---------------------------------------------------------------- logo

// Pixel font for the logo: '#' is a lit pixel. Lowercase letters are shorter, d has an ascender.
const GLYPHS = {
  a: ['.....', '.###.', '....#', '.####', '#...#', '.####'],
  r: ['.....', '#.##.', '##..#', '#....', '#....', '#....'],
  c: ['.....', '.###.', '#...#', '#....', '#...#', '.###.'],
  d: ['....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.###.', '#...#', '#####', '#....', '.###.'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '.###.'],
  S: ['.####', '#....', '.###.', '....#', '....#', '####.'],
};

// Draws a word as an SVG of square pixels, with a faint drop shadow down and to the right.
// SVG keeps it sharp at any size and lets it use the current screen color.
function logo(word = 'arcadeOS') {
  const rows = 6;
  const px = Array.from({ length: rows }, (_, r) => [...word].map((ch) => GLYPHS[ch][r]).join('.'));
  const cols = px[0].length;
  const rects = (dx, dy, cls) => px.flatMap((line, y) => [...line].map((p, x) =>
    p === '#' ? `<rect class="${cls}" x="${x + dx}" y="${y + dy}" width="0.9" height="0.9"/>` : '')).join('');
  const wrap = el('div', { className: 'logo', role: 'img' });
  wrap.setAttribute('aria-label', word);
  wrap.innerHTML = `<svg viewBox="0 0 ${cols + 0.35} ${rows + 0.35}" xmlns="http://www.w3.org/2000/svg">
    ${rects(0.35, 0.35, 'shadow')}${rects(0, 0, 'lit')}</svg>`;
  return wrap;
}

// ---------------------------------------------------------------- screens

const VIEWS = {
  home:     { path: 'HOME',      render: viewHome },
  library:  { path: 'MY_GAMES',  render: viewLibrary },
  catalog:  { path: 'FREE_GAMES', render: viewCatalog },
  consoles: { path: 'CONSOLES',  render: viewConsoles },
  controls: { path: 'CONTROLS',  render: viewControls },
  settings: { path: 'SETTINGS',  render: viewSettings },
  help:     { path: 'HELP',      render: viewHelp },
};

// Show a screen. Each screen is drawn fresh, like a terminal program clearing the display.
async function show(view) {
  if (booting || !VIEWS[view]) return;
  if (isUploadOpen()) closeUpload();
  currentView = view;
  document.querySelectorAll('#menubar [data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  const scroll = terminal.scrollTop;
  output.innerHTML = '';
  print(`A:\\arcadeOS\\${VIEWS[view].path}>`, 'dim path');
  await VIEWS[view].render();
  terminal.scrollTop = 0;
  return scroll;
}

// Redraw the current screen in place (after a rename, delete, download…).
async function refresh() {
  const scroll = terminal.scrollTop;
  output.innerHTML = '';
  print(`A:\\arcadeOS\\${VIEWS[currentView].path}>`, 'dim path');
  await VIEWS[currentView].render();
  terminal.scrollTop = scroll;
}

function heading(text) { print(text, 'inv'); }

function card({ system, title, meta, desc, actions, onOpen }) {
  const t = el('div', { className: 'card-title' }, title);
  if (onOpen) {
    t.classList.add('clickable');
    t.title = 'Play';
    t.addEventListener('click', onOpen);
  }
  return el('div', { className: 'card' }, [
    el('div', { className: 'card-sys' }, system),
    t,
    meta && el('div', { className: 'card-meta dim' }, meta),
    desc && el('div', { className: 'card-desc dim' }, desc),
    el('div', { className: 'card-actions' }, actions),
  ]);
}

function gameCard(g) {
  return card({
    system: systemById(g.system)?.name ?? g.system,
    title: g.title,
    meta: `${fmtSize(g.size)} · ${g.source === 'catalog' ? 'downloaded' : 'uploaded'}${g.lastPlayed ? ' · played ' + new Date(g.lastPlayed).toLocaleDateString() : ''}`,
    onOpen: () => play(g.id),
    actions: [
      button('▶ PLAY', () => play(g.id), 'primary'),
      button('RENAME', () => renameGame(g)),
      button('DELETE', () => deleteGame(g)),
    ],
  });
}

async function viewHome() {
  print(logo());
  print('');
  print('Welcome! arcadeOS plays retro console games right in your browser.');
  print('');

  const games = await listGames();
  const recent = games.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 3);
  if (recent.length) {
    heading('CONTINUE PLAYING');
    print(el('div', { className: 'cards' }, recent.map(gameCard)));
    print('');
  }

  heading(games.length ? 'WHAT NEXT?' : 'QUICK START');
  print(el('div', { className: 'steps' }, [
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '1'), button('⇩ GET FREE GAMES', () => show('catalog'), 'primary'), el('span', { className: 'dim' }, 'Download games that are ready to play.')]),
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '2'), button('⇪ UPLOAD YOUR GAME', () => upload(), 'primary'), el('span', { className: 'dim' }, 'Add your own game files (ROMs) from your computer.')]),
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '3'), button(`▶ MY GAMES (${games.length})`, () => show('library'), 'primary'), el('span', { className: 'dim' }, 'Pick a game and press PLAY.')]),
  ]));
  print('');
  print('Tip: the buttons at the top take you anywhere. Keys F1–F9 work as shortcuts.', 'dim');
}

async function viewLibrary() {
  const games = await listGames();
  if (!games.length) {
    heading('MY GAMES — empty');
    print('');
    print('You have no games yet. Get some free ones or upload your own:');
    print('');
    print([button('⇩ GET FREE GAMES', () => show('catalog'), 'primary'), ' ', button('⇪ UPLOAD YOUR GAME', () => upload(), 'primary')]);
    return;
  }

  // Console filter: only shown when the library has more than one console.
  const consoles = [...new Set(games.map((g) => g.system))];
  if (!consoles.includes(libraryFilter)) libraryFilter = 'all';
  const shown = libraryFilter === 'all' ? games : games.filter((g) => g.system === libraryFilter);
  heading(`MY GAMES — ${plural(shown.length, 'game')}${libraryFilter === 'all' ? '' : ' on ' + systemById(libraryFilter).name}`);
  if (consoles.length > 1) {
    const chip = (id, label) => button(label, () => { libraryFilter = id; refresh(); }, 'chip' + (libraryFilter === id ? ' active' : ''));
    print(el('div', { className: 'chips' }, [
      el('span', { className: 'dim' }, 'Show: '),
      chip('all', `All (${games.length})`),
      ...consoles.map((id) => chip(id, `${systemById(id)?.name ?? id} (${games.filter((g) => g.system === id).length})`)),
    ]));
  }
  print(el('div', { className: 'cards' }, shown.map(gameCard)));
  print('');
  print(['Add more: ', button('⇩ FREE GAMES', () => show('catalog')), ' ', button('⇪ UPLOAD GAME', () => upload())], 'dim');
}

async function loadCatalog() {
  if (!catalogCache) {
    const res = await fetch('games/catalog.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    catalogCache = (await res.json()).games;
  }
  return catalogCache;
}

async function viewCatalog() {
  let games;
  try { games = await loadCatalog(); } catch (e) {
    print('Could not load the list of free games: ' + e.message, 'err');
    print(button('TRY AGAIN', () => refresh()));
    return;
  }
  const installed = new Map((await listGames()).filter((g) => g.catalogId).map((g) => [g.catalogId, g.id]));
  const missing = games.filter((g) => !installed.has(g.id));
  heading(`FREE GAMES — ${plural(games.length, 'game')}, free to download and play`);
  print(el('div', { className: 'cards' }, games.map((g) => {
    const have = installed.get(g.id);
    const progress = downloading.get(g.id);
    return card({
      system: systemById(g.system)?.name ?? g.system,
      title: g.title,
      meta: `by ${g.author} · ${g.license}`,
      desc: g.description,
      actions: have ? [button('▶ PLAY', () => play(have), 'primary'), el('span', { className: 'dim small' }, ' ✓ in your library')]
        : progress ? [el('span', { className: 'progress' }, progress)]
        : [button('⇩ GET', () => getGames([g]), 'primary')],
    });
  })));
  print('');
  print(missing.length
    ? [button(`⇩ GET ALL (${missing.length})`, () => getGames(missing)), '   ', el('span', { className: 'dim' }, 'Have your own games? '), button('⇪ UPLOAD', () => upload())]
    : [el('span', { className: 'dim' }, 'You have all of them! '), button('▶ MY GAMES', () => show('library'), 'primary')]);
}

function viewConsoles() {
  heading(`CONSOLES — ${SYSTEMS.length} supported`);
  print(`${pad('CONSOLE', 32)}${pad('YEAR', 6)}GAME FILES`, 'dim');
  for (const s of SYSTEMS) {
    const files = s.ext.length ? s.ext.map((e) => '.' + e).join(' ') : '.zip (choose this console when uploading)';
    print([pad(s.name, 32), pad(s.year, 6), el('span', { className: 'dim' }, files)]);
  }
  print('');
  print('Zipped games (.zip / .7z) work too: choose the console in the upload window.', 'dim');
  print('');
  print(button('⇪ UPLOAD A GAME', () => upload(), 'primary'));
}

const CHIP8_HELP = 'Move: arrow keys or W A S D · Action: Space · Exit: Esc or [ X ]';
const EMU_HELP = 'D-pad: arrow keys · A: Z · B: X · X: A · Y: S · L/R: Q/E · Start: Enter · Select: V · Exit: Shift+Esc or [ X ]';

function viewControls() {
  heading('CHIP-8 GAMES');
  print('  ' + CHIP8_HELP);
  print('  Full keypad:  1 2 3 4 / Q W E R / A S D F / Z X C V', 'dim');
  print('  On phones and tablets, on-screen buttons appear under the game.', 'dim');
  print('');
  heading('ALL OTHER CONSOLES (default keys)');
  print('  ' + EMU_HELP);
  print('  Gamepads work too: plug one in and press a button.', 'dim');
  print('  The bar at the bottom of the game has the menu: change keys, save/load state, fullscreen.', 'dim');
}

function viewSettings() {
  const theme = localStorage.getItem('arcadeos.theme') || 'green';
  const crt = document.body.classList.contains('crt');
  heading('SCREEN COLOR');
  print(el('div', { className: 'chips' }, THEMES.map((t) =>
    button(t.toUpperCase(), () => { setTheme(t); message(`Screen color set to ${t}.`); refresh(); }, 'chip swatch-' + t + (t === theme ? ' active' : '')))));
  print('');
  heading('OLD-TV EFFECT (scanlines and flicker)');
  print(el('div', { className: 'chips' }, [
    button('ON', () => setCrt(true), 'chip' + (crt ? ' active' : '')),
    button('OFF', () => setCrt(false), 'chip' + (crt ? '' : ' active')),
  ]));
  print('');
  heading('SYSTEM');
  print([button('⟳ RESTART arcadeOS', () => boot()), '  ', el('span', { className: 'dim' }, 'Plays the boot sequence again. Your games are kept.')]);
  print('');
  heading('ABOUT');
  print('arcadeOS — a retro game console in your browser.');
  print('CHIP-8 games run on a built-in emulator. Other consoles are powered by EmulatorJS (emulatorjs.org).', 'dim');
  print('Your games are stored only in this browser. Nothing is uploaded to a server.', 'dim');
  print('Only play games you own or that are free to share.', 'dim');
  print(`Build: ${VERSION}`, 'dim');
}

function viewHelp() {
  heading('HOW TO USE arcadeOS');
  const rows = [
    ['GET GAMES', 'Open Free Games and press ⇩ GET to download a game into your library.'],
    ['YOUR OWN', 'Press Upload Game, choose your game files (or drag them onto the page), check the console and press Install.'],
    ['PLAY', 'Open My Games and press ▶ PLAY. Click a game\'s title to start it too.'],
    ['EXIT GAME', 'Press [ X ] EXIT at the top of the game window, Esc (CHIP-8) or Shift+Esc (other consoles).'],
    ['ORGANIZE', 'RENAME and DELETE are on every game card. Filter by console at the top of My Games.'],
    ['SAVING', 'Your library is saved in this browser automatically. It is not shared between browsers or devices.'],
  ];
  for (const [k, v] of rows) print([el('span', { className: 'help-key' }, pad(k, 11)), v]);
  print('');
  heading('KEYBOARD SHORTCUTS');
  const keys = [...document.querySelectorAll('#menubar button')].map((b) => [b.querySelector('kbd').textContent, b.textContent.replace(/^F\d+\s*/, '')]);
  print(el('div', { className: 'chips' }, keys.map(([k, label]) => el('span', { className: 'keycap' }, [el('kbd', {}, k), ' ' + label]))));
  print('');
  print([button('⌨ CONTROLS', () => show('controls')), ' ', button('▣ CONSOLES', () => show('consoles'))]);
}

// ---------------------------------------------------------------- actions

async function getGames(list) {
  for (const g of list) {
    if (downloading.has(g.id)) continue;
    downloading.set(g.id, 'Waiting…');
  }
  if (currentView === 'catalog') refresh();
  for (const g of list) {
    try {
      const data = await download(g.url, (f) => {
        downloading.set(g.id, `[${'#'.repeat(Math.round(f * 12)).padEnd(12, '.')}] ${Math.round(f * 100)}%`);
        if (currentView === 'catalog') refreshProgress();
      });
      await addGame({ title: g.title, system: g.system, filename: g.url.split('/').pop(), data, source: 'catalog', catalogId: g.id });
      message(`"${g.title}" added to your library.`);
    } catch (e) {
      message(`Download failed for ${g.title}: ${e.message}`, 'err');
    }
    downloading.delete(g.id);
    if (currentView === 'catalog') refresh();
  }
  refreshStatus();
}

// Update progress text without redrawing the whole screen.
function refreshProgress() {
  document.querySelectorAll('.card').forEach((c) => {
    const title = c.querySelector('.card-title')?.textContent;
    const entry = catalogCache?.find((g) => g.title === title);
    const p = c.querySelector('.progress');
    if (entry && p && downloading.has(entry.id)) p.textContent = downloading.get(entry.id);
  });
}

async function download(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(total ? got / total : 0.5);
    await sleep(15); // small games load instantly; let the bar be seen
  }
  onProgress(1);
  return new Blob(chunks);
}

async function upload(files = []) {
  if (session || booting) return;
  const installed = await openUpload(files);
  if (!installed.length) return;
  message(installed.length === 1
    ? `"${installed[0].title}" (${installed[0].system.name}) added to your library.`
    : `${plural(installed.length, 'game')} added to your library.`);
  refreshStatus();
  libraryFilter = 'all';
  show('library');
}

async function renameGame(g) {
  const title = await promptDialog({ title: 'RENAME GAME', label: 'New title', value: g.title });
  if (!title || title === g.title) return;
  await updateGame(g.id, { title });
  message(`Renamed to "${title}".`);
  refresh();
}

async function deleteGame(g) {
  const yes = await confirmDialog({
    title: 'DELETE GAME',
    text: `Delete "${g.title}" from your library? This can't be undone.`,
    okLabel: 'Yes, delete',
    cancelLabel: 'Keep it',
    danger: true,
  });
  if (!yes) return;
  await removeGame(g.id);
  message(`Deleted "${g.title}".`);
  refreshStatus();
  refresh();
}

async function play(id) {
  const game = await getGame(id);
  if (!game) return message('That game is no longer in your library.', 'err');
  const sys = systemById(game.system);
  await updateGame(id, { lastPlayed: Date.now() });
  message(`Playing ${game.title} on ${sys.name}.`);
  openConsole(game, sys);
}

function setTheme(name) {
  document.body.classList.remove(...THEMES.map((t) => 'theme-' + t));
  if (name !== 'green') document.body.classList.add('theme-' + name);
  localStorage.setItem('arcadeos.theme', name);
}

function setCrt(on) {
  document.body.classList.toggle('crt', on);
  localStorage.setItem('arcadeos.crt', on ? 'on' : 'off');
  message(`Old-TV effect ${on ? 'on' : 'off'}.`);
  if (currentView === 'settings') refresh();
}

// ---------------------------------------------------------------- console window

function openConsole(game, sys) {
  closeConsole(true);
  $('#console-title').textContent = `▶ ${game.title}  ·  ${sys.name}`;
  consoleWin.hidden = false;
  document.activeElement?.blur();

  if (sys.id === 'chip8') {
    $('#console-help').textContent = CHIP8_HELP;
    const canvas = el('canvas', { width: 640, height: 320 });
    const fg = getComputedStyle(document.body).getPropertyValue('--fg').trim();
    const vm = new Chip8(canvas, { color: fg });
    const touch = el('div', { className: 'touchpad' });
    for (const [label, key] of [['←', 7], ['↑', 5], ['↓', 8], ['→', 9], ['●', 6]]) {
      const b = el('button', { type: 'button' }, label);
      b.addEventListener('pointerdown', () => vm.press(key, true));
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => vm.press(key, false));
      touch.append(b);
    }
    consoleBody.append(canvas, touch);
    game.data.arrayBuffer().then((buf) => { vm.load(new Uint8Array(buf)); vm.start(); });
    session = { stop: () => vm.stop() };
  } else {
    $('#console-help').textContent = EMU_HELP;
    const frame = el('iframe', { src: `player.html?id=${game.id}`, allow: 'autoplay; fullscreen; gamepad', title: game.title });
    consoleBody.append(frame);
    frame.addEventListener('load', () => frame.focus());
    session = { stop: () => {} };
  }
}

function closeConsole(silent) {
  if (!session) return;
  session.stop();
  session = null;
  consoleBody.innerHTML = '';
  consoleWin.hidden = true;
  if (!silent) {
    message('Game closed.');
    refresh(); // e.g. updates "Continue playing" on the home screen
  }
  maybeShowUpdate(); // an update found mid-game waits until now
}

$('#console-exit').addEventListener('click', () => closeConsole());
addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  if (e.data?.type === 'arcadeos:exit') closeConsole();
  if (e.data?.type === 'arcadeos:error') message(e.data.message, 'err');
});

// ---------------------------------------------------------------- menu and keys

const menuKeys = {};
document.querySelectorAll('#menubar button').forEach((b) => {
  const go = () => {
    if (!started || booting || session) return;
    if (b.dataset.action === 'upload') upload();
    else show(b.dataset.view);
  };
  b.addEventListener('click', go);
  menuKeys[b.querySelector('kbd').textContent] = go;
});

addEventListener('keydown', (e) => {
  if (!started || isDialogOpen()) return;
  if (e.key === 'Escape') {
    if (isUploadOpen()) { e.preventDefault(); closeUpload(); return; }
    if (session) { e.preventDefault(); closeConsole(); return; }
  }
  if (!session && !booting && menuKeys[e.key]) { e.preventDefault(); menuKeys[e.key](); }
});

// Drag & drop files anywhere opens the upload window with them.
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => {
  if (!hasFiles(e) || isUploadOpen() || !started || booting || session) return;
  e.preventDefault();
  if (++dragDepth === 1) $('#dropzone').hidden = false;
});
addEventListener('dragleave', () => { if (dragDepth && --dragDepth === 0) $('#dropzone').hidden = true; });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#dropzone').hidden = true;
  if (started && !booting && !session && !isUploadOpen() && e.dataTransfer.files.length) upload([...e.dataTransfer.files]);
});

setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString([], { hour12: false }); }, 1000);

// ---------------------------------------------------------------- boot

let booting = false;
async function boot() {
  if (booting) return;
  booting = true;
  closeConsole(true);
  document.body.classList.add('booting');
  output.innerHTML = '';
  message('BOOTING…');
  let skip = false;
  const skipper = () => { skip = true; };
  addEventListener('keydown', skipper);
  addEventListener('pointerdown', skipper);
  const step = (ms) => (skip ? Promise.resolve() : sleep(ms));
  const ok = (label, value) => print([pad(label, 10), pad(value, 42), el('span', { className: 'ok' }, 'OK')]);

  print('arcadeOS BIOS (C) 1986-2026   ROM v0.2', 'inv');
  print('(press any key to skip)', 'dim');
  print('');
  await step(250);
  ok('CPU', '6502 / Z80 / 68000 / R3000 COMPATIBLE');
  await step(150);

  // Memory test: count up on one line.
  const mem = print('');
  for (let k = 0; k <= 640; k += 32) {
    mem.textContent = `${pad('MEMORY', 10)}${pad(k + 'K', 42)}`;
    await step(25);
  }
  mem.append(el('span', { className: 'ok' }, 'OK'));
  ok('VIDEO', 'PHOSPHOR CRT 640x480');
  await step(120);
  ok('SOUND', 'SQUARE WAVE SYNTH');
  await step(120);
  const pads = navigator.getGamepads?.().filter(Boolean).length || 0;
  ok('INPUT', `KEYBOARD${pads ? ` + ${plural(pads, 'GAMEPAD')}` : ''}`);
  await step(120);
  const games = await listGames().catch(() => []);
  ok('STORAGE', `${plural(games.length, 'GAME').toUpperCase()} IN LIBRARY`);
  await step(200);

  print('');
  print('DETECTING CONSOLES...', 'dim');
  const names = SYSTEMS.map((s) => s.id.toUpperCase());
  for (let i = 0; i < names.length; i += 6) {
    print(names.slice(i, i + 6).map((n) => pad('✓ ' + n, 13)).join(''), 'dim');
    await step(90);
  }
  print(`${SYSTEMS.length} CONSOLES READY`);
  print('');

  const bar = print('');
  for (let i = 0; i <= 20; i++) {
    bar.textContent = `LOADING MENU [${'#'.repeat(i)}${'.'.repeat(20 - i)}]`;
    await step(30);
  }
  await step(300);
  removeEventListener('keydown', skipper);
  removeEventListener('pointerdown', skipper);
  booting = false;
  document.body.classList.remove('booting');
  message('READY.');
  refreshStatus();
  await show('home');
  document.querySelector('#menubar button')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- title screen

let started = false;
const screenEl = $('#screen');

// A short rising square-wave jingle. Pressing start is a user gesture, so browsers allow the sound.
function chime() {
  try {
    const ctx = new AudioContext();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.09;
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (i === 3 ? 0.5 : 0.12));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* no audio: boot silently */ }
}

async function powerOn() {
  if (started) return;
  started = true;
  chime();
  $('#start-btn').classList.add('pressed');
  await sleep(350);
  screenEl.classList.add('power-off');      // title screen collapses to a line…
  await sleep(250);
  $('#start-screen').remove();
  screenEl.classList.remove('power-off');
  screenEl.classList.add('power-on');       // …and the terminal switches on from it
  setTimeout(() => screenEl.classList.remove('power-on'), 900);
  boot();
}

function showStartScreen() {
  $('#start-logo').replaceWith(Object.assign(logo(), { id: 'start-logo' }));
  const ticker = SYSTEMS.filter((s) => s.id !== 'chip8').map((s) => s.name.toUpperCase()).join('  ·  ');
  $('#start-ticker-text').textContent = `${ticker}  ·  ${ticker}  ·  `;
  $('#start-btn').addEventListener('click', powerOn);
  $('#start-btn').focus();
  addEventListener('keydown', function onKey(e) {
    if (started) return removeEventListener('keydown', onKey);
    if (e.target.closest?.('.modal')) return; // e.g. the update popup has focus
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); powerOn(); }
  });
}

setTheme(localStorage.getItem('arcadeos.theme') || 'green');
document.body.classList.toggle('crt', localStorage.getItem('arcadeos.crt') !== 'off');
showStartScreen();
// Don't interrupt a running game; maybeShowUpdate() runs again when it closes.
startUpdateChecks({ isBusy: () => !!session || isUploadOpen() || isDialogOpen() });
