// db.js — IndexedDB wrapper. 1つのストア "queue" のみ:
// 圏外投入・オンライン投入とも一旦ここに積み、GitHub へ push できたら synced:true にする。
// 差し引き: サーバー/バックエンドDBを増やさず、端末内キューだけで完結させる。

const DB_NAME = 'thin-engine';
const DB_VERSION = 1;
const STORE = 'queue';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'localId' });
        store.createIndex('synced', 'synced');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const result = fn(store);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
  });
}

export async function queueAdd(item) {
  // item: { localId, path, content, createdAt, synced: false }
  return withStore('readwrite', (store) => {
    store.put(item);
    return item;
  });
}

export async function queueUpdate(localId, patch) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const getReq = store.get(localId);
    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (!existing) return resolve(null);
      const updated = { ...existing, ...patch };
      store.put(updated);
      resolve(updated);
    };
    getReq.onerror = () => reject(getReq.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function queueAll() {
  return withStore('readonly', (store) => {
    return new Promise((resolve, reject) => {
      const items = [];
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          items.push(cursor.value);
          cursor.continue();
        } else {
          resolve(items);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }).then((p) => p); // unwrap nested promise from withStore
}

export async function queuePending() {
  const all = await queueAll();
  return all.filter((i) => !i.synced);
}

export async function queueRemove(localId) {
  return withStore('readwrite', (store) => {
    store.delete(localId);
  });
}
