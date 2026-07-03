# thin-engine

「薄い人間・厚いエンジン」PJ の M2 アプリ実装リポ。ISS-02（最小ループ）: 「放る→翌朝カードが立つ→見る」。

思想・確定 design の正本は vault リポ側（別リポジトリ）:
- WHAT: `project/薄い人間・厚いエンジン/アプリ理想要件-スマホ2面-壁打ち.md`
- HOW: `project/薄い人間・厚いエンジン/アプリ設計-トポロジーとcompute-壁打ち.md`
- charter: `system/protocol/charter-インターフェイス設計.md`
- 実装 spec（正）: `log/handoff/2026-07-03-1046-app-iss02-sonnet-impl.md`

## 構成

```
docs/     PWA（GitHub Pages 配信・ビルドステップなし・vanilla JS。フォルダ名は GitHub Pages の制約で docs 固定）
worker/   Node.js 常駐でなく夜間スケジュール起動。vault リポの唯一の自動書込者
runbook/  人間の手作業手順（PAT・iOS・Task Scheduler・Pages・スリープ設定）
```

## 全体の流れ

1. **投入**（`docs/`）: PWA で text/URL を fire 投入 → vault リポ `flow/inbox/` に `status: raw` の md が着地（圏外時は IndexedDB キューに積み、オンライン復帰で自動同期）
2. **醸成バッチ**（`worker/`）: 毎晩 03:00（Task Scheduler）に raw を拾い、取得→咀嚼（`claude -p`）→行き先一次判定→`status: staged` 書き戻し→git push
3. **処理**（`docs/` 第2ビュー）: staged カードをリスト⇔詳細で read

## セットアップ順序

1. `runbook/github-pages.md` — GitHub Pages を有効化して PWA を配信
2. `runbook/pat-setup.md` — PAT を発行しアプリの設定タブに登録
3. `runbook/ios-shortcut.md` — iOS Safari でホーム画面に追加、必要なら iOS ショートカット橋渡しも設定
4. `worker/README.md` — worker のセットアップ（npm install・Playwright・config.json）
5. `runbook/pc-sleep.md` → `runbook/task-scheduler.md` — 夜間自動実行の登録

## 外部インフラ

GitHub（リポ・API・Pages）以外を使わない。Supabase・DB・追加ホスティングは ISS-04 まで導入しない。

## 単一書込の保証

vault リポへの自動書込は **worker のみ**、書込先は `flow/inbox/` 配下のみ。PWA/iOS ショートカットも同じく `flow/inbox/` にのみ書く（GitHub API の PUT はファイル作成/自分が作った raw の編集に限る）。LLM（`claude -p`）は JSON を返すだけで、ファイル書込・git 操作は worker の決定論的コード（`worker/src/index.js` 他）が行う。

## 実装知見・差し引きログ

このリポ固有の実装判断は各ディレクトリの README に、design への申し送りは vault リポ側 `log/handoff/2026-07-03-1046-app-iss02-sonnet-impl.md` の「実装知見ログ」に記録する。
