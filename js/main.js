import { Chip8 } from './chip8.js';
import { SYSTEMS, systemById } from './systems.js';
import { addGame, getGame, listGames, removeGame, updateGame } from './library.js';
import { openUpload, closeUpload, isUploadOpen } from './upload.js';
import { startUpdateChecks, maybeShowUpdate } from './update.js';
import { VERSION } from './version.js';

const $ = (sel) => document.querySelector(sel);
const output = $('#output');
const input = $('#cmd');
const terminal = $('#terminal');
const consoleWin = $('#console-window');
const consoleBody = $('#console-body');
const PROMPT = 'guest@arcadeos:~$';

const THEMES = ['green', 'amber', 'cyan', 'white'];
const history = JSON.parse(localStorage.getItem('arcadeos.history') || '[]');
let historyPos = history.length;
let pendingAnswer = null; // resolver while the shell is waiting for an answer
let session = null;       // the running game, if any
let catalogCache = null;

// ---------------------------------------------------------------- output helpers

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of [].concat(children)) if (c != null) node.append(c instanceof Node ? c : String(c));
  return node;
}

function print(content = '', cls = '') {
  const line = el('div', { className: 'line ' + cls }, content);
  output.append(line);
  scrollDown();
  return line;
}

const scrollDown = () => { terminal.scrollTop = terminal.scrollHeight; };

// Inline clickable text that runs a command as if it were typed.
function link(label, command = label) {
  const a = el('a', { className: 'cmd', href: '#', title: `Runs: ${command}` }, label);
  a.addEventListener('click', (e) => { e.preventDefault(); run(command); });
  return a;
}

// A bracketed button that runs a command.
function button(label, command, cls = '') {
  const b = el('button', { type: 'button', className: 'btn ' + cls, title: `Runs: ${command}` }, label);
  b.addEventListener('click', () => run(command));
  return b;
}

const pad = (s, n) => String(s).padEnd(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Ask a question. `choices` are [label, answer] pairs shown as buttons; typing works too.
function ask(question, choices = []) {
  const buttons = choices.map(([label, value]) => {
    const b = el('button', { type: 'button', className: 'btn' }, label);
    b.addEventListener('click', () => answer(value));
    return b;
  });
  print([question, ' ', ...buttons.flatMap((b) => [b, ' '])], 'warn');
  $('#prompt').textContent = 'answer>';
  input.focus();
  return new Promise((resolve) => { pendingAnswer = resolve; });
}

function answer(value) {
  if (!pendingAnswer) return;
  print([el('span', { className: 'dim' }, 'answer> '), value]);
  const resolve = pendingAnswer;
  pendingAnswer = null;
  $('#prompt').textContent = PROMPT;
  resolve(value);
}

function progressBar(line, label, frac) {
  const width = 24, filled = Math.round(frac * width);
  line.textContent = `${label} [${'#'.repeat(filled)}${'.'.repeat(width - filled)}] ${Math.round(frac * 100)}%`;
}

async function refreshStatus() {
  $('#status-games').textContent = plural((await listGames()).length, 'GAME').toUpperCase();
}

function heading(text) { print(text, 'inv'); }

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
  // games
  ls:       { group: 'GAMES', desc: 'show the games in your library', run: cmdLs },
  catalog:  { group: 'GAMES', desc: 'browse free games you can download', run: cmdCatalog },
  get:      { group: 'GAMES', args: '<number|all>', desc: 'download a free game, e.g. get 1', run: cmdGet },
  upload:   { group: 'GAMES', args: '[console]', desc: 'add your own game files (ROMs)', run: cmdUpload },
  play:     { group: 'GAMES', args: '<id|title>', desc: 'start a game, e.g. play 1', run: cmdPlay },
  rename:   { group: 'GAMES', args: '<id> [title]', desc: 'change a game\'s title', run: cmdRename },
  info:     { group: 'GAMES', args: '<id>', desc: 'show details about a game', run: cmdInfo },
  rm:       { group: 'GAMES', args: '<id>', desc: 'delete a game from your library', run: cmdRm },
  // help
  help:     { group: 'HELP', desc: 'show this list', run: cmdHelp },
  systems:  { group: 'HELP', desc: 'consoles you can play and their file types', run: cmdSystems },
  controls: { group: 'HELP', desc: 'which keys to press in games', run: cmdControls },
  about:    { group: 'HELP', desc: 'about ArcadeOS', run: cmdAbout },
  // look
  theme:    { group: 'SCREEN', args: '<' + THEMES.join('|') + '>', desc: 'change the screen color', run: cmdTheme },
  crt:      { group: 'SCREEN', args: '[on|off]', desc: 'turn the old-TV scanlines on or off', run: cmdCrt },
  clear:    { group: 'SCREEN', desc: 'clear the screen (or press Ctrl+L)', run: () => { output.innerHTML = ''; } },
  home:     { group: 'SCREEN', desc: 'show the welcome screen again', run: () => welcome(true) },
  reboot:   { group: 'SCREEN', desc: 'restart ArcadeOS', run: () => boot() },
};
const ALIASES = {
  '?': 'help', cls: 'clear', dir: 'ls', library: 'ls', list: 'ls', games: 'ls', mygames: 'ls',
  run: 'play', start: 'play', del: 'rm', delete: 'rm', remove: 'rm', download: 'get', store: 'catalog', shop: 'catalog',
  load: 'upload', install: 'upload', add: 'upload', import: 'upload', mv: 'rename', consoles: 'systems', keys: 'controls',
  color: 'theme', colour: 'theme', menu: 'home', welcome: 'home',
};

function cmdHelp() {
  heading('HOW TO USE ARCADEOS');
  print('Type a command and press Enter, click a menu button at the top, or click any [button] or underlined word.');
  for (const group of ['GAMES', 'HELP', 'SCREEN']) {
    print('');
    print(group, 'dim');
    for (const [name, c] of Object.entries(COMMANDS).filter(([, c]) => c.group === group)) {
      print(['  ', link(pad(name, 9), name), pad(c.args || '', 15), el('span', { className: 'dim' }, c.desc)]);
    }
  }
  print('');
  print('SHORTCUTS', 'dim');
  print('  F1–F8 menu buttons · TAB completes a command · ↑/↓ earlier commands · Shift+Esc leaves a game', 'dim');
}

function cmdSystems() {
  heading(`CONSOLES — ${SYSTEMS.length} supported`);
  print(`${pad('ID', 11)}${pad('CONSOLE', 32)}${pad('YEAR', 6)}GAME FILES`, 'dim');
  for (const s of SYSTEMS) {
    const files = s.ext.length ? s.ext.map((e) => '.' + e).join(' ') : '.zip (choose this console when uploading)';
    print([pad(s.id, 11), pad(s.name, 32), pad(s.year, 6), el('span', { className: 'dim' }, files)]);
  }
  print('');
  print('Zipped games (.zip / .7z) work too: choose the console in the upload window.', 'dim');
  print(['To add a game: ', button('⇪ UPLOAD GAME', 'upload', 'primary')]);
}

async function loadCatalog() {
  if (!catalogCache) {
    const res = await fetch('games/catalog.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    catalogCache = (await res.json()).games;
  }
  return catalogCache;
}

function card({ system, title, meta, desc, actions, onOpen }) {
  const t = el('div', { className: 'card-title' }, title);
  if (onOpen) { t.classList.add('clickable'); t.addEventListener('click', onOpen); }
  return el('div', { className: 'card' }, [
    el('div', { className: 'card-sys' }, system),
    t,
    meta && el('div', { className: 'card-meta dim' }, meta),
    desc && el('div', { className: 'card-desc dim' }, desc),
    el('div', { className: 'card-actions' }, actions),
  ]);
}

async function cmdCatalog() {
  let games;
  try { games = await loadCatalog(); } catch (e) { return print('Could not load the game catalog: ' + e.message, 'err'); }
  const installed = new Map((await listGames()).filter((g) => g.catalogId).map((g) => [g.catalogId, g.id]));
  heading(`FREE GAMES — ${plural(games.length, 'title')}, free to download and play`);
  const grid = el('div', { className: 'cards' });
  games.forEach((g, i) => {
    const have = installed.get(g.id);
    grid.append(card({
      system: systemById(g.system)?.name ?? g.system,
      title: g.title,
      meta: `by ${g.author} · ${g.license}`,
      desc: g.description,
      actions: have ? [button('▶ PLAY', `play ${have}`, 'primary'), el('span', { className: 'dim small' }, ' in your library')]
                    : [button('⇩ GET', `get ${i + 1}`, 'primary')],
    }));
  });
  print(grid);
  print(['Download everything: ', button('⇩ GET ALL', 'get all'), '   Have your own games? ', button('⇪ UPLOAD', 'upload')], 'dim');
}

async function cmdGet(args) {
  if (!args[0]) return print(['Which game? For example ', link('get 1'), '. See the list with ', link('catalog'), '.'], 'warn');
  let games;
  try { games = await loadCatalog(); } catch (e) { return print('Could not load the game catalog: ' + e.message, 'err'); }
  const picks = args[0] === 'all' ? games : [games[Number(args[0]) - 1] || games.find((g) => g.id === args[0])];
  const have = new Set((await listGames()).map((g) => g.catalogId));
  for (const g of picks) {
    if (!g) { print(`There is no game number "${args[0]}". Type catalog to see the list.`, 'err'); continue; }
    if (have.has(g.id)) { print(`${g.title} is already in your library.`, 'dim'); continue; }
    const line = print('');
    try {
      const data = await download(g.url, (f) => progressBar(line, `Downloading ${pad(g.title, 16)}`, f));
      const id = await addGame({ title: g.title, system: g.system, filename: g.url.split('/').pop(), data, source: 'catalog', catalogId: g.id });
      print([`✓ "${g.title}" added to your library. `, button('▶ PLAY', `play ${id}`, 'primary')]);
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

async function cmdUpload(args, files = []) {
  const forced = args[0] && systemById(args[0]);
  if (args[0] && !forced) return print([`I don't know a console called "${args[0]}". See `, link('systems'), ' for the list.'], 'err');
  print('Upload window opened: choose or drop your game files there.', 'dim');
  const installed = await openUpload(files, forced?.id);
  if (!installed.length) return print('Upload cancelled.', 'dim');
  for (const g of installed) {
    print([`✓ "${g.title}" (${g.system.name}) added to your library. `, button('▶ PLAY', `play ${g.id}`, 'primary')]);
  }
  refreshStatus();
}

async function cmdLs() {
  const games = await listGames();
  if (!games.length) {
    heading('MY GAMES — empty');
    print('You have no games yet. Get some free ones or upload your own:');
    print([button('⇩ FREE GAMES', 'catalog', 'primary'), ' ', button('⇪ UPLOAD GAME', 'upload', 'primary')]);
    return;
  }
  heading(`MY GAMES — ${plural(games.length, 'game')}`);
  const grid = el('div', { className: 'cards' });
  for (const g of games) {
    grid.append(card({
      system: systemById(g.system)?.name ?? g.system,
      title: g.title,
      meta: `#${g.id} · ${fmtSize(g.size)} · ${g.source === 'catalog' ? 'downloaded' : 'uploaded'}`,
      onOpen: () => run(`play ${g.id}`),
      actions: [button('▶ PLAY', `play ${g.id}`, 'primary'), button('RENAME', `rename ${g.id}`), button('DELETE', `rm ${g.id}`)],
    }));
  }
  print(grid);
  print(['Add more: ', button('⇩ FREE GAMES', 'catalog'), ' ', button('⇪ UPLOAD GAME', 'upload')], 'dim');
}

async function findGame(arg) {
  if (!arg) return null;
  const games = await listGames();
  const id = Number(arg.replace(/^#/, ''));
  const q = arg.toLowerCase();
  return games.find((g) => g.id === id)
    || games.find((g) => g.title.toLowerCase() === q)
    || games.find((g) => g.title.toLowerCase().startsWith(q))
    || games.find((g) => g.title.toLowerCase().includes(q));
}

async function needGame(args, verb) {
  const g = await findGame(args.join(' '));
  if (!g) {
    print(args.length ? `No game matches "${args.join(' ')}".` : `Which game? Give its number, e.g. ${verb} 1.`, 'warn');
    print(['See your games with ', link('ls'), '.'], 'dim');
  }
  return g;
}

async function cmdInfo(args) {
  const g = await needGame(args, 'info');
  if (!g) return;
  const sys = systemById(g.system);
  print([['TITLE    ', g.title], ['CONSOLE  ', sys?.name], ['FILE     ', g.filename], ['SIZE     ', fmtSize(g.size)],
    ['SOURCE   ', g.source === 'catalog' ? 'downloaded from catalog' : 'uploaded by you'],
    ['ADDED    ', new Date(g.added).toLocaleString()]].map((r) => r.join('')).join('\n'));
  print([button('▶ PLAY', `play ${g.id}`, 'primary'), ' ', button('RENAME', `rename ${g.id}`), ' ', button('DELETE', `rm ${g.id}`)]);
}

async function cmdRename(args) {
  const g = await needGame(args.slice(0, 1), 'rename');
  if (!g) return;
  let title = args.slice(1).join(' ');
  if (!title) title = await ask(`New title for "${g.title}"? Type it and press Enter (empty = cancel):`);
  if (!title.trim()) return print('Rename cancelled.', 'dim');
  await updateGame(g.id, { title: title.trim() });
  print(`✓ Renamed to "${title.trim()}".`);
}

async function cmdRm(args) {
  const g = await needGame(args, 'rm');
  if (!g) return;
  const a = await ask(`Delete "${g.title}" from your library?`, [['YES, DELETE', 'yes'], ['NO', 'no']]);
  if (a.toLowerCase().startsWith('y')) {
    await removeGame(g.id);
    print(`✓ Deleted "${g.title}".`);
    refreshStatus();
  } else print('Kept it.', 'dim');
}

async function cmdPlay(args) {
  const found = await needGame(args, 'play');
  if (!found) return;
  const game = await getGame(found.id);
  const sys = systemById(game.system);
  print(`Starting ${game.title} on ${sys.name}…`);
  await sleep(250);
  openConsole(game, sys);
}

const CHIP8_HELP = 'Move: arrow keys or W A S D · Action: Space · Exit: Esc or [ X ]';
const EMU_HELP = 'D-pad: arrow keys · A: Z · B: X · X: A · Y: S · L/R: Q/E · Start: Enter · Select: V · Exit: Shift+Esc or [ X ]';

function cmdControls() {
  heading('CHIP-8 GAMES');
  print('  ' + CHIP8_HELP);
  print('  Full keypad:  1 2 3 4 / Q W E R / A S D F / Z X C V', 'dim');
  print('');
  heading('ALL OTHER CONSOLES (default keys)');
  print('  ' + EMU_HELP);
  print('  Gamepads work too: plug one in and press a button.', 'dim');
  print('  The bar at the bottom of the game has the menu: change keys, save/load state, fullscreen.', 'dim');
}

function setTheme(name) {
  document.body.classList.remove(...THEMES.map((t) => 'theme-' + t));
  if (name !== 'green') document.body.classList.add('theme-' + name);
  localStorage.setItem('arcadeos.theme', name);
}

function cmdTheme(args) {
  let name = args[0];
  if (name === 'next') name = THEMES[(THEMES.indexOf(localStorage.getItem('arcadeos.theme') || 'green') + 1) % THEMES.length];
  if (!THEMES.includes(name)) return print(['Pick a color: ', ...THEMES.flatMap((t) => [button(t, `theme ${t}`), ' '])], 'warn');
  setTheme(name);
  print(`Screen color set to ${name}.`);
}

function cmdCrt(args) {
  const on = args[0] ? args[0] === 'on' : !document.body.classList.contains('crt');
  document.body.classList.toggle('crt', on);
  localStorage.setItem('arcadeos.crt', on ? 'on' : 'off');
  print(`Old-TV effect ${on ? 'on' : 'off'}.`);
}

function cmdAbout() {
  print('ArcadeOS — a retro game console in your browser.');
  print('CHIP-8 games run on a built-in emulator. Other consoles are powered by EmulatorJS (emulatorjs.org).', 'dim');
  print('Your games are stored only in this browser. Nothing is uploaded to a server.', 'dim');
  print('Only play games you own or that are free to share.', 'dim');
  print(`Build: ${VERSION}`, 'dim');
}

// ---------------------------------------------------------------- console window

function openConsole(game, sys) {
  closeConsole(true);
  $('#console-title').textContent = `▶ ${game.title}  ·  ${sys.name}`;
  consoleWin.hidden = false;
  input.blur();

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
  if (!silent) print(['Game closed. ', button('MY GAMES', 'ls')], 'dim');
  maybeShowUpdate(); // an update found mid-game waits until now
  input.focus();
}

$('#console-exit').addEventListener('click', () => closeConsole());
addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  if (e.data?.type === 'arcadeos:exit') closeConsole();
  if (e.data?.type === 'arcadeos:error') print(e.data.message, 'err');
});

// ---------------------------------------------------------------- input handling

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function suggest(word) {
  const names = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)];
  const best = names.map((n) => [n, distance(word, n)]).sort((x, y) => x[1] - y[1])[0];
  return best && best[1] <= 2 ? ALIASES[best[0]] || best[0] : null;
}

async function run(line) {
  line = line.trim();
  if (pendingAnswer) {
    // A typed line answers the question; a clicked command cancels it first.
    if (document.activeElement === input || !line) return answer(line);
    answer('');
  }
  if (isUploadOpen()) closeUpload();
  print([el('span', { className: 'dim' }, PROMPT + ' '), line]);
  if (!line) return;
  if (history[history.length - 1] !== line) history.push(line);
  history.splice(0, Math.max(0, history.length - 100));
  historyPos = history.length;
  localStorage.setItem('arcadeos.history', JSON.stringify(history));

  const [rawName, ...args] = line.split(/\s+/);
  const lower = rawName.toLowerCase();
  const name = ALIASES[lower] || lower;
  const cmd = COMMANDS[name];
  if (!cmd) {
    const guess = suggest(lower);
    print(guess
      ? [`"${rawName}" is not a command. Did you mean `, link(guess), '?']
      : [`"${rawName}" is not a command. Type `, link('help'), ' to see what you can do.'], 'err');
    return;
  }
  try { await cmd.run(args); } catch (e) { print('Something went wrong: ' + e.message, 'err'); console.error(e); }
}

function complete() {
  const parts = input.value.split(/\s+/);
  let options;
  if (parts.length === 1) options = Object.keys(COMMANDS);
  else if (parts[0] === 'upload') options = SYSTEMS.map((s) => s.id);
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

// Menu bar + function keys.
const menuKeys = {};
document.querySelectorAll('#menubar button').forEach((b) => {
  b.addEventListener('click', () => { if (started && !booting) run(b.dataset.cmd); });
  menuKeys[b.querySelector('kbd').textContent] = b.dataset.cmd;
});

addEventListener('keydown', (e) => {
  if (!started) return;
  if (e.key === 'Escape') {
    if (isUploadOpen()) { e.preventDefault(); closeUpload(); return; }
    if (session) { e.preventDefault(); closeConsole(); return; }
  }
  if (!session && !booting && menuKeys[e.key]) { e.preventDefault(); run(menuKeys[e.key]); }
});

terminal.addEventListener('click', (e) => {
  if (!session && !getSelection().toString() && !e.target.closest('button, a, input, select')) input.focus();
});

// Drag & drop files anywhere opens the upload window with them.
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (!hasFiles(e) || isUploadOpen()) return; e.preventDefault(); if (++dragDepth === 1) $('#dropzone').hidden = false; });
addEventListener('dragleave', () => { if (dragDepth && --dragDepth === 0) $('#dropzone').hidden = true; });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#dropzone').hidden = true;
  if (started && !booting && !isUploadOpen() && e.dataTransfer.files.length && !session) cmdUpload([], [...e.dataTransfer.files]);
});

setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString([], { hour12: false }); }, 1000);

// ---------------------------------------------------------------- boot

async function welcome(clear) {
  if (clear) output.innerHTML = '';
  print(banner('ARCADE OS'), 'banner');
  print('');
  print('Welcome! ArcadeOS plays retro console games right in your browser.');
  print('');
  heading('QUICK START');
  const steps = el('div', { className: 'steps' }, [
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '1'), button('⇩ GET FREE GAMES', 'catalog', 'primary'), el('span', { className: 'dim' }, 'Download games that are ready to play.')]),
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '2'), button('⇪ UPLOAD YOUR GAME', 'upload', 'primary'), el('span', { className: 'dim' }, 'Add your own game files (ROMs) from your computer.')]),
    el('div', { className: 'step' }, [el('span', { className: 'num' }, '3'), button('▶ MY GAMES', 'ls', 'primary'), el('span', { className: 'dim' }, 'Pick a game and press PLAY.')]),
  ]);
  print(steps);
  print('');
  print(['New to terminals? Just click the buttons. Prefer typing? Type ', link('help'), ' and press Enter.'], 'dim');
  print('');
}

let booting = false;
async function boot() {
  if (booting) return;
  booting = true;
  closeConsole(true);
  output.innerHTML = '';
  const promptArea = [$('#prompt-line'), $('#hint')];
  promptArea.forEach((n) => { n.style.visibility = 'hidden'; });
  let skip = false;
  const skipper = () => { skip = true; };
  addEventListener('keydown', skipper);
  addEventListener('pointerdown', skipper);
  const step = (ms) => (skip ? Promise.resolve() : sleep(ms));
  const ok = (label, value) => print([pad(label, 10), pad(value, 42), el('span', { className: 'ok' }, 'OK')]);

  print('ARCADE BIOS (C) 1986-2026   ROM v0.2', 'inv');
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
  print(`DETECTING CONSOLES...`, 'dim');
  const names = SYSTEMS.map((s) => s.id.toUpperCase());
  for (let i = 0; i < names.length; i += 6) {
    print(names.slice(i, i + 6).map((n) => pad('✓ ' + n, 13)).join(''), 'dim');
    await step(90);
  }
  print(`${SYSTEMS.length} CONSOLES READY`);
  print('');

  const bar = print('');
  for (let i = 0; i <= 20; i++) {
    bar.textContent = `LOADING SHELL [${'#'.repeat(i)}${'.'.repeat(20 - i)}]`;
    await step(30);
  }
  await step(300);
  removeEventListener('keydown', skipper);
  removeEventListener('pointerdown', skipper);
  await welcome(true);
  promptArea.forEach((n) => { n.style.visibility = ''; });
  booting = false;
  refreshStatus();
  input.focus();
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
  $('#start-logo').textContent = banner('ARCADE OS');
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
startUpdateChecks({ isBusy: () => !!session || isUploadOpen() });
