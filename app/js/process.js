// process.js — 処理面（面2・ISS-02範囲は read のみ）。staged カードをリスト⇔詳細で見る。
// 操作（残す/捨てる/展開）は ISS-03 の範囲でありここには実装しない。

import { getConfig, isConfigured, listInboxDir, getInboxFile } from './github.js';
import { parseFrontmatter, parseCardSections } from './capturemd.js';

export async function renderProcess(root) {
  root.innerHTML = `
    <div class="view">
      <h1>処理（read）</h1>
      ${isConfigured() ? '' : '<p class="warn">未設定です。まず設定タブで PAT を保存してください。</p>'}
      <button id="proc-refresh">更新</button>
      <div id="proc-list" class="list"></div>
      <div id="proc-detail"></div>
    </div>
  `;
  root.querySelector('#proc-refresh').addEventListener('click', () => loadStaged(root));
  await loadStaged(root);
}

async function loadStaged(root) {
  const listEl = root.querySelector('#proc-list');
  const detailEl = root.querySelector('#proc-detail');
  detailEl.innerHTML = '';
  if (!isConfigured()) return;
  if (!navigator.onLine) {
    listEl.innerHTML = '<p class="warn">オフラインです。処理面はオンライン時のみ表示します。</p>';
    return;
  }
  listEl.innerHTML = '<p class="hint">読み込み中…</p>';
  const cfg = getConfig();
  try {
    const files = await listInboxDir(cfg);
    const parsed = await Promise.all(
      files.map(async (f) => {
        const full = await getInboxFile(cfg, f.name);
        if (!full) return null;
        const { frontmatter, body } = parseFrontmatter(full.content);
        return { name: f.name, frontmatter, body };
      })
    );
    const staged = parsed.filter((p) => p && p.frontmatter.status === 'staged');
    if (staged.length === 0) {
      listEl.innerHTML = '<p class="hint">staged カードはまだありません。</p>';
      return;
    }
    listEl.innerHTML = staged
      .map((s, i) => {
        const sections = parseCardSections(s.body);
        const title = sections['タイトル'] || s.name;
        return `<div class="list-item card-item" data-idx="${i}">
          <div class="list-item-title">${escapeHtml(title)}</div>
          <div class="list-item-status">${escapeHtml(sections['一言'] || '')}</div>
        </div>`;
      })
      .join('');
    listEl.querySelectorAll('.card-item').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.idx);
        renderDetail(detailEl, staged[idx]);
      });
    });
  } catch (err) {
    listEl.innerHTML = `<p class="warn">取得に失敗: ${err.message}</p>`;
  }
}

function renderDetail(detailEl, card) {
  const sections = parseCardSections(card.body);
  const fm = card.frontmatter;
  const order = ['タイトル', '一言', '3行要約', '骨子', '投入メモ・タグ', 'AIの見立て', '種別推定・分割見立て'];
  detailEl.innerHTML = `
    <div class="card-detail">
      <button id="detail-close">← リストへ</button>
      ${order
        .filter((h) => sections[h])
        .map((h) => `<h3>${escapeHtml(h)}</h3><div class="card-section">${escapeHtml(sections[h]).replace(/\n/g, '<br/>')}</div>`)
        .join('')}
      <hr/>
      <div class="card-meta">
        <div>投入メモ: ${escapeHtml(fm.memo || '(なし)')}</div>
        <div>タグ: ${escapeHtml((fm.tags || []).join(', ') || '(なし)')}</div>
        <div>ファイル: ${escapeHtml(card.name)}</div>
      </div>
    </div>
  `;
  detailEl.querySelector('#detail-close').addEventListener('click', () => {
    detailEl.innerHTML = '';
  });
}

function escapeHtml(s) {
  return (s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
