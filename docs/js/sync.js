// sync.js — IndexedDB キューを GitHub へ流す。オンライン復帰時・アプリ起動時に呼ぶ。
import { queuePending, queueUpdate } from './db.js';
import { getConfig, createInboxFile } from './github.js';

export async function flushQueue(onProgress) {
  const cfg = getConfig();
  if (!cfg || !cfg.pat) return { synced: 0, failed: 0 };
  if (!navigator.onLine) return { synced: 0, failed: 0 };

  const pending = await queuePending();
  let synced = 0;
  let failed = 0;
  for (const item of pending) {
    try {
      await createInboxFile(cfg, item.filename, item.content, `capture: ${item.filename}`);
      await queueUpdate(item.localId, { synced: true, syncedAt: new Date().toISOString() });
      synced += 1;
      if (onProgress) onProgress({ item, ok: true });
    } catch (err) {
      failed += 1;
      if (onProgress) onProgress({ item, ok: false, error: err });
    }
  }
  return { synced, failed };
}

export function watchOnline(callback) {
  window.addEventListener('online', callback);
}
