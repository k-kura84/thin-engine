# iOS Safari ホーム画面追加 ＋ iOS ショートカット橋渡し

## 1. PWA をホーム画面に追加（アプリ本体）

1. iPhone の Safari で `https://k-kura84.github.io/thin-engine/` を開く
2. 共有ボタン（□に↑）→「ホーム画面に追加」
3. 名前を確認して「追加」
4. ホーム画面のアイコンから起動するとアドレスバーなしのアプリ表示になる
5. 初回起動時に「設定」タブで PAT・owner・repo・branch を登録する（`runbook/pat-setup.md`）

## 2. iOS ショートカット橋渡し（共有シート → flow/inbox）

位置づけ：**アプリ＝面、ショートカットはチャネルの1つ**。着地フォーマットはアプリ投入と同一（`flow/inbox/` に 1件=1md・`status: raw`）。既知の弱点＝圏外時は失敗（アプリ側は圏外でも IndexedDB に着地するのに対し、ショートカットは GitHub API 呼び出しが同期的に失敗する）。

### 事前準備

- `runbook/pat-setup.md` の PAT を発行済みであること（ショートカット専用に別トークンを発行してもよい。同じ Contents: Read and write・vault リポ限定）

### ショートカットの作成手順（Shortcuts アプリ）

1. 新規ショートカットを作成、名前を「Capture to vault」等にする
2. **共有シートから受け取る**設定を有効化（「情報を受け取る」→ URL・テキスト を受け取れるようにする）
3. アクション構成（概要。実際のアクション名は iOS バージョンで多少変わる）:
   1. 「クイック入力を要求」アクションで **メモ（任意テキスト）** を尋ねる（キャンセル可能にしておく）
   2. 受け取った内容が URL かテキストかを **「テキストに含まれるか」等で分岐**（`https://` を含むか）
   3. **現在の日付**アクションで `captured` 用の ISO8601 文字列を作る（フォーマット: `カスタム` → `yyyy-MM-dd'T'HH:mm:ssZZZZZ`）
   4. **テキスト**アクションで capture md の内容を組み立てる（vault リポ `AGENTS.md` 経由で正とされる `flow/inbox/` フォーマットと同一）:

      ```
      ---
      type: capture
      source: url
      url: [共有された URL]
      memo: "[尋ねたメモ]"
      tags: []
      captured: [現在の日付ISO8601]
      status: raw
      ---
      ```

      テキスト投入の場合は `source: text` にし、`url:` 行を省き、frontmatter の下に本文を続ける
   5. **テキスト**アクションでファイル名を組み立てる（例: `[現在の日付 yyyy-MM-dd-HHmm]-[URLのドメイン or 先頭語].md`）
   6. **URL の内容を取得**アクションで GitHub API へ PUT する:
      - URL: `https://api.github.com/repos/k-kura84/vault/contents/flow/inbox/[ファイル名]`
      - メソッド: `PUT`
      - ヘッダ: `Authorization: token [PAT]` / `Accept: application/vnd.github+json`
      - 本文（JSON）: `{"message": "capture(shortcut): [ファイル名]", "content": "[手順4のテキストをBase64エンコード]", "branch": "main"}`
      - Base64 エンコードは「Base64のエンコード」アクションを手順4の出力に挟む
4. 保存後、Safari やアプリの共有シートに「Capture to vault」が出るか確認する

### 動作確認

1. Safari で適当な記事ページを開き、共有 → 「Capture to vault」を実行
2. メモを入力（またはスキップ）
3. GitHub 上の vault リポ `flow/inbox/` に対応する md ファイルが作成されていることを確認

### 既知の弱点（再掲）

- 圏外時: ショートカットの HTTP アクションは失敗する（アプリと違いローカルキューを持たない）。圏外での確実な投入が必要な場合は PWA（ホーム画面追加版）を使う
- 着地ロジックの二重化: フォーマットはアプリと共有だが、組み立てロジックはショートカット側にも存在する（アプリのフォーマット変更時はここも追随が必要）
