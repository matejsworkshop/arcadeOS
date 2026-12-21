# arcadeOS

A retro game console emulator in your browser, styled like a green-screen terminal and run entirely with buttons.
It's a static site with no build step, made to be hosted on GitHub Pages.

## Features

- **Terminal look, button navigation**: a green-screen CRT style with scanlines and glow, but no typing.
  A menu bar opens each screen (Home, My Games, Free Games, Upload Game, Consoles, Controls, Settings, Help),
  and keys F1–F9 work as shortcuts. Messages appear in a status line at the bottom.
- **Title screen and boot sequence**: a *Press Start* screen greets you. Starting plays a chiptune chime and a CRT
  switch-on effect, then a BIOS-style boot (memory test, console detection) that any key skips.
- **24 systems**: NES, SNES, N64, DS, Game Boy / Color / Advance, PlayStation, Genesis, Master System,
  Game Gear, Sega CD, 32X, Atari 2600 / 7800 / Lynx, PC Engine, Virtual Boy, Neo Geo Pocket, WonderSwan,
  ColecoVision, Commodore 64, Arcade (FinalBurn Neo) and CHIP-8.
- **Game library**: games are saved in the browser (IndexedDB), so they're still there after a reload.
  Download free games, or **upload your own** with *Upload Game* or by dragging files onto the page. The upload
  window detects the console from the file type, lets you set the title, and asks you to pick a console when it
  can't tell (e.g. .zip files). Each game card has Play / Rename / Delete, and My Games can filter by console.
  Home shows the games you played most recently.
- **Built-in CHIP-8 VM** with two original games (*Squash*, *Meteor Dodge*), so you can play right away.
- **Settings**: screen color (green, amber, cyan, white), the old-TV effect, and restart.

Every system except CHIP-8 is emulated by [EmulatorJS](https://emulatorjs.org) (libretro cores),
which is loaded from its CDN the first time you play. Exit a game with **[ X ] EXIT**, **Esc** (CHIP-8)
or **Shift+Esc** (other consoles).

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
index.html        page layout
player.html       EmulatorJS host (opened in an iframe per game)
css/style.css     CRT theme
js/main.js        screens, menu, boot sequence, console window
js/chip8.js       CHIP-8 interpreter
js/systems.js     supported consoles
js/library.js     IndexedDB game storage
js/upload.js      upload dialog
js/dialog.js      rename / delete dialogs
js/update.js      "new version available" popup
js/version.js     version stamp (set by the deploy workflow)
version.json      version stamp the update check compares against
games/catalog.json
roms/
```
