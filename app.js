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
  // イヤホンチェック: earphone/update.json
  if (document.getElementById("earphone-latest-version")) {
    follow("earphone/update.json", "earphone-latest-version",
           "earphone-info-version", "earphone-install-btn");
  }
  // PureTone: puretone/update.json
  if (document.getElementById("puretone-latest-version")) {
    follow("puretone/update.json", "puretone-latest-version",
           "puretone-info-version", "puretone-install-btn");
  }
  // ラブライブ！info: lovelive/update.json
  if (document.getElementById("lovelive-latest-version")) {
    follow("lovelive/update.json", "lovelive-latest-version",
           "lovelive-info-version", "lovelive-install-btn");
  }
})();

// EPISODE STORE: ダウンロード回数（Abacusカウンター）とレビュー（GitHub Issues）。
// ダウンロード回数は集計開始以降のインストールボタン押下＋アプリ内
// アップデート（APKダウンロード開始／Web更新適用、同一版は端末内で1回）の
// 合計で、目安。取得できない場合は「—」。詳細は各詳細ページの注記参照。
// レビューはGitHub Issuesに保存され、閉じられたIssueは表示しない（モデレーション用）。
(function () {
  "use strict";
  var COUNTER_NS = "youkona3-ux.github.io";
  var COUNTER_API = "https://abacus.jasoncameron.dev";
  var REPO = "youkona3-ux/hololive-app-store";
  var APPS = { holochube: "ホロちゅーぶ!!", lovelive: "ラブライブ！info", earphone: "イヤホンチェック", puretone: "PureTone" };

  function fmt(n) { return Number(n).toLocaleString("ja-JP"); }
  function starsText(n) {
    var s = "";
    for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆";
    return s;
  }

  // ---- ダウンロード回数 ----
  function setDownloadCount(app, value) {
    document.querySelectorAll('[data-download-count="' + app + '"]').forEach(function (el) {
      var inCard = el.classList.contains("app-chip");
      el.textContent = value === null ? (inCard ? "ダウンロード —" : "—")
        : (inCard ? "ダウンロード " + fmt(value) + "回" : fmt(value) + "回");
    });
  }
  function fetchDownloadCount(app) {
    if (!document.querySelector('[data-download-count="' + app + '"]')) return;
    fetch(COUNTER_API + "/get/" + COUNTER_NS + "/" + app + "-downloads", { cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return { value: 0 }; // 未作成＝まだ0回
        if (!r.ok) throw new Error(r.status);
        return r.json();
      })
      .then(function (d) { setDownloadCount(app, typeof d.value === "number" ? d.value : null); })
      .catch(function () { setDownloadCount(app, null); });
  }
  Object.keys(APPS).forEach(fetchDownloadCount);

  // X（Twitter）等のアプリ内ブラウザではAPKダウンロードが
  // ブロックされることがある。その場合はカウントせず、
  // 外部ブラウザで開くよう案内する。
  function inAppBrowserName() {
    var ua = navigator.userAgent || "";
    if (/Twitter|TwitterAndroid/i.test(ua)) return "X（Twitter）";
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
    if (/Instagram/i.test(ua)) return "Instagram";
    if (/\bLine\//i.test(ua)) return "LINE";
    if (/MicroMessenger/i.test(ua)) return "WeChat";
    return null;
  }
  var inAppName = inAppBrowserName();
  if (inAppName && document.querySelector("[data-download-app]")) {
    var banner = document.createElement("p");
    banner.className = "inapp-warning";
    banner.textContent = inAppName + "のアプリ内ブラウザではAPKをダウンロードできない場合があります。" +
      "右上のメニューから「ブラウザで開く」を選ぶか、下のボタンを押して外部ブラウザで開いてからインストールしてください。";
    var row = document.querySelector(".install-btn-row");
    if (row && row.parentNode) row.parentNode.insertBefore(banner, row);
  }

  document.querySelectorAll("[data-download-app]").forEach(function (btn) {
    btn.addEventListener("click", function (ev) {
      var app = btn.getAttribute("data-download-app");
      if (inAppName) {
        // ダウンロードできない環境ではカウントしない。
        // Androidでは外部ブラウザ（Chrome）でこのページを開き直す。
        ev.preventDefault();
        if (/Android/i.test(navigator.userAgent || "")) {
          var url = location.href.replace(/^https?:\/\//, "");
          location.href = "intent://" + url +
            "#Intent;scheme=https;package=com.android.chrome;end";
          setTimeout(function () {
            alert(inAppName + "のアプリ内ブラウザではダウンロードできません。" +
              "右上のメニューから「ブラウザで開く」を選んでください。");
          }, 800);
        } else {
          alert(inAppName + "のアプリ内ブラウザではダウンロードできません。" +
            "メニューから「ブラウザで開く」を選んでください。");
        }
        return;
      }
      // 実際にダウンロードが始まる操作でのみ加算する
      // （ページ表示・プリフェッチでは加算しない）。
      // ダウンロード自体は止めず、裏で1回分を加算する
      fetch(COUNTER_API + "/hit/" + COUNTER_NS + "/" + app + "-downloads",
            { cache: "no-store", keepalive: true })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d && typeof d.value === "number") setDownloadCount(app, d.value); })
        .catch(function () { /* カウント失敗でもダウンロードは続行 */ });
    });
  });

  // ---- レビュー ----
  function parseReview(issue) {
    if (issue.pull_request) return null;
    var body = issue.body || "";
    var m = body.match(/<!--\s*episode-store-review\s+app=(holochube|lovelive|earphone|puretone)\s+stars=([1-5])\s*-->/);
    if (!m) return null;
    var name = "";
    var comment = body.replace(/<!--[\s\S]*?-->/g, "").split("\n").filter(function (line) {
      if (/^星評価:/.test(line)) return false;
      var nm = line.match(/^表示名:\s*(.*)$/);
      if (nm) { name = nm[1].trim(); return false; }
      return true;
    }).join("\n").trim();
    return {
      app: m[1], stars: Number(m[2]), name: name, comment: comment,
      author: issue.user && issue.user.login ? issue.user.login : "",
      date: issue.created_at, url: issue.html_url
    };
  }

  function renderReviews(reviews) {
    Object.keys(APPS).forEach(function (app) {
      var list = reviews.filter(function (r) { return r.app === app; });
      var avg = list.length ? list.reduce(function (a, r) { return a + r.stars; }, 0) / list.length : null;
      document.querySelectorAll('[data-rating-value="' + app + '"]').forEach(function (el) {
        el.textContent = avg === null ? "—" : avg.toFixed(1) + " ★";
      });
      document.querySelectorAll('[data-rating-label="' + app + '"]').forEach(function (el) {
        el.textContent = list.length ? "評価（" + list.length + "件）" : "評価（レビューなし）";
      });
      document.querySelectorAll('[data-rating-chip="' + app + '"]').forEach(function (el) {
        el.textContent = avg === null ? "★ —" : "★ " + avg.toFixed(1) + "（" + list.length + "件）";
      });
      var section = document.querySelector('[data-review-app="' + app + '"]');
      if (!section) return;
      var summary = section.querySelector("[data-review-summary]");
      var box = section.querySelector("[data-review-list]");
      summary.textContent = "";
      if (!list.length) {
        summary.textContent = "まだレビューはありません。最初のレビューを書いてみませんか？";
        box.textContent = "";
        return;
      }
      var st = document.createElement("span");
      st.className = "stars"; st.textContent = starsText(Math.round(avg));
      summary.appendChild(st);
      summary.appendChild(document.createTextNode(
        " " + avg.toFixed(1) + " / 5（" + list.length + "件のレビュー）"));
      box.textContent = "";
      list.slice(0, 20).forEach(function (r) {
        var item = document.createElement("article"); item.className = "review-item";
        var head = document.createElement("div"); head.className = "review-item-head";
        var s = document.createElement("span"); s.className = "stars"; s.textContent = starsText(r.stars);
        var author = document.createElement("span"); author.className = "review-author";
        author.textContent = r.name || r.author || "名無し";
        var date = document.createElement("span"); date.className = "review-date";
        date.textContent = r.date ? new Date(r.date).toLocaleDateString("ja-JP") : "";
        head.appendChild(s); head.appendChild(author); head.appendChild(date);
        var body = document.createElement("p"); body.className = "review-body";
        body.textContent = r.comment;
        item.appendChild(head); item.appendChild(body);
        box.appendChild(item);
      });
    });
  }

  function reviewsFailed() {
    Object.keys(APPS).forEach(function (app) {
      document.querySelectorAll('[data-rating-label="' + app + '"]').forEach(function (el) {
        el.textContent = "評価（未取得）";
      });
      var section = document.querySelector('[data-review-app="' + app + '"]');
      if (section) {
        section.querySelector("[data-review-summary]").textContent =
          "レビューを取得できませんでした（未取得）。時間をおいて再読み込みしてください。";
      }
    });
  }

  if (document.querySelector("[data-review-app],[data-rating-chip]")) {
    fetch("https://api.github.com/repos/" + REPO + "/issues?state=open&per_page=100",
          { headers: { "Accept": "application/vnd.github+json" } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (issues) {
        renderReviews(issues.map(parseReview).filter(Boolean));
      })
      .catch(reviewsFailed);
  }

  // 投稿フォーム: GitHubのIssue作成画面へ内容を引き継ぐ（そこで確認して投稿完了）
  document.querySelectorAll("[data-review-form]").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (form.website && form.website.value) return; // ハニーポット（bot対策）
      var section = form.closest("[data-review-app]");
      var app = section.getAttribute("data-review-app");
      var stars = form.querySelector('input[name="stars"]:checked');
      var comment = form.comment.value.trim();
      if (!stars) { alert("星評価を選んでください"); return; }
      if (!comment) { alert("コメントを入力してください"); return; }
      if ((comment.match(/https?:\/\//g) || []).length > 2) {
        alert("URLは2件までにしてください"); return;
      }
      var name = form.displayName.value.trim();
      var title = "[レビュー:" + app + "] " + APPS[app] + " " + starsText(Number(stars.value));
      var body = "<!-- episode-store-review app=" + app + " stars=" + stars.value + " -->\n" +
        "星評価: " + stars.value + "/5\n" +
        (name ? "表示名: " + name + "\n" : "") + "\n" + comment + "\n";
      var url = "https://github.com/" + REPO + "/issues/new?title=" +
        encodeURIComponent(title) + "&body=" + encodeURIComponent(body);
      window.open(url, "_blank", "noopener");
    });
  });
})();
