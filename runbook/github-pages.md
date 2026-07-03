# GitHub Pages 有効化手順（thin-engine リポの PWA 配信）

ビルドステップを持たない静的 PWA なので、GitHub Actions は使わず「ブランチから配信」設定だけで完結させる（差し引きの原則：ワークフローファイルを増やさない）。

## 手順

1. https://github.com/k-kura84/thin-engine/settings/pages を開く
2. **Build and deployment** → **Source**: `Deploy from a branch`
3. **Branch**: `main` / フォルダ: `/docs` を選択 → Save（GitHub Pages の branch deploy は root か docs しか選べないため、アプリのフォルダ名は `docs` 固定）
4. 数十秒〜数分待つと `https://k-kura84.github.io/thin-engine/` で配信される

## 確認

- ブラウザで上記 URL を開き、投入タブが表示されることを確認する
- 初回は「設定」タブで PAT 等を登録すること（`runbook/pat-setup.md`）

## 更新の反映

`docs/` 配下を変更して `main` に push すれば自動的に再配信される（Pages 側の追加操作は不要）。
