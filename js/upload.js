// The "Upload games" dialog: pick or drop ROM files, check the title and console, then install.
import { SYSTEMS, systemById, detectSystem } from './systems.js';
import { addGame } from './library.js';

const modal = document.getElementById('upload-modal');
const list = document.getElementById('upload-list');
const drop = document.getElementById('upload-drop');
const installBtn = document.getElementById('upload-install');
const fileInput = document.getElementById('file-input');

let rows = [];         // { file, title, system, detected }
let defaultSystem = '';
let finish = null;     // resolves the promise returned by openUpload

const fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
const niceTitle = (name) => name.replace(/\.[^.]+$/, '').replace(/[_.]+/g, ' ').replace(/\s*[([].*?[)\]]\s*/g, ' ').trim() || name;

export const isUploadOpen = () => !modal.hidden;

// Opens the dialog. Resolves with the list of installed games ([] if cancelled).
export function openUpload(files = [], system = '') {
  defaultSystem = system;
  rows = [];
  addFiles(files);
  modal.hidden = false;
  (rows.length ? installBtn : document.getElementById('upload-browse')).focus();
  return new Promise((resolve) => { finish = resolve; });
}

export function closeUpload(result = []) {
  if (modal.hidden) return;
  modal.hidden = true;
  rows = [];
  list.innerHTML = '';
  finish?.(result);
  finish = null;
}

export function addFiles(files) {
  for (const file of files) {
    const detected = detectSystem(file.name);
    rows.push({ file, title: niceTitle(file.name), system: defaultSystem || detected?.id || '', detected: !!detected && !defaultSystem });
  }
  render();
}

function render() {
  list.innerHTML = '';
  drop.classList.toggle('compact', rows.length > 0);
  rows.forEach((row, i) => {
    const title = Object.assign(document.createElement('input'), { type: 'text', value: row.title, maxLength: 60 });
    title.addEventListener('input', () => { row.title = title.value; });

    const select = document.createElement('select');
    select.append(new Option('— choose a console —', ''));
    for (const s of SYSTEMS) select.append(new Option(`${s.name} (${s.year})`, s.id));
    select.value = row.system;
    select.addEventListener('change', () => { row.system = select.value; row.detected = false; render(); });

    const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Remove', title: 'Remove from list' });
    remove.addEventListener('click', () => { rows.splice(i, 1); render(); });

    const note = document.createElement('span');
    note.className = 'small ' + (row.system ? 'dim' : 'warn');
    note.textContent = !row.system ? '⚠ Pick the console this game is for' : row.detected ? '✓ detected from file type' : '';

    const div = document.createElement('div');
    div.className = 'upload-row' + (row.system ? '' : ' needs-system');
    div.append(
      Object.assign(document.createElement('div'), { className: 'file', textContent: `${row.file.name} · ${fmtSize(row.file.size)}` }),
      labelled('Title', title),
      labelled('Console', select, note),
      remove,
    );
    list.append(div);
  });

  const ready = rows.length > 0 && rows.every((r) => r.system);
  installBtn.disabled = !ready;
  installBtn.textContent = rows.length > 1 ? `Install ${rows.length} games` : 'Install game';
}

function labelled(text, ...controls) {
  const label = document.createElement('label');
  label.append(Object.assign(document.createElement('span'), { className: 'label', textContent: text }), ...controls);
  return label;
}

async function install() {
  installBtn.disabled = true;
  const installed = [];
  for (const row of rows) {
    const title = row.title.trim() || niceTitle(row.file.name);
    const id = await addGame({ title, system: row.system, filename: row.file.name, data: row.file, source: 'upload' });
    installed.push({ id, title, system: systemById(row.system) });
  }
  closeUpload(installed);
}

document.getElementById('upload-browse').addEventListener('click', () => {
  fileInput.value = '';
  fileInput.click();
});
fileInput.addEventListener('change', () => { if (isUploadOpen()) addFiles([...fileInput.files]); });
installBtn.addEventListener('click', install);
modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeUpload()));
modal.addEventListener('click', (e) => { if (e.target === modal) closeUpload(); });

for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  e.stopPropagation();
  drop.classList.remove('over');
  addFiles([...e.dataTransfer.files]);
});
