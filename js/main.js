import { Chip8 } from './chip8.js';
import { SYSTEMS, systemById, detectSystem } from './systems.js';
import { addGame, getGame, listGames, removeGame } from './library.js';

const $ = (sel) => document.querySelector(sel);
const output = $('#output');
const input = $('#cmd');
const terminal = $('#terminal');
const fileInput = $('#file-input');
const consoleWin = $('#console-window');
const consoleBody = $('#console-body');

const THEMES = ['green', 'amber', 'cyan', 'white'];
const history = JSON.parse(localStorage.getItem('arcadeos.history') || '[]');
let historyPos = history.length;
let pendingAnswer = null; // resolver while the shell is asking a question
let session = null;       // the running game, if any
let catalogCache = null;

// ---------------------------------------------------------------- output helpers

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of [].concat(children)) node.append(c instanceof Node ? c : String(c));
  return node;
}

function print(content = '', cls = '') {
  const line = el('div', { className: 'line ' + cls }, content);
  output.append(line);
  terminal.scrollTop = terminal.scrollHeight;
  return line;
}

// A clickable command: runs as if typed.
function link(label, command = label) {
  const a = el('a', { className: 'cmd', href: '#', title: command }, label);
  a.addEventListener('click', (e) => { e.preventDefault(); run(command); });
  return a;
}

const pad = (s, n) => String(s).padEnd(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');

function ask(question) {
  print(question, 'warn');
  $('#prompt').textContent = '?';
  return new Promise((resolve) => { pendingAnswer = resolve; });
}

function progressBar(line, label, frac) {
  const width = 24, filled = Math.round(frac * width);
  line.textContent = `${label} [${'#'.repeat(filled)}${'.'.repeat(width - filled)}] ${Math.round(frac * 100)}%`;
}

async function refreshStatus() {
  const n = (await listGames()).length;
  $('#status-games').textContent = `${n} GAME${n === 1 ? '' : 'S'}`;
}

// ---------------------------------------------------------------- banner

const LETTERS = {
  A: [' █████╗ ', '██╔══██╗', '███████║', '██╔══██║', '██║  ██║', '╚═╝  ╚═╝'],
  R: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔══██╗', '██║  ██║', '╚═╝  ╚═╝'],
  C: [' ██████╗', '██╔════╝', '██║     ', '██║     ', '╚██████╗', ' ╚═════╝'],
  D: ['██████╗ ', '██╔══██╗', '██║  ██║', '██║  ██║', '██████╔╝', '╚═════╝ '],
  E: ['███████╗', '██╔════╝', '█████╗  ', '██╔══╝  ', '███████╗', '╚══════╝'],
  O: [' ██████╗ ', '██╔═══██╗', '██║   ██║', '██║   ██║', '╚██████╔╝', ' ╚═════╝ '],
  S: ['███████╗', '██╔════╝', '███████╗', '╚════██║', '███████║', '╚══════╝'],
  ' ': ['  ', '  ', '  ', '  ', '  ', '  '],
};
const banner = (word) => [0, 1, 2, 3, 4, 5].map((r) => [...word].map((c) => LETTERS[c][r]).join('')).join('\n');

// ---------------------------------------------------------------- commands

const COMMANDS = {
  help: { desc: 'show this help', run: cmdHelp },
  systems: { desc: 'list supported consoles', run: cmdSystems },
  catalog: { desc: 'browse games available to download', run: cmdCatalog },
  get: { args: '<n|all>', desc: 'download a catalog game into your library', run: cmdGet },
  load: { args: '[system]', desc: 'install ROM files from your computer (or drag & drop)', run: cmdLoad },
  ls: { desc: 'list games in your library', run: cmdLs },
  play: { args: '<id|title>', desc: 'start a game', run: cmdPlay },
  info: { args: '<id>', desc: 'show details about a game', run: cmdInfo },
  rm: { args: '<id>', desc: 'delete a game from your library', run: cmdRm },
  controls: { desc: 'show keyboard controls', run: cmdControls },
  theme: { args: '<' + THEMES.join('|') + '>', desc: 'change phosphor color', run: cmdTheme },
  crt: { args: '[on|off]', desc: 'toggle scanline effect', run: cmdCrt },
  clear: { desc: 'clear the screen', run: () => { output.innerHTML = ''; } },
  about: { desc: 'about ArcadeOS', run: cmdAbout },
  reboot: { desc: 'restart the system', run: () => boot() },
};
const ALIASES = { '?': 'help', cls: 'clear', dir: 'ls', library: 'ls', list: 'ls', run: 'play', del: 'rm', download: 'get', install: 'load', keys: 'controls' };

function cmdHelp() {
  print('AVAILABLE COMMANDS', 'inv');
  for (const [name, c] of Object.entries(COMMANDS)) {
    print([link(pad(name, 9), name), pad(c.args || '', 18), el('span', { className: 'dim' }, c.desc)]);
  }
  print('');
  print('Tip: TAB completes commands, UP/DOWN recalls history. Underlined text is clickable.', 'dim');
}

function cmdSystems() {
  print(`${pad('ID', 11)}${pad('CONSOLE', 32)}${pad('YEAR', 6)}FILES`, 'inv');
  for (const s of SYSTEMS) {
    print([pad(s.id, 11), pad(s.name, 32), pad(s.year, 6), el('span', { className: 'dim' }, s.ext.length ? s.ext.map((e) => '.' + e).join(' ') : `(use: load ${s.id})`)]);
  }
  print('');
  print('CHIP-8 runs on the built-in VM. Other systems are emulated by EmulatorJS (loaded on first play).', 'dim');
  print('Zipped ROMs (.zip/.7z) are accepted too: use `load <system>` so ArcadeOS knows which console to use.', 'dim');
}

async function loadCatalog() {
  if (!catalogCache) {
    const res = await fetch('games/catalog.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    catalogCache = (await res.json()).games;
  }
  return catalogCache;
}

async function cmdCatalog() {
  let games;
  try { games = await loadCatalog(); } catch (e) { return print('Could not load catalog: ' + e.message, 'err'); }
  const installed = new Map((await listGames()).filter((g) => g.catalogId).map((g) => [g.catalogId, g.id]));
  print(`GAME CATALOG — ${games.length} titles`, 'inv');
  games.forEach((g, i) => {
    const sys = systemById(g.system);
    const action = installed.has(g.id)
      ? link('[play]', `play ${installed.get(g.id)}`)
      : link('[get]', `get ${i + 1}`);
    print([pad(`${i + 1}.`, 4), pad(g.title, 20), pad(sys?.id ?? g.system, 10), action]);
    print(`    ${g.description}  (${g.author}, ${g.license})`, 'dim');
  });
  print('');
  print(['Download with ', link('get <n>', 'get 1'), ' or ', link('get all'), '.'], 'dim');
}

async function cmdGet(args) {
  if (!args[0]) return print('usage: get <n|all>   (see `catalog`)', 'warn');
  let games;
  try { games = await loadCatalog(); } catch (e) { return print('Could not load catalog: ' + e.message, 'err'); }
  const picks = args[0] === 'all' ? games : [games[Number(args[0]) - 1] || games.find((g) => g.id === args[0])];
  const have = new Set((await listGames()).map((g) => g.catalogId));
  for (const g of picks) {
    if (!g) { print(`No catalog entry "${args[0]}".`, 'err'); continue; }
    if (have.has(g.id)) { print(`${g.title} is already installed.`, 'dim'); continue; }
    const line = print('');
    try {
      const data = await download(g.url, (f) => progressBar(line, `GET ${pad(g.title, 16)}`, f));
      const id = await addGame({ title: g.title, system: g.system, filename: g.url.split('/').pop(), data, source: 'catalog', catalogId: g.id });
      print([`Installed "${g.title}" as #${id}. `, link('[play]', `play ${id}`)]);
    } catch (e) {
      print(`Download failed for ${g.title}: ${e.message}`, 'err');
    }
  }
  refreshStatus();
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

function cmdLoad(args) {
  const forced = args[0] && systemById(args[0]);
  if (args[0] && !forced) return print(`Unknown system "${args[0]}". Type \`systems\` for the list.`, 'err');
  fileInput.dataset.system = forced ? forced.id : '';
  fileInput.value = '';
  fileInput.click();
  print('Opening file picker… (you can also drag & drop ROM files onto this window)', 'dim');
}

async function installFiles(files, forcedSystem) {
  for (const file of files) {
    let sys = forcedSystem ? systemById(forcedSystem) : detectSystem(file.name);
    while (!sys) {
      const answer = await ask(`Which system is "${file.name}" for? Type an id (e.g. nes, snes, gba), or "skip":`);
      if (answer === 'skip' || answer === '') break;
      sys = systemById(answer);
      if (!sys) print(`Unknown system "${answer}".`, 'err');
    }
    if (!sys) { print(`Skipped ${file.name}.`, 'dim'); continue; }
    const title = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
    const id = await addGame({ title, system: sys.id, filename: file.name, data: file, source: 'local' });
    print([`Installed "${title}" [${sys.id}] as #${id} (${fmtSize(file.size)}). `, link('[play]', `play ${id}`)]);
  }
  refreshStatus();
}

async function cmdLs() {
  const games = await listGames();
  if (!games.length) {
    print('Your library is empty.');
    print(['Try ', link('catalog'), ' to download games, or ', link('load'), ' to add your own ROMs.'], 'dim');
    return;
  }
  print(`${pad('ID', 5)}${pad('TITLE', 28)}${pad('SYSTEM', 11)}${pad('SIZE', 10)}`, 'inv');
  for (const g of games) {
    print([pad('#' + g.id, 5), pad(g.title.slice(0, 26), 28), pad(g.system, 11), pad(fmtSize(g.size), 10),
      link('[play]', `play ${g.id}`), ' ', link('[rm]', `rm ${g.id}`)]);
  }
}

async function findGame(arg) {
  if (!arg) return null;
  const games = await listGames();
  const id = Number(arg.replace(/^#/, ''));
  return games.find((g) => g.id === id)
    || games.find((g) => g.title.toLowerCase() === arg.toLowerCase())
    || games.find((g) => g.title.toLowerCase().startsWith(arg.toLowerCase()));
}

async function cmdInfo(args) {
  const g = await findGame(args.join(' '));
  if (!g) return print('usage: info <id>   (see `ls`)', 'warn');
  const sys = systemById(g.system);
  print([['TITLE    ', g.title], ['SYSTEM   ', sys?.name], ['FILE     ', g.filename], ['SIZE     ', fmtSize(g.size)],
    ['SOURCE   ', g.source], ['ADDED    ', new Date(g.added).toLocaleString()]].map((r) => r.join('')).join('\n'));
}

async function cmdRm(args) {
  const g = await findGame(args.join(' '));
  if (!g) return print('usage: rm <id>   (see `ls`)', 'warn');
  const answer = await ask(`Delete "${g.title}"? (y/n)`);
  if (answer.toLowerCase().startsWith('y')) {
    await removeGame(g.id);
    print(`Deleted "${g.title}".`);
    refreshStatus();
  } else print('Cancelled.', 'dim');
}

async function cmdPlay(args) {
  const found = await findGame(args.join(' '));
  if (!found) return print('usage: play <id|title>   (see `ls`)', 'warn');
  const game = await getGame(found.id);
  const sys = systemById(game.system);
  print(`Booting ${game.title} on ${sys.name}…`);
  await sleep(250);
  openConsole(game, sys);
}

function cmdControls() {
  print('CHIP-8 KEYPAD → KEYBOARD', 'inv');
  print('  1 2 3 C      1 2 3 4\n  4 5 6 D  →   Q W E R\n  7 8 9 E      A S D F\n  A 0 B F      Z X C V');
  print('  Arrow keys also map to 5/7/8/9 (up/left/down/right).', 'dim');
  print('');
  print('EMULATED SYSTEMS (EmulatorJS defaults)', 'inv');
  print('  D-pad: arrow keys   A: X   B: Z   X: S   Y: A   L/R: Q/E\n  Start: Enter   Select: Shift   Gamepads work too.');
  print('  Open the emulator menu (bottom bar) to remap keys, save states or go fullscreen.', 'dim');
  print('');
  print('Exit any game with SHIFT+ESC or the [ X ] button.', 'dim');
}

function setTheme(name) {
  document.body.classList.remove(...THEMES.map((t) => 'theme-' + t));
  if (name !== 'green') document.body.classList.add('theme-' + name);
  localStorage.setItem('arcadeos.theme', name);
}

function cmdTheme(args) {
  if (!THEMES.includes(args[0])) return print(`usage: theme <${THEMES.join('|')}>`, 'warn');
  setTheme(args[0]);
  print(`Phosphor set to ${args[0]}.`);
}

function cmdCrt(args) {
  const on = args[0] ? args[0] === 'on' : !document.body.classList.contains('crt');
  document.body.classList.toggle('crt', on);
  localStorage.setItem('arcadeos.crt', on ? 'on' : 'off');
  print(`CRT effect ${on ? 'on' : 'off'}.`);
}

function cmdAbout() {
  print('ArcadeOS — a retro game console in your browser.');
  print('Built-in CHIP-8 VM. Other consoles are powered by EmulatorJS (emulatorjs.org) and libretro cores.', 'dim');
  print('Your games are stored only in this browser (IndexedDB). Nothing is uploaded.', 'dim');
  print('Only play ROMs you own or that are legally free to share.', 'dim');
}

// ---------------------------------------------------------------- console window

function openConsole(game, sys) {
  closeConsole(true);
  $('#console-title').textContent = `▶ ${game.title}  [${sys.name}]`;
  consoleWin.hidden = false;
  input.blur();

  if (sys.id === 'chip8') {
    const canvas = el('canvas', { width: 640, height: 320 });
    const fg = getComputedStyle(document.body).getPropertyValue('--fg').trim();
    const vm = new Chip8(canvas, { color: fg });
    const pad = el('div', { className: 'touchpad' });
    for (const [label, key] of [['←', 7], ['↑', 5], ['↓', 8], ['→', 9], ['●', 6]]) {
      const b = el('button', { type: 'button' }, label);
      b.addEventListener('pointerdown', () => vm.press(key, true));
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => vm.press(key, false));
      pad.append(b);
    }
    consoleBody.append(canvas, pad);
    game.data.arrayBuffer().then((buf) => { vm.load(new Uint8Array(buf)); vm.start(); });
    session = { stop: () => vm.stop() };
  } else {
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
  if (!silent) print('Game closed.', 'dim');
  input.focus();
}

$('#console-exit').addEventListener('click', () => closeConsole());
addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  if (e.data?.type === 'arcadeos:exit') closeConsole();
  if (e.data?.type === 'arcadeos:error') print(e.data.message, 'err');
});

// ---------------------------------------------------------------- input handling

async function run(line) {
  line = line.trim();
  print([el('span', { className: 'dim' }, $('#prompt').textContent + ' '), line]);

  if (pendingAnswer) {
    const resolve = pendingAnswer;
    pendingAnswer = null;
    $('#prompt').textContent = 'guest@arcadeos:~$';
    resolve(line);
    return;
  }
  if (!line) return;
  if (history[history.length - 1] !== line) history.push(line);
  history.splice(0, Math.max(0, history.length - 100));
  historyPos = history.length;
  localStorage.setItem('arcadeos.history', JSON.stringify(history));

  const [rawName, ...args] = line.split(/\s+/);
  const name = ALIASES[rawName.toLowerCase()] || rawName.toLowerCase();
  const cmd = COMMANDS[name];
  if (!cmd) {
    print(`${rawName}: command not found. Type `, 'err').append(link('help'), '.');
    return;
  }
  try { await cmd.run(args); } catch (e) { print('Error: ' + e.message, 'err'); console.error(e); }
}

function complete() {
  const value = input.value;
  const parts = value.split(/\s+/);
  let options;
  if (parts.length === 1) options = [...Object.keys(COMMANDS)];
  else if (parts[0] === 'load') options = SYSTEMS.map((s) => s.id);
  else if (parts[0] === 'theme') options = THEMES;
  else if (parts[0] === 'crt') options = ['on', 'off'];
  else return;
  const last = parts[parts.length - 1];
  const matches = options.filter((o) => o.startsWith(last));
  if (matches.length === 1) {
    parts[parts.length - 1] = matches[0];
    input.value = parts.join(' ') + ' ';
  } else if (matches.length > 1) {
    print(matches.join('   '), 'dim');
  }
}

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const v = input.value;
    input.value = '';
    run(v);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (historyPos > 0) input.value = history[--historyPos];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    historyPos = Math.min(history.length, historyPos + 1);
    input.value = history[historyPos] ?? '';
  } else if (e.key === 'Tab') {
    e.preventDefault();
    complete();
  } else if (e.key === 'l' && e.ctrlKey) {
    e.preventDefault();
    output.innerHTML = '';
  }
});

addEventListener('keydown', (e) => {
  if (session && e.key === 'Escape') { e.preventDefault(); closeConsole(); }
});

terminal.addEventListener('click', () => {
  if (!session && !getSelection().toString()) input.focus();
});

fileInput.addEventListener('change', () => {
  if (fileInput.files.length) installFiles([...fileInput.files], fileInput.dataset.system || undefined);
});

// Drag & drop ROMs anywhere on the page.
let dragDepth = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); if (++dragDepth === 1) $('#dropzone').hidden = false; });
addEventListener('dragleave', () => { if (--dragDepth === 0) $('#dropzone').hidden = true; });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#dropzone').hidden = true;
  if (e.dataTransfer.files.length) installFiles([...e.dataTransfer.files]);
});

setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString([], { hour12: false }); }, 1000);

// ---------------------------------------------------------------- boot

let booting = false;
async function boot() {
  if (booting) return;
  booting = true;
  closeConsole(true);
  output.innerHTML = '';
  let skip = false;
  const skipper = () => { skip = true; };
  addEventListener('keydown', skipper, { once: true });
  addEventListener('pointerdown', skipper, { once: true });
  const step = (ms) => (skip ? Promise.resolve() : sleep(ms));

  const lines = [
    ['ARCADE BIOS (C) 1986-2026  ROM v0.1', ''],
    ['CPU: 6502/Z80/68000/MIPS COMPATIBLE ........ OK', 'dim'],
    ['MEMORY TEST: 640K ........................... OK', 'dim'],
    [`DETECTING CONSOLES: ${SYSTEMS.length} FOUND ................. OK`, 'dim'],
    ['MOUNTING /library (IndexedDB) .............. OK', 'dim'],
    ['LOADING SHELL...', 'dim'],
  ];
  for (const [text, cls] of lines) { print(text, cls); await step(180); }
  await step(250);
  output.innerHTML = '';
  print(banner('ARCADE OS'), 'banner');
  print('');
  print('Welcome to ArcadeOS — retro consoles in your browser.');
  print(['Type ', link('help'), ' to see commands, ', link('catalog'), ' to get games, or ', link('ls'), ' to see your library.']);
  print('');
  removeEventListener('keydown', skipper);
  removeEventListener('pointerdown', skipper);
  booting = false;
  refreshStatus();
  input.focus();
}

setTheme(localStorage.getItem('arcadeos.theme') || 'green');
document.body.classList.toggle('crt', localStorage.getItem('arcadeos.crt') !== 'off');
boot();
