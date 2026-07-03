# PAT（Personal Access Token）発行手順

このアプリ（PWA）は vault リポの `flow/inbox/` にファイルを作成/更新するために GitHub の PAT を使う。**fine-grained PAT・対象リポ限定・Contents: Read and write のみ**を発行する（repo 全体スコープの classic PAT は使わない）。

## 手順

1. https://github.com/settings/personal-access-tokens/new を開く（GitHub にログイン済みであること）
2. **Token name**: 任意（例: `thin-engine-app`）
3. **Expiration**: 任意（90日 or カスタム。期限切れ時は再発行してアプリの設定画面で貼り直す）
4. **Resource owner**: 自分のアカウント（`k-kura84`）
5. **Repository access**: **Only select repositories** を選び、vault リポ（例: `k-kura84/vault`）だけを選択する（`thin-engine` リポは選ばなくてよい）
6. **Permissions** → **Repository permissions** → **Contents** を **Read and write** に設定。他の権限は既定（No access）のままでよい
7. **Generate token** をクリックし、表示されたトークン（`github_pat_...`）をコピーする（この画面を閉じると二度と表示されない）

## アプリへの登録

1. PWA を開き「設定」タブへ
2. owner=`k-kura84`（vault リポの owner）・repo=`vault`（vault リポ名）・branch=`main`・PAT に上記トークンを貼る
3. 保存

PAT は端末の `localStorage` にのみ保存され、どこにもコミット/送信されない（GitHub API への Authorization ヘッダとしてのみ使う）。

## 注意

- 期限切れ・失効した場合はアプリからの投入・処理面の閲覧が失敗する。エラー時は再発行して設定画面で貼り直す
- worker（自宅PC）の認証はこの PAT とは別（`worker/README.md` の「前提」を参照。`claude` CLI の認証と git の push 認証がそれぞれ別途必要）
- **既存 PAT の Repository access を後から編集する場合、変更後に必ず画面下部の「Update」ボタンを押す。** Only select repositories に切り替えてリポを選んだだけで Update を押し忘れると、変更前の設定（Public repositories 等）のまま保存されず、書込み時に `404 Not Found` になる（権限不足を 404 として返す GitHub の仕様上、原因が分かりにくい）。編集後はトークン詳細画面で Repository access に対象リポが表示されているか必ず確認する
