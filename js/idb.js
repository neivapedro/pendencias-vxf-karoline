// Armazenamento local persistente (IndexedDB): fila de alterações feitas sem internet e
// cópia dos dados para abrir o app offline. Se o aparelho não deixar usar IndexedDB
// (ex.: navegação privada), cai para o localStorage.
const DB = 'gp-offline', STORE = 'kv';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('IndexedDB bloqueado'));
    } catch (e) { reject(e); }
  });
  return dbp;
}

const lsKey = (k) => 'gp-idb:' + k;

export async function idbGet(key) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const rq = db.transaction(STORE).objectStore(STORE).get(key);
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => reject(rq.error);
    });
  } catch {
    try { const v = localStorage.getItem(lsKey(key)); return v ? JSON.parse(v) : undefined; } catch { return undefined; }
  }
}

export async function idbSet(key, value) {
  try {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    try { localStorage.setItem(lsKey(key), JSON.stringify(value)); } catch (e) { console.warn('Não foi possível guardar no aparelho', e); }
  }
}

export async function idbDel(key) {
  try {
    const db = await open();
    await new Promise((resolve) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = tx.onerror = () => resolve(); });
  } catch { try { localStorage.removeItem(lsKey(key)); } catch {} }
}
