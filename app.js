// EPISODE STORE: update.json を読んで最新版表示を追随させる。
// 詳細ページごとに、対応する要素がある場合だけ取得する
// （holochube.html: update.json / lovelive.html: lovelive/update.json）。
// 取得に失敗した場合はHTMLに書かれた値をそのまま使う（表示を壊さない）。
(function () {
  "use strict";
  function follow(manifestUrl, versionId, infoVersionId, btnId) {
    fetch(manifestUrl, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (m) {
        var apk = m && m.apk;
        if (!apk || !apk.versionName) return;
        var v = document.getElementById(versionId);
        if (v) v.textContent = "v" + apk.versionName;
        var iv = document.getElementById(infoVersionId);
        if (iv) iv.textContent = apk.versionName;
        // apk.url が同一サイト内の相対パスならインストールボタンも追随。
        // 絶対URL（https）の場合はそのまま使う。
        var btn = document.getElementById(btnId);
        if (btn && typeof apk.url === "string" && apk.url &&
            apk.url.indexOf("example.com") === -1) {
          btn.href = apk.url;
        }
      })
      .catch(function () { /* 静的表示のまま */ });
  }
  // ホロちゅーぶ!!: update.json
  if (document.getElementById("latest-version")) {
    follow("update.json", "latest-version", "info-version", "install-btn");
  }
  // ラブライブ！info: lovelive/update.json
  if (document.getElementById("lovelive-latest-version")) {
    follow("lovelive/update.json", "lovelive-latest-version",
           "lovelive-info-version", "lovelive-install-btn");
  }
})();
