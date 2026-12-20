// The game library: ROMs saved in the browser (IndexedDB), so they survive page reloads.
const DB_NAME = 'arcadeos';
const STORE = 'games';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}

// game: { title, system, filename, data: Blob, source, catalogId? }
export const addGame = (game) => tx('readwrite', (s) => s.add({ ...game, size: game.data.size, added: Date.now() }));
export const getGame = (id) => tx('readonly', (s) => s.get(id));
export const removeGame = (id) => tx('readwrite', (s) => s.delete(id));

export async function listGames() {
  const all = (await tx('readonly', (s) => s.getAll())) || [];
  return all.sort((a, b) => a.added - b.added);
}

export async function updateGame(id, changes) {
  const game = await getGame(id);
  if (!game) throw new Error('Game not found');
  await tx('readwrite', (s) => s.put({ ...game, ...changes }));
}
