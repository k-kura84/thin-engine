# Windows Task Scheduler 登録（worker 夜間実行）

worker を毎日 03:00 に自動実行し、スリープ中でも解除して実行させる設定。

## 前提

- `runbook/pc-sleep.md` の電源設定を先に済ませておく
- `worker/config.json` を作成済み（`worker/README.md` 参照）
- `node` が PATH に通っていること（`node -v` で確認）

## 手順（タスク スケジューラ GUI）

1. スタートメニューで「タスク スケジューラ」を開く
2. 右側「基本タスクの作成」
3. 名前: `thin-engine-worker`、説明: 任意
4. トリガー: 毎日、開始時刻 03:00
5. 操作: 「プログラムの開始」
   - プログラム/スクリプト: `node`
   - 引数の追加: `src/index.js`
   - 開始（作業フォルダー）: `C:\Users\kurak\Documents\thin-engine\worker`
6. 完了後、作成されたタスクを右クリック→プロパティ:
   - 「全般」タブ: 「ユーザーがログオンしているかどうかにかかわらず実行する」を選択
   - 「条件」タブ: 「タスクの実行時にスリープを解除する」に**チェックを入れる**（重要。これがないとPCスリープ中は実行されない）
   - 「条件」タブ: 「コンピューターをAC電源で使用している場合のみタスクを開始する」は環境に応じて（ノートPCで常時給電なら外してもよい）
   - 「設定」タブ: 「要求時にタスクを実行する」「タスクが失敗した場合の再起動間隔」を任意で設定

## 手動実行での確認

タスクスケジューラで対象タスクを選び「実行」→ `worker/logs/worker.log` にログが出ていること、vault リポの `flow/inbox/` に変化（`status: staged` 化やコミット）が出ていることを確認する。

## PowerShell での代替登録（コマンド一発で作りたい場合）

```powershell
$action = New-ScheduledTaskAction -Execute "node" -Argument "src/index.js" -WorkingDirectory "C:\Users\kurak\Documents\thin-engine\worker"
$trigger = New-ScheduledTaskTrigger -Daily -At 3am
$settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable
Register-ScheduledTask -TaskName "thin-engine-worker" -Action $action -Trigger $trigger -Settings $settings -RunLevel Highest
```

`-WakeToRun` がスリープ解除実行に相当する。
