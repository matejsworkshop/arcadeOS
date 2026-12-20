// Update notifier. Each deploy stamps a new VERSION into js/version.js and version.json
// (see .github/workflows/pages.yml). If the version on the server is different from the one this page
// was loaded with, the browser is running an old cached copy, so we offer a hard refresh.
import { VERSION } from './version.js';

const CHECK_EVERY_MS = 5 * 60 * 1000;
const DISMISSED_KEY = 'arcadeos.update.dismissed';
const RELOADED_KEY = 'arcadeos.update.reloadedFor';

let latest = null;
let isBusy = () => false;
let shown = false;

export function startUpdateChecks(options = {}) {
  if (VERSION === 'dev') return; // local copy: nothing to compare against
  isBusy = options.isBusy || isBusy;
  cleanUrl();
  check();
  setInterval(check, CHECK_EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

// Call when something that blocked the popup (like a running game) has finished.
export function maybeShowUpdate() {
  if (latest && latest !== VERSION && !shown && !isBusy() && sessionStorage.getItem(DISMISSED_KEY) !== latest) show();
}

async function check() {
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    latest = String((await res.json()).version);
    maybeShowUpdate();
  } catch { /* offline: try again later */ }
}

function show() {
  shown = true;
  const triedAlready = sessionStorage.getItem(RELOADED_KEY) === latest;
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'update-modal';
  modal.setAttribute('role', 'alertdialog');
  modal.setAttribute('aria-labelledby', 'update-title');
  modal.innerHTML = `
    <div class="modal-box update-box">
      <div class="modal-title"><span id="update-title">⟳ UPDATE AVAILABLE</span></div>
      <div class="modal-body">
        <p>A new version of ArcadeOS is out, but your browser is still running an older saved copy.
           Reload to get the latest version. Things may not work properly until you do.</p>
        <p class="dim small">Your games and settings are kept. Version ${VERSION} → ${latest}</p>
        ${triedAlready ? `<p class="warn small">Still seeing this after reloading? Press Ctrl+Shift+R
           (Cmd+Shift+R on a Mac) to force a full refresh, or wait a minute while the update finishes rolling out.</p>` : ''}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" data-later>Later</button>
        <button type="button" class="btn primary" data-reload>⟳ Reload now</button>
      </div>
    </div>`;
  document.getElementById('screen').append(modal);

  const reloadBtn = modal.querySelector('[data-reload]');
  reloadBtn.focus();
  reloadBtn.addEventListener('click', () => {
    reloadBtn.disabled = true;
    reloadBtn.textContent = 'Reloading…';
    hardReload(latest);
  });
  modal.querySelector('[data-later]').addEventListener('click', () => {
    sessionStorage.setItem(DISMISSED_KEY, latest); // don't ask again for this version in this tab
    modal.remove();
    shown = false;
  });
}

// A plain reload() may come back from the browser cache. Instead, re-download every file this page
// uses with cache: 'reload' (which overwrites the cached copies), then open the page at a new URL
// so the HTML itself can't come from the cache either.
async function hardReload(version) {
  sessionStorage.setItem(RELOADED_KEY, version);
  const files = new Set(['./', 'index.html', 'player.html', 'version.json']);
  for (const entry of performance.getEntriesByType('resource')) {
    if (new URL(entry.name).origin === location.origin) files.add(entry.name);
  }
  await Promise.all([...files].map((url) => fetch(url, { cache: 'reload' }).catch(() => {})));
  if ('caches' in window) {
    for (const key of await caches.keys()) await caches.delete(key);
  }
  const url = new URL(location.href);
  url.searchParams.set('v', version);
  location.replace(url);
}

// Remove the ?v=… added by hardReload so the address bar stays clean.
function cleanUrl() {
  const url = new URL(location.href);
  if (!url.searchParams.has('v')) return;
  url.searchParams.delete('v');
  history.replaceState(null, '', url);
}
