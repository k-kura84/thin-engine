// capture.js — 投入面（面1）。fire-first：保存後に確認を出さない。軽いレシートのみ。
// 圏外でも queueAdd で必ずローカルに着地し、後で sync.js が GitHub へ流す。

import { queueAdd, queueAll, queueUpdate } from './db.js';
import { buildCaptureMd, buildFilename, nowIso } from './capturemd.js';
import { flushQueue } from './sync.js';
import { getConfig, isConfigured, listInboxDir, getInboxFile, updateInboxFile } from './github.js';
import { parseFrontmatter } from './capturemd.js';

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function renderCapture(root) {
  root.innerHTML = `
    <div class="view">
      <h1>投入</h1>
      ${isConfigured() ? '' : '<p class="warn">未設定です。まず設定タブで PAT を保存してください。</p>'}
      <div class="segment">
        <button class="seg-btn active" data-kind="text">テキスト</button>
        <button class="seg-btn" data-kind="url">URL</button>
      </div>
      <textarea id="cap-text" placeholder="放り込む（テキスト or URL）" rows="5"></textarea>
      <label>種別ヒント（任意）
        <select id="cap-kindhint">
          <option value="">（指定なし）</option>
          <option value="task">タスク</option>
          <option value="seed">種</option>
          <option value="question">問い</option>
          <option value="reflection">内省</option>
          <option value="memo">メモ</option>
        </select>
      </label>
      <label>メモ（任意・弱い分類ヒント）
        <input id="cap-memo" placeholder="ひとこと" />
      </label>
      <label>タグ（任意・カンマ区切り）
        <input id="cap-tags" placeholder="tag1, tag2" />
      </label>
      <button id="cap-fire" class="fire">放る</button>
      <p id="cap-receipt" class="receipt"></p>
      <hr/>
      <h2>投入リスト（raw）</h2>
      <div id="cap-list" class="list"></div>
    </div>
  `;

  let kind = 'text';
  root.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      kind = btn.dataset.kind;
    });
  });

  root.querySelector('#cap-fire').addEventListener('click', async () => {
    const raw = root.querySelector('#cap-text').value.trim();
    if (!raw) return;
    const memo = root.querySelector('#cap-memo').value.trim();
    const tags = root
      .querySelector('#cap-tags')
      .value.split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const kindHint = root.querySelector('#cap-kindhint').value;
    const isUrl = kind === 'url' || /^https?:\/\//.test(raw);
    const entry = isUrl
      ? { source: 'url', url: raw, memo, tags, captured: nowIso() }
      : { source: 'text', text: raw, memo, tags, kindHint, captured: nowIso() };

    const filename = buildFilename(new Date(), entry.source, isUrl ? raw : raw);
    const content = buildCaptureMd(entry);
    const item = { localId: uid(), filename, content, createdAt: entry.captured, synced: false };
    await queueAdd(item);

    // fire: 保存直後に確認は出さない。軽いレシートのみ、かつ短時間で自然に消す。
    const receipt = root.querySelector('#cap-receipt');
    receipt.textContent = '放りました。';
    setTimeout(() => {
      if (receipt.textContent === '放りました。') receipt.textContent = '';
    }, 1500);

    root.querySelector('#cap-text').value = '';
    root.querySelector('#cap-memo').value = '';
    root.querySelector('#cap-tags').value = '';

    if (navigator.onLine && isConfigured()) {
      flushQueue().then(() => renderRawList(root));
    }
    renderRawList(root);
  });

  if (navigator.onLine && isConfigured()) {
    flushQueue().then(() => renderRawList(root));
  }
  renderRawList(root);
}

async function renderRawList(root) {
  const listEl = root.querySelector('#cap-list');
  if (!listEl) return;
  listEl.innerHTML = '<p class="hint">読み込み中…</p>';

  const local = await queueAll();
  let remote = [];
  if (isConfigured() && navigator.onLine) {
    try {
      const cfg = getConfig();
      const files = await listInboxDir(cfg);
      const parsed = await Promise.all(
        files.map(async (f) => {
          const full = await getInboxFile(cfg, f.name);
          if (!full) return null;
          const { frontmatter, body } = parseFrontmatter(full.content);
          return { name: f.name, frontmatter, body, sha: full.sha };
        })
      );
      remote = parsed.filter((p) => p && p.frontmatter.status === 'raw');
    } catch (err) {
      listEl.innerHTML = `<p class="warn">リモート一覧の取得に失敗: ${err.message}</p>`;
    }
  }

  const items = [];
  local.forEach((l) => {
    items.push({
      key: `local-${l.localId}`,
      title: l.filename,
      status: l.synced ? '同期済' : '未同期（圏外/待機中）',
      editable: !l.synced,
      local: l,
    });
  });
  remote.forEach((r) => {
    if (local.some((l) => l.filename === r.name)) return; // 二重表示回避
    items.push({
      key: `remote-${r.name}`,
      title: r.name,
      status: 'raw（同期済）',
      editable: true,
      remote: r,
    });
  });

  if (items.length === 0) {
    listEl.innerHTML = '<p class="hint">raw アイテムはありません。</p>';
    return;
  }

  listEl.innerHTML = items
    .map(
      (it) => `
      <div class="list-item" data-key="${it.key}">
        <div class="list-item-title">${escapeHtml(it.title)}</div>
        <div class="list-item-status">${it.status}</div>
        ${it.editable ? '<button class="edit-btn">編集</button>' : ''}
      </div>`
    )
    .join('');

  listEl.querySelectorAll('.list-item').forEach((el) => {
    const key = el.dataset.key;
    const item = items.find((i) => i.key === key);
    const btn = el.querySelector('.edit-btn');
    if (btn) {
      btn.addEventListener('click', () => openEditor(root, item));
    }
  });
}

function openEditor(root, item) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  const isLocal = !!item.local;
  const currentMemo = isLocal
    ? parseFrontmatter(item.local.content).frontmatter.memo || ''
    : item.remote.frontmatter.memo || '';
  const currentTags = isLocal
    ? (parseFrontmatter(item.local.content).frontmatter.tags || []).join(', ')
    : (item.remote.frontmatter.tags || []).join(', ');
  const currentBody = isLocal ? parseFrontmatter(item.local.content).body : item.remote.body;

  overlay.innerHTML = `
    <div class="editor">
      <h3>編集: ${escapeHtml(item.title)}</h3>
      <label>メモ<input id="ed-memo" value="${escapeHtml(currentMemo)}" /></label>
      <label>タグ<input id="ed-tags" value="${escapeHtml(currentTags)}" /></label>
      <label>本文<textarea id="ed-body" rows="6">${escapeHtml(currentBody)}</textarea></label>
      <div class="editor-actions">
        <button id="ed-cancel">キャンセル</button>
        <button id="ed-save">保存</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#ed-cancel').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#ed-save').addEventListener('click', async () => {
    const memo = overlay.querySelector('#ed-memo').value.trim();
    const tags = overlay
      .querySelector('#ed-tags')
      .value.split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const body = overlay.querySelector('#ed-body').value;

    if (isLocal) {
      const { frontmatter } = parseFrontmatter(item.local.content);
      const rebuilt = buildCaptureMd({
        source: frontmatter.source,
        url: frontmatter.url,
        memo,
        tags,
        kindHint: frontmatter.kind_hint,
        captured: frontmatter.captured,
        text: frontmatter.source === 'text' ? body : undefined,
      });
      await queueUpdate(item.local.localId, { content: rebuilt });
    } else {
      const fm = item.remote.frontmatter;
      const rebuilt = buildCaptureMd({
        source: fm.source,
        url: fm.url,
        memo,
        tags,
        kindHint: fm.kind_hint,
        captured: fm.captured,
        text: fm.source === 'text' ? body : undefined,
      });
      const cfg = getConfig();
      await updateInboxFile(cfg, item.remote.name, rebuilt, item.remote.sha, `edit: ${item.remote.name}`);
    }
    overlay.remove();
    renderRawList(document.getElementById('app-root'));
  });
}

function escapeHtml(s) {
  return (s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
