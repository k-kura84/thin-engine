# worker（醸成バッチ）

夜間に vault の `flow/inbox/` を拾い、取得→咀嚼→行き先一次判定→`status: staged` 書き戻し→git push まで行う、唯一の自動 git 書込者。

## セットアップ

```bash
cd worker
npm install
npx playwright install chromium
cp config.example.json config.json
```

`config.json` を編集する（**このファイルはコミットしない**。`.gitignore` 済み）。

```jsonc
{
  "vaultPath": "C:/Users/kurak/Documents/vault",  // vault リポのローカル clone パス
  "inboxDir": "flow/inbox",
  "gitRemote": "origin",
  "gitBranch": "main",
  "claudeCommand": "claude",       // PATH 上の claude CLI
  "claudeModel": "claude-sonnet-4-5",
  "guardrails": { ... },            // 既定値のまま推奨（下記参照）
  "logDir": "./logs"
}
```

前提:
- `claude` CLI がこの PC にインストール済み・認証済みであること（`claude -p "test"` が通ること）
- vault リポがこの PC にローカル clone 済みで、push 権限を持つ git 認証（credential helper 等）が設定済みであること
- Node.js 18 以上

## 手動実行

```bash
npm start
```

ログは `worker/logs/worker.log` に追記される。

## Task Scheduler への登録

`runbook/task-scheduler.md` を参照。毎日 03:00・「スリープ解除して実行」を有効化する。

## 3ガードレール（既定値・削除しない）

| ガードレール | 既定値 | 設定キー |
|---|---|---|
| イテレーション上限 | 取得リトライ≤2・咀嚼↔検証≤2往復 | `guardrails.fetchRetryMax` / `guardrails.chewVerifyRoundsMax` |
| 進捗差分 | 改善なしと判定したら即停止 | （ロジック内蔵・`src/guardrails.js`） |
| 予算上限 | 1晩≤10件・バッチ≤30分・`claude -p` は max-turns 指定 | `guardrails.nightlyItemLimit` / `guardrails.batchTimeLimitMinutes` / `guardrails.claudeMaxTurns` |

超過時の挙動:
- イテレーション上限超過 → 対象ファイルを `status: needs_human` にして理由を frontmatter に記録（削除しない）
- 進捗差分で早期打ち切り → その時点の結果で `status: staged`
- 予算上限超過 → 残りは `status: raw` のまま翌晩に繰り越し（消失させない）

## 取得アダプタ

- `article`: HTTP + Readability。失敗時のみ Playwright（ヘッドレス Chromium）にフォールバック
- `youtube`: **Playwright（ヘッドレス Chromium）で watch ページの文字起こしパネルを開き DOM から読む**経路のみ（素の HTTP/timedtext はトークン要求で使えないため不採用。WHAT 側で検証済み）
- `pdf`: `pdf-parse` でテキスト抽出

## 差し引きの原則メモ（このモジュールで足したもの）

- 足した: `playwright`（YouTube DOM 取得に必須）・`@mozilla/readability`+`jsdom`（記事本文抽出）・`pdf-parse`
- 減らした/増やさなかった: フル YAML パーサ（frontmatter は固定フォーマット専用の手書きパースで足りるため導入しない）／DB・キューサービス（IndexedDB/ファイルシステムのみで完結）
