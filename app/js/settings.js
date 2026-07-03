// settings.js — PAT・リポ設定画面。重い判断（何を書くか）ではなく初回だけの機械設定なので薄さ基準の対象外。

import { getConfig, saveConfig } from './github.js';

export function renderSettings(root) {
  const cfg = getConfig() || { owner: 'k-kura84', repo: 'vault', branch: 'main', pat: '' };
  root.innerHTML = `
    <div class="view">
      <h1>設定</h1>
      <p class="hint">PAT は fine-grained・対象リポ限定・Contents: Read and write のみで発行してください。手順は runbook/pat-setup.md。</p>
      <label>vault リポ owner
        <input id="cfg-owner" value="${cfg.owner}" />
      </label>
      <label>vault リポ名
        <input id="cfg-repo" value="${cfg.repo}" />
      </label>
      <label>branch
        <input id="cfg-branch" value="${cfg.branch}" />
      </label>
      <label>Personal Access Token
        <input id="cfg-pat" type="password" value="${cfg.pat}" placeholder="github_pat_..." />
      </label>
      <button id="cfg-save">保存</button>
      <p id="cfg-status"></p>
    </div>
  `;
  root.querySelector('#cfg-save').addEventListener('click', () => {
    saveConfig({
      owner: root.querySelector('#cfg-owner').value.trim(),
      repo: root.querySelector('#cfg-repo').value.trim(),
      branch: root.querySelector('#cfg-branch').value.trim() || 'main',
      pat: root.querySelector('#cfg-pat').value.trim(),
    });
    root.querySelector('#cfg-status').textContent = '保存しました。';
  });
}
