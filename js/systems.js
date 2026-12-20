// Supported consoles. `core` is the EmulatorJS system id; 'chip8' runs on the built-in VM.
export const SYSTEMS = [
  { id: 'chip8',     name: 'CHIP-8 Virtual Machine',   year: 1977, core: 'chip8',     ext: ['ch8', 'c8'] },
  { id: 'arcade',    name: 'Arcade (FinalBurn Neo)',   year: 1980, core: 'arcade',    ext: [] },
  { id: 'coleco',    name: 'ColecoVision',             year: 1982, core: 'coleco',    ext: ['col'] },
  { id: 'c64',       name: 'Commodore 64',             year: 1982, core: 'c64',       ext: ['d64', 't64', 'prg', 'crt'] },
  { id: 'atari2600', name: 'Atari 2600',               year: 1977, core: 'atari2600', ext: ['a26'] },
  { id: 'atari7800', name: 'Atari 7800',               year: 1986, core: 'atari7800', ext: ['a78'] },
  { id: 'nes',       name: 'Nintendo Entertainment System', year: 1983, core: 'nes',  ext: ['nes', 'fds', 'unf', 'unif'] },
  { id: 'sms',       name: 'Sega Master System',       year: 1985, core: 'segaMS',    ext: ['sms'] },
  { id: 'pce',       name: 'PC Engine / TurboGrafx-16', year: 1987, core: 'pce',      ext: ['pce'] },
  { id: 'genesis',   name: 'Sega Genesis / Mega Drive', year: 1988, core: 'segaMD',   ext: ['md', 'gen', 'smd'] },
  { id: 'sega32x',   name: 'Sega 32X',                 year: 1994, core: 'sega32x',   ext: ['32x'] },
  { id: 'segacd',    name: 'Sega CD / Mega-CD',        year: 1991, core: 'segaCD',    ext: [] },
  { id: 'gb',        name: 'Game Boy',                 year: 1989, core: 'gb',        ext: ['gb'] },
  { id: 'lynx',      name: 'Atari Lynx',               year: 1989, core: 'lynx',      ext: ['lnx'] },
  { id: 'gg',        name: 'Sega Game Gear',           year: 1990, core: 'segaGG',    ext: ['gg'] },
  { id: 'snes',      name: 'Super Nintendo',           year: 1990, core: 'snes',      ext: ['smc', 'sfc', 'fig', 'swc'] },
  { id: 'psx',       name: 'Sony PlayStation',         year: 1994, core: 'psx',       ext: ['cue', 'chd', 'pbp'] },
  { id: 'vb',        name: 'Virtual Boy',              year: 1995, core: 'vb',        ext: ['vb', 'vboy'] },
  { id: 'n64',       name: 'Nintendo 64',              year: 1996, core: 'n64',       ext: ['n64', 'z64', 'v64'] },
  { id: 'gbc',       name: 'Game Boy Color',           year: 1998, core: 'gbc',       ext: ['gbc'] },
  { id: 'ngp',       name: 'Neo Geo Pocket (Color)',   year: 1998, core: 'ngp',       ext: ['ngp', 'ngc'] },
  { id: 'ws',        name: 'WonderSwan (Color)',       year: 1999, core: 'ws',        ext: ['ws', 'wsc'] },
  { id: 'gba',       name: 'Game Boy Advance',         year: 2001, core: 'gba',       ext: ['gba'] },
  { id: 'nds',       name: 'Nintendo DS',              year: 2004, core: 'nds',       ext: ['nds'] },
].sort((a, b) => a.year - b.year);

export const systemById = (id) => SYSTEMS.find((s) => s.id === id?.toLowerCase());

// Systems with no extensions (arcade, segacd) share file types with others: install them with `load <id>`.
// Guess the console from a file name. Returns undefined for ambiguous files (.zip, .bin, .iso...).
export function detectSystem(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  return SYSTEMS.find((s) => s.ext.includes(ext));
}
