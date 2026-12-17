# EPISODE STORE（配信サイト）

自作アプリの配信サイト「EPISODE STORE」。現在はホロちゅーぶ!! と
ラブライブ！info を配布中。アプリストアの詳細ページ風レイアウトの静的サイトで、
外部依存なし。そのまま https の静的ホスティングに置けます。
非公式ファンアプリである旨をページ内に明記しています（公式ストアの名称・ロゴは不使用）。

## 構成

```
store-site/
  index.html        トップ（ストア名＋アプリ一覧カード）
  holochube.html    ホロちゅーぶ!! 詳細ページ
  lovelive.html     ラブライブ！info 詳細ページ
  style.css
  app.js            各詳細ページで update.json を読んで最新版表示を追随
  images/
    icon.png        ホロちゅーぶ!! アイコン（改変なしコピー）
    lovelive-icon.png  ラブライブ！info アイコン（改変なしコピー）
    header-logo.png
    screenshots/    プレビュー画像（開発中画面）
  apk/
    HOLOLIVE_INFO_1.7.1.apk   インストールボタン先（相対パス）
  update.json       アップデート配信マニフェスト（アプリが参照）
  web/171/          v1.7.1 同梱Web資産（index.html/logic.js/roster.js/birthdays.js）
  lovelive/         ラブライブ！info 配布一式
    apk/LOVELIVE_INFO_1.1.0.apk
    update.json     アップデート配信マニフェスト（アプリが参照）
    web/110/        v1.1.0 同梱Web資産（index.html/logic.js/roster.js/birthdays.js）
```

## 公開方法

1. このフォルダ全体を https で公開できる場所にそのまま置く
   （GitHub Pages / Cloudflare Pages / 自分のWebサーバー等）。相対パスは変えない。
2. `update.json` 内のURLは公開先
   （https://youkona3-ux.github.io/hololive-app-store/）に設定済み。
3. アプリ側は v1.7.1 から確認先URLを内蔵済みのため設定不要
   （設定ページ「アップデート」で別のURLを入力した場合はそちらが優先）。

## アップデート配信の更新手順

新しい版を出すときは、手作業でハッシュを書かず
`../tools/make_update_package.py` で生成する（詳細は `../UPDATE.md`）。

```sh
python3 ../tools/make_update_package.py \
  --base-url https://<公開先> \
  --web-version-code <171より大きい整数> --web-version-name <x.y.z> \
  --min-app-version-code <最低APK版> \
  --release-notes "更新内容" \
  --apk <新APK> --apk-version-code <整数> --apk-version-name <x.y.z> \
  --out .
```

生成された `update.json` / `web/<版>/` / `apk/` をこのフォルダへ反映し、
詳細ページ（`holochube.html` / `lovelive.html`）の新機能・バージョン表示も合わせて更新する
（最新版表示は app.js が update.json から追随する）。

## 注意

- 評価・ダウンロード数は実データが無いため「—（未取得）」表示。ダミー数値は入れない。
- スクリーンショットは開発プレビュー画像。実機画面が用意できたら差し替える。
  この公開用コピーでは画像は各HTML（index.html / holochube.html / lovelive.html）に
  data URI 埋め込み済み。APKバイナリは別途 apk/ へアップロードする。
- 公開先: https://youkona3-ux.github.io/hololive-app-store/ （GitHub Pages）。
