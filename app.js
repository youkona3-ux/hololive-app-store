// EPISODE STORE: update.json を読んで最新版表示を追随させる。
// 取得に失敗した場合はHTMLに書かれた値をそのまま使う（表示を壊さない）。
(function () {
  "use strict";
  fetch("update.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (m) {
      var apk = m && m.apk;
      if (!apk || !apk.versionName) return;
      var v = document.getElementById("latest-version");
      if (v) v.textContent = "v" + apk.versionName;
      var iv = document.getElementById("info-version");
      if (iv) iv.textContent = apk.versionName;
      // apk.url が同一サイト内の相対パスならインストールボタンも追随。
      // 絶対URL（https）の場合はそのまま使う。
      var btn = document.getElementById("install-btn");
      if (btn && typeof apk.url === "string" && apk.url &&
          apk.url.indexOf("example.com") === -1) {
        btn.href = apk.url;
      }
    })
    .catch(function () { /* 静的表示のまま */ });
  // ラブライブ！info: lovelive/update.json を読んで最新版表示を追随させる。
  fetch("lovelive/update.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (m) {
      var apk = m && m.apk;
      if (!apk || !apk.versionName) return;
      var v = document.getElementById("lovelive-latest-version");
      if (v) v.textContent = "v" + apk.versionName;
      var iv = document.getElementById("lovelive-info-version");
      if (iv) iv.textContent = apk.versionName;
      var btn = document.getElementById("lovelive-install-btn");
      if (btn && typeof apk.url === "string" && apk.url &&
          apk.url.indexOf("example.com") === -1) {
        btn.href = apk.url;
      }
    })
    .catch(function () { /* 静的表示のまま */ });
})();
