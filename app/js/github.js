// github.js — vault リポジトリ（別リポ）への唯一の書込チャネル（flow/inbox/ 配下のみ）。
// PAT は端末の localStorage にのみ保存する（コミットしない・サーバーに送らない）。

const CONFIG_KEY = 'thin-engine.config';

export function getConfig() {
  const raw = localStorage.getItem(CONFIG_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

export function isConfigured() {
  const cfg = getConfig();
  return !!(cfg && cfg.pat && cfg.owner && cfg.repo);
}

function apiBase(cfg) {
  return `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;
}

async function api(cfg, path, opts = {}) {
  const res = await fetch(`${apiBase(cfg)}${path}`, {
    ...opts,
    headers: {
      Authorization: `token ${cfg.pat}`,
      Accept: 'application/vnd.github+json',
      ...(opts.headers || {}),
    },
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text().catch(() => '');
    throw new Error(`GitHub API ${res.status}: ${text}`);
  }
  return res;
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// 1件=1md を flow/inbox/ に作成（create-only。既存なら sha 未指定なので衝突時は409→呼び出し側でファイル名リトライ）
export async function createInboxFile(cfg, filename, content, message) {
  const path = `flow/inbox/${filename}`;
  const res = await api(cfg, `/contents/${encodeURIComponent(path)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: message || `capture: ${filename}`,
      content: utf8ToBase64(content),
      branch: cfg.branch || 'main',
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`create failed ${res.status}: ${text}`);
  }
  return res.json();
}

// 既存ファイルの更新（raw の編集のみに使用。sha 必須）
export async function updateInboxFile(cfg, filename, content, sha, message) {
  const path = `flow/inbox/${filename}`;
  const res = await api(cfg, `/contents/${encodeURIComponent(path)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: message || `edit: ${filename}`,
      content: utf8ToBase64(content),
      sha,
      branch: cfg.branch || 'main',
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`update failed ${res.status}: ${text}`);
  }
  return res.json();
}

export async function listInboxDir(cfg) {
  const res = await api(cfg, `/contents/flow/inbox?ref=${cfg.branch || 'main'}`);
  if (res.status === 404) return [];
  const json = await res.json();
  return Array.isArray(json) ? json.filter((f) => f.type === 'file' && f.name.endsWith('.md')) : [];
}

export async function getInboxFile(cfg, filename) {
  const path = `flow/inbox/${filename}`;
  const res = await api(cfg, `/contents/${encodeURIComponent(path)}?ref=${cfg.branch || 'main'}`);
  if (res.status === 404) return null;
  const json = await res.json();
  return { content: base64ToUtf8(json.content), sha: json.sha, name: json.name };
}
