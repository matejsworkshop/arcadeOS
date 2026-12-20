# ArcadeOS

A retro game console emulator in your browser, driven from a green-screen command terminal.
It's a static site with no build step, made to be hosted on GitHub Pages.

## Features

- **Terminal shell**: a CRT look with scanlines and glow, a boot sequence, command history, TAB completion and clickable output.
- **24 systems**: NES, SNES, N64, DS, Game Boy / Color / Advance, PlayStation, Genesis, Master System,
  Game Gear, Sega CD, 32X, Atari 2600 / 7800 / Lynx, PC Engine, Virtual Boy, Neo Geo Pocket, WonderSwan,
  ColecoVision, Commodore 64, Arcade (FinalBurn Neo) and CHIP-8.
- **Game library**: games are saved in the browser (IndexedDB), so they're still there after a reload.
  Download them from the catalog with `get`, or add your own ROM files with `load` or by dragging them onto the page.
- **Built-in CHIP-8 VM** with two original games (*Squash*, *Meteor Dodge*), so you can play right away.
- **Themes**: `theme green|amber|cyan|white`. Turn the CRT effect on or off with `crt`.

Every system except CHIP-8 is emulated by [EmulatorJS](https://emulatorjs.org) (libretro cores),
which is loaded from its CDN the first time you play.

## Commands

| Command | What it does |
|---|---|
| `help` | List all commands |
| `systems` | Supported consoles and file types |
| `catalog` / `get <n\|all>` | Browse games and download them into your library |
| `load [system]` | Install ROM files from your computer |
| `ls` / `play <id\|title>` / `rm <id>` / `info <id>` | Manage and play your library |
| `controls` | Keyboard mappings |
| `theme`, `crt`, `clear`, `about`, `reboot` | Change the look, clear the screen, restart |

Exit a running game with **Shift+Esc** or the `[ X ]` button.

## Run locally

ES modules and `fetch` need a web server, so opening `index.html` as a file won't work:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy to GitHub Pages

Go to **Settings → Pages**, set **Source: Deploy from a branch**, and pick the branch and the `/ (root)` folder.

## Adding games to the catalog

Put the ROM under `roms/<system>/` and add an entry to `games/catalog.json`.
**Only add games you have the right to distribute**: your own work, public domain, or freely licensed homebrew.
Commercial ROMs must not be hosted here. Users can load their own copies locally with `load`.

The CHIP-8 games are written in assembly in `roms/chip8/src/`. Rebuild them with:

```bash
python3 tools/chip8asm.py roms/chip8/src/squash.asm roms/chip8/squash.ch8
```

## Layout

```
index.html        terminal UI
player.html       EmulatorJS host (opened in an iframe per game)
css/style.css     CRT theme
js/main.js        shell, commands, console window
js/chip8.js       CHIP-8 interpreter
js/systems.js     supported consoles
js/library.js     IndexedDB game storage
games/catalog.json
roms/
```
