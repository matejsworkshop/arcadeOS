# ArcadeOS

A retro game console emulator in your browser, driven from a green-screen command terminal.
It's a static site with no build step, made to be hosted on GitHub Pages.

## Features

- **Title screen and boot sequence**: a *Press Start* screen greets you. Starting plays a chiptune chime and a CRT
  switch-on effect, then a BIOS-style boot (memory test, console detection) that any key skips.
- **Terminal shell, but easy to use**: a CRT look with scanlines and glow. A menu bar (F1–F8), a quick-start screen
  and clickable buttons mean you never have to type, but every button runs a real command, so typing works too.
  Mistyped commands get a "did you mean…?" suggestion.
- **24 systems**: NES, SNES, N64, DS, Game Boy / Color / Advance, PlayStation, Genesis, Master System,
  Game Gear, Sega CD, 32X, Atari 2600 / 7800 / Lynx, PC Engine, Virtual Boy, Neo Geo Pocket, WonderSwan,
  ColecoVision, Commodore 64, Arcade (FinalBurn Neo) and CHIP-8.
- **Game library**: games are saved in the browser (IndexedDB), so they're still there after a reload.
  Download free games from the catalog, or **upload your own** with the *Upload Game* button (F4) or by dragging files
  onto the page. The upload window detects the console from the file type, lets you set the title, and asks you to
  pick a console when it can't tell (e.g. .zip files). Games are shown as cards with Play / Rename / Delete.
- **Built-in CHIP-8 VM** with two original games (*Squash*, *Meteor Dodge*), so you can play right away.
- **Themes**: `theme green|amber|cyan|white`. Turn the CRT effect on or off with `crt`.

Every system except CHIP-8 is emulated by [EmulatorJS](https://emulatorjs.org) (libretro cores),
which is loaded from its CDN the first time you play.

## Commands

| Command | What it does |
|---|---|
| `help` | List all commands |
| `systems` | Supported consoles and file types |
| `ls` | My games (F2) |
| `catalog` / `get <n\|all>` | Browse and download free games (F3) |
| `upload [console]` | Open the upload window for your own game files (F4) |
| `play <id\|title>` / `rename <id> [title]` / `rm <id>` / `info <id>` | Play and manage games |
| `systems` / `controls` | Supported consoles (F6) / keyboard controls (F7) |
| `theme`, `crt`, `clear`, `home`, `about`, `reboot` | Screen color (F8), scanlines, clear, welcome screen, restart |

Exit a running game with **Shift+Esc** or the `[ X ]` button.

## Run locally

ES modules and `fetch` need a web server, so opening `index.html` as a file won't work:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy to GitHub Pages

1. Go to **Settings → Pages** and set **Source: GitHub Actions**.
2. Push to `main`, or run **Deploy to GitHub Pages** from the **Actions** tab.

The workflow (`.github/workflows/pages.yml`) stamps every deploy with a new version:

- `version.json` and `js/version.js` get the new version.
- Every CSS/JS link gets `?v=<version>`, so browsers download the new files instead of reusing old cached ones.

Pages that are already open, or that a browser loaded from its cache, check `version.json` at startup,
every 5 minutes, and whenever the tab is shown again. If the server has a newer version, a popup offers a
hard refresh. It waits until any running game is closed. In the repo itself the version is `dev`,
which turns the check off when running locally.

## Adding games to the catalog

Put the ROM under `roms/<system>/` and add an entry to `games/catalog.json`.
**Only add games you have the right to distribute**: your own work, public domain, or freely licensed homebrew.
Commercial ROMs must not be hosted here. Users can upload their own copies, which stay in their browser.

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
js/upload.js      upload dialog
js/update.js      "new version available" popup
js/version.js     version stamp (set by the deploy workflow)
version.json      version stamp the update check compares against
games/catalog.json
roms/
```
