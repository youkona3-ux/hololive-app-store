// ラブライブ！info pure logic (unit-testable, no DOM).
(function (root) {
  "use strict";

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
        return String.fromCodePoint(parseInt(h, 16));
      })
      .replace(/&#(\d+);/g, function (_, n) {
        return String.fromCodePoint(parseInt(n, 10));
      })
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
  }
  function stripTags(html) {
    return decodeEntities(String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ").trim();
  }
  function absolutize(url, baseUrl) {
    if (!url) return "";
    url = decodeEntities(url).trim();
    if (/^https:\/\//i.test(url)) return url;
    if (/^\/\//.test(url)) return "https:" + url;
    try { return new URL(url, baseUrl).href; } catch (e) { return ""; }
  }

  var GROUPS = [
    { id: "muse", label: "μ's", work: "ラブライブ！", color: "#e4007f" },
    { id: "aqours", label: "Aqours", work: "ラブライブ！サンシャイン!!", color: "#00a0e9" },
    { id: "nijigasaki", label: "虹ヶ咲", work: "虹ヶ咲学園スクールアイドル同好会", color: "#f5a623" },
    { id: "liella", label: "Liella!", work: "ラブライブ！スーパースター!!", color: "#e94f8a" },
    { id: "hasunosora", label: "蓮ノ空", work: "蓮ノ空女学院スクールアイドルクラブ", color: "#7ac74f" },
    { id: "ikizurai", label: "いきづらい部！", work: "イキヅライブ！ LOVELIVE! BLUEBIRD", color: "#4a6fd4" }
  ];
  function groupById(id) {
    for (var i = 0; i < GROUPS.length; i++)
      if (GROUPS[i].id === id) return GROUPS[i];
    return null;
  }
  function groupVisible(id, settings) {
    var hidden = (settings && settings.hiddenGroups) || {};
    return !hidden[id];
  }
  // Which groups a free text (news title etc.) mentions.
  var GROUP_KEYWORDS = {
    muse: ["μ's", "μ’s", "ミューズ", "音ノ木坂"],
    aqours: ["Aqours", "アクア", "サンシャイン", "浦の星", "幻日のヨハネ"],
    nijigasaki: ["虹ヶ咲", "ニジガク"],
    liella: ["Liella", "リエラ", "スーパースター", "結ヶ丘"],
    hasunosora: ["蓮ノ空", "Link！Like", "Link!Like", "リンクラ"],
    ikizurai: ["いきづらい部", "イキヅライブ", "BLUEBIRD"]
  };
  function groupsMentioned(text) {
    var out = [];
    Object.keys(GROUP_KEYWORDS).forEach(function (id) {
      if (GROUP_KEYWORDS[id].some(function (k) {
        return String(text || "").indexOf(k) >= 0;
      })) out.push(id);
    });
    return out;
  }
  function textVisible(text, settings) {
    var mentioned = groupsMentioned(text);
    if (!mentioned.length) return true; // series-wide item
    return mentioned.some(function (id) {
      return groupVisible(id, settings);
    });
  }

  // ---- Official NEWS parsing -----------------------------------
  // The official site lists news as anchors with a date and title.
  // Parse generically: every anchor whose href looks like a news
  // article, taking the date from the anchor text or its block.
  function parseNewsDate(text) {
    var m = String(text || "").match(/(20\d{2})[.\/年\s]+(\d{1,2})[.\/月\s]+(\d{1,2})/);
    if (!m) return 0;
    return new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
  }
  function classifyNews(title) {
    var t = String(title || "");
    if (/生放送|配信|ニコ生|YouTube.*LIVE|LIVE配信/i.test(t)) return "配信";
    if (/ライブ|公演|フェス|イベント|上映会|ファンミーティング|舞台|ミュージカル/.test(t)) return "イベント";
    if (/グッズ|商品|販売|発売|予約|くじ|コラボ|カフェ|キャンペーン/.test(t)) return "グッズ";
    if (/CD|Blu-ray|DVD|楽曲|シングル|アルバム|音楽/.test(t)) return "音楽";
    if (/アニメ|放送|映画|劇場版|メディア|出演|ラジオ/.test(t)) return "メディア";
    return "NEWS";
  }
  function parseOfficialNews(html, baseUrl) {
    var items = [], seen = {};
    var re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(String(html || ""))) !== null) {
      var href = absolutize(m[1], baseUrl);
      if (!href || !/lovelive-anime\.jp/.test(href)) continue;
      if (!/\/news\/|\/topics\/|detail/i.test(href)) continue;
      var text = stripTags(m[2]);
      if (text.length < 6) continue;
      var publishedAt = parseNewsDate(text);
      var title = text
        .replace(/20\d{2}[.\/年\s]+\d{1,2}[.\/月\s]+\d{1,2}日?/g, " ")
        .replace(/\s+/g, " ").trim();
      // Drop leading category words the official list prepends.
      title = title.replace(/^(音楽商品|アニメ映像商品|キャスト映像商品|劇場|アニメ放送・配信|キャスト配信・ラジオ|ライブ・イベント|ブック|グッズ|ゲーム|メディア|ご当地情報|キャンペーン|その他|NEWS)\s+/, "");
      title = title.replace(/^(ラブライブ！|サンシャイン!!|虹ヶ咲学園|スーパースター!!|蓮ノ空女学院|イキヅライブ！|幻日のヨハネ|ミュージカル)\s+/, "");
      if (title.length < 6) continue;
      if (seen[href]) continue;
      seen[href] = true;
      var imgM = m[2].match(/<img\b[^>]*src=["']([^"']+)["']/i);
      items.push({
        title: title, url: href, publishedAt: publishedAt,
        category: classifyNews(title),
        image: imgM ? absolutize(imgM[1], baseUrl) : "",
        groups: groupsMentioned(title)
      });
    }
    items.sort(function (a, b) { return b.publishedAt - a.publishedAt; });
    return items;
  }

  // ---- Event dates from news titles ----------------------------
  // Only explicit dates are used; nothing is guessed. A date with
  // no year is taken as the next occurrence on/after publication.
  function extractEventDates(title, publishedAt) {
    var t = String(title || ""), out = [], m;
    var base = publishedAt ? new Date(publishedAt) : new Date();
    var reY = /(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日/g;
    while ((m = reY.exec(t)) !== null)
      out.push(new Date(+m[1], +m[2] - 1, +m[3], 12).getTime());
    var reM = /(\d{1,2})月\s*(\d{1,2})日/g;
    while ((m = reM.exec(t)) !== null) {
      var y = base.getFullYear();
      var at = new Date(y, +m[1] - 1, +m[2], 12).getTime();
      // Roll to next year only across the year boundary
      // (e.g. announced in December for January); a date already
      // past at publication is a report, not a future event.
      if (at < base.getTime() - 86400000
          && base.getMonth() - (+m[1] - 1) > 6)
        at = new Date(y + 1, +m[1] - 1, +m[2], 12).getTime();
      if (out.indexOf(at) < 0) out.push(at);
    }
    return out.sort(function (a, b) { return a - b; });
  }
  var EVENT_CATEGORIES = ["イベント", "配信", "グッズ", "音楽"];
  function upcomingEvents(newsItems, nowMs, limit) {
    var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
    var out = [], seen = {};
    (newsItems || []).forEach(function (n) {
      if (EVENT_CATEGORIES.indexOf(n.category) < 0) return;
      extractEventDates(n.title, n.publishedAt).forEach(function (at) {
        if (at < today.getTime()) return;
        var key = n.url + "@" + at;
        if (seen[key]) return;
        seen[key] = true;
        out.push({ title: n.title, url: n.url, at: at,
          category: n.category, groups: n.groups || [],
          image: n.image || "" });
      });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return limit ? out.slice(0, limit) : out;
  }
  function daysLeftLabel(at, nowMs) {
    var a = new Date(at); a.setHours(0, 0, 0, 0);
    var b = new Date(nowMs); b.setHours(0, 0, 0, 0);
    var d = Math.round((a - b) / 86400000);
    if (d === 0) return "本日";
    if (d === 1) return "明日";
    return "あと" + d + "日";
  }

  // ---- Member images from the official members page ------------
  function parseMemberImages(html, baseUrl, roster) {
    var map = {};
    var imgs = [];
    var re = /<img\b[^>]*>/gi, m;
    while ((m = re.exec(String(html || ""))) !== null) {
      var tag = m[0];
      var src = (tag.match(/src=["']([^"']+)["']/i) || [])[1]
        || (tag.match(/data-src=["']([^"']+)["']/i) || [])[1];
      var alt = (tag.match(/alt=["']([^"']*)["']/i) || [])[1] || "";
      if (src) imgs.push({ src: absolutize(src, baseUrl),
        alt: decodeEntities(alt) });
    }
    (roster || []).forEach(function (member) {
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i].alt && imgs[i].alt.indexOf(member.name) >= 0) {
          map[member.name] = imgs[i].src; break;
        }
      }
    });
    return map;
  }

  // ---- Birthdays ------------------------------------------------
  function upcomingBirthdays(roster, nowMs, limit) {
    var now = new Date(nowMs);
    var out = [];
    (roster || []).forEach(function (member) {
      if (!member.birthday) return;
      var parts = member.birthday.split("/");
      var month = +parts[0], day = +parts[1];
      if (!month || !day) return;
      function at(year) {
        // Feb 29 -> Mar 1 in non-leap years.
        var d = new Date(year, month - 1, day, 12);
        if (d.getMonth() !== month - 1) d = new Date(year, 2, 1, 12);
        return d.getTime();
      }
      var t = at(now.getFullYear());
      var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
      if (t < today.getTime()) t = at(now.getFullYear() + 1);
      out.push({ name: member.name, group: member.group, at: t,
        birthday: member.birthday,
        daysLeft: Math.round((new Date(t).setHours(0,0,0,0)
          - today.getTime()) / 86400000) });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return limit ? out.slice(0, limit) : out;
  }

  // ---- Search ---------------------------------------------------
  function normalizeSearchText(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, function (c) {
        return String.fromCharCode(c.charCodeAt(0) - 0x60);
      })
      .replace(/[\s・･'’\-ー]/g, "");
  }
  function memberMatchesSearch(member, query) {
    var q = normalizeSearchText(query);
    if (!q) return true;
    var fields = [member.name, member.kana, member.romaji,
      (groupById(member.group) || {}).label];
    return fields.some(function (f) {
      return normalizeSearchText(f).indexOf(q) >= 0;
    });
  }

  // ---- Schedule (予定表) ---------------------------------------
  function buildSchedule(events, birthdays, nowMs) {
    var items = [];
    (events || []).forEach(function (e) {
      items.push({ at: e.at, title: e.title, url: e.url,
        category: e.category, groups: e.groups || [] });
    });
    (birthdays || []).forEach(function (b) {
      items.push({ at: b.at, title: b.name + " 誕生日",
        url: "", category: "誕生日", groups: [b.group],
        member: b.name });
    });
    items.sort(function (a, b) { return a.at - b.at; });
    return items;
  }
  // Position (0..1) of the now-line within today's section, or -1.
  function nowLineRatio(nowMs) {
    var d = new Date(nowMs);
    return (d.getHours() * 60 + d.getMinutes()) / 1440;
  }

  // ---- Music ----------------------------------------------------
  function songKey(song) { return song.videoId; }
  function filterMusicPool(songs, groupId, excludedKeys) {
    var ex = {};
    (excludedKeys || []).forEach(function (k) { ex[k] = true; });
    return (songs || []).filter(function (s) {
      if (ex[songKey(s)]) return false;
      if (groupId && groupId !== "all" && s.group !== groupId)
        return false;
      return true;
    });
  }
  // Song search: title / unit / group label, kana-insensitive.
  function songMatchesSearch(song, query) {
    var q = normalizeSearchText(query);
    if (!q) return true;
    var fields = [song.title, song.unit,
      (groupById(song.group) || {}).label];
    return fields.some(function (f) {
      return normalizeSearchText(f).indexOf(q) >= 0;
    });
  }
  // Filter the song list for the music page / playlist modes.
  // opts: {group, query, favOnly, favKeys, excludedKeys, settings}
  function filterSongs(songs, opts) {
    opts = opts || {};
    var fav = {};
    (opts.favKeys || []).forEach(function (k) { fav[k] = true; });
    return filterMusicPool(songs, opts.group || "all",
        opts.excludedKeys || [])
      .filter(function (s) {
        if (opts.settings && !groupVisible(s.group, opts.settings))
          return false;
        if (opts.favOnly && !fav[songKey(s)]) return false;
        return songMatchesSearch(s, opts.query || "");
      });
  }
  function shuffleArray(arr, rand) {
    var a = (arr || []).slice();
    var r = typeof rand === "function" ? rand : Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.min(i, Math.floor(r() * (i + 1)));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  // Build a play queue (videoIds) from a pool. With shuffle the
  // start song (if any) stays first and the rest is shuffled;
  // without shuffle the pool order is kept and playback starts
  // at the start song.
  function buildQueue(pool, opts) {
    opts = opts || {};
    var ids = (pool || []).map(songKey);
    var startId = opts.startId || null;
    if (opts.shuffle) {
      var rest = ids.filter(function (id) { return id !== startId; });
      rest = shuffleArray(rest, opts.rand);
      return { queue: startId && ids.indexOf(startId) >= 0
          ? [startId].concat(rest) : rest, pos: 0 };
    }
    var pos = startId ? ids.indexOf(startId) : 0;
    return { queue: ids, pos: pos >= 0 ? pos : 0 };
  }
  // Advance within a queue. repeat: "none" | "all" | "one".
  // Returns {pos, ended}; ended=true when playback should stop.
  function advanceQueue(queue, pos, repeat) {
    if (!queue || !queue.length) return { pos: 0, ended: true };
    if (repeat === "one") return { pos: pos, ended: false };
    if (pos + 1 < queue.length) return { pos: pos + 1, ended: false };
    if (repeat === "all") return { pos: 0, ended: false };
    return { pos: pos, ended: true };
  }
  // The song that will play next (for display), or null.
  function nextQueuedId(queue, pos, repeat) {
    var a = advanceQueue(queue, pos, repeat);
    return a.ended ? null : queue[a.pos];
  }
  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + ("0" + s).slice(-2);
  }
  function pickNextSong(pool, recentKeys, rand) {
    if (!pool || !pool.length) return null;
    var recent = {};
    (recentKeys || []).slice(-10).forEach(function (k) {
      recent[k] = true;
    });
    var fresh = pool.filter(function (s) {
      return !recent[songKey(s)];
    });
    var src = fresh.length ? fresh : pool;
    var r = typeof rand === "function" ? rand() : Math.random();
    return src[Math.min(src.length - 1, Math.floor(r * src.length))];
  }

  // ---- Local music (device files + Web Audio DSP) ---------------
  var EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  var EQ_PRESETS = {
    flat:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass:   [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    treble: [0, 0, 0, 0, 0, 0, 2, 4, 5, 6],
    vocal:  [-2, -2, 0, 2, 4, 4, 3, 1, 0, -1],
    pop:    [3, 2, 0, -1, 0, 2, 3, 2, 1, 0],
    rock:   [5, 4, 2, 0, -1, 0, 2, 3, 4, 5],
    jazz:   [3, 2, 1, 2, 0, 0, 1, 2, 2, 1],
    dance:  [6, 4, 2, 0, 0, 1, 2, 3, 3, 2]
  };
  function clampEqGain(v) {
    v = Number(v);
    if (!isFinite(v)) return 0;
    return Math.max(-12, Math.min(12, v));
  }
  function normalizeEqGains(gains) {
    var out = [];
    for (var i = 0; i < EQ_BANDS.length; i++)
      out.push(clampEqGain(gains && gains[i]));
    return out;
  }
  var AUDIO_EXTS = ["flac", "mp3", "aac", "m4a", "wav", "ogg",
    "opus", "aiff", "aif", "wma", "alac"];
  function isAudioFileName(name) {
    var m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
    return !!m && AUDIO_EXTS.indexOf(m[1]) >= 0;
  }
  // "01 - Title.flac" -> "Title"; keeps the rest untouched.
  function trackTitleFromFileName(name) {
    var base = String(name || "").split(/[\\/]/).pop()
      .replace(/\.[a-z0-9]+$/i, "");
    return base.replace(/^\d{1,3}[\s._\-]+/, "").trim() || base;
  }
  // Equal-power crossfade gains at progress p (0..1).
  function crossfadeGains(p) {
    p = Math.max(0, Math.min(1, Number(p) || 0));
    return { out: Math.cos(p * Math.PI / 2),
             inn: Math.sin(p * Math.PI / 2) };
  }

  // ---- Read management ------------------------------------------
  function bulletinIsRead(readMap, url) {
    return !!(readMap && readMap[url]);
  }
  function pruneReadMap(readMap, max) {
    var keys = Object.keys(readMap || {});
    keys.sort(function (a, b) { return readMap[b] - readMap[a]; });
    var out = {};
    keys.slice(0, max || 300).forEach(function (k) {
      out[k] = readMap[k];
    });
    return out;
  }

  // ---- Login stamp (same spec as ホロちゅーぶ!!) ----
  function loginDateKey(ms) {
    var d = new Date(ms);
    function pad(n) { return ("0" + n).slice(-2); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1)
      + "-" + pad(d.getDate());
  }
  function normalizeLoginHistory(history) {
    var seen = {}, out = [];
    (history || []).forEach(function (k) {
      if (typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k)
          && !seen[k]) { seen[k] = true; out.push(k); }
    });
    out.sort();
    return out;
  }
  // Record today; returns the (possibly unchanged) history plus
  // whether today was newly added, the consecutive-day streak
  // ending today, this month's login count and a milestone
  // (7 / 30 / 100 consecutive days) when one is reached today.
  function recordLoginDay(history, nowMs) {
    var today = loginDateKey(nowMs);
    var days = normalizeLoginHistory(history);
    var isNew = days.indexOf(today) < 0;
    if (isNew) { days.push(today); days.sort(); }
    var set = {};
    days.forEach(function (k) { set[k] = true; });
    var streak = 0;
    var cursor = new Date(nowMs);
    cursor.setHours(12, 0, 0, 0); // noon: DST-safe day stepping
    while (set[loginDateKey(cursor.getTime())]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    var prefix = today.slice(0, 7);
    var monthCount = days.filter(function (k) {
      return k.slice(0, 7) === prefix;
    }).length;
    var milestone = (streak === 7 || streak === 30 || streak === 100)
      ? streak : 0;
    return { history: days, today: today, isNew: isNew,
      streak: streak, monthCount: monthCount, milestone: milestone };
  }
  // Calendar cells for the month containing nowMs: leading blanks
  // (null) so day 1 lands on its weekday (Sunday-first), then one
  // cell per day with logged / today / future flags.
  function loginCalendar(history, nowMs) {
    var set = {};
    normalizeLoginHistory(history).forEach(function (k) {
      set[k] = true;
    });
    var d = new Date(nowMs);
    var year = d.getFullYear(), month = d.getMonth();
    var first = new Date(year, month, 1);
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var todayKey = loginDateKey(nowMs);
    var cells = [];
    for (var i = 0; i < first.getDay(); i++) cells.push(null);
    for (var day = 1; day <= daysInMonth; day++) {
      var key = loginDateKey(new Date(year, month, day, 12).getTime());
      cells.push({ day: day, key: key, logged: !!set[key],
        today: key === todayKey, future: key > todayKey });
    }
    return { year: year, month: month + 1, cells: cells };
  }

  var RELEASE_NOTES = [
    { versionCode: 110, versionName: "1.1.0", notes: [
      "楽曲を大幅に増やし、グループ別・ユニット/ソロ別に収録しました",
      "楽曲ページに検索・お気に入り曲・再生リスト（全曲/グループ別/お気に入り）を追加",
      "シャッフル／リピート（なし・全曲・1曲）、次に流れる曲の表示、再生履歴を追加",
      "音楽バーに進捗バー（シーク可能）とお気に入りボタンを追加",
      "MVモード／ジャケット写真モードの切替を追加",
      "端末内音楽ファイル再生（FLAC/MP3等）と10バンドEQ・クロスフィード・音量正規化を追加",
      "設定で音楽ソース（YouTube／Spotify／Apple Music）を切替可能に"
    ] },
    { versionCode: 100, versionName: "1.0.0", notes: [
      "ラブライブ！info 初版。掲示板・メンバー・予定表・楽曲・お気に入り・設定",
      "ログインスタンプ、音楽バー、Web経由アップデートに対応"
    ] }
  ];
  var RELEASE_NOTES_BASELINE = 0;
  function pendingReleaseNotes(lastShownCode, currentCode) {
    var last = Number.isInteger(lastShownCode)
      ? lastShownCode : RELEASE_NOTES_BASELINE;
    var cur = Number.isInteger(currentCode) ? currentCode : 0;
    return RELEASE_NOTES.filter(function (e) {
      return e.versionCode > last && e.versionCode <= cur;
    });
  }

  // ---- Web (OTA) updates (EPISODE STORE manifest format) ----
  var UPDATE_WEB_FILES = ["index.html", "logic.js", "roster.js",
    "birthdays.js"];
  function isHttpsUrl(url) {
    if (typeof url !== "string") return false;
    var m = url.match(/^https:\/\/([^\/?#@\s]+)([\/?#]\S*)?$/i);
    return !!m && m[1].indexOf(".") >= 0;
  }
  function isSha256Hex(v) {
    return typeof v === "string" && /^[0-9a-f]{64}$/i.test(v);
  }
  // Validate a parsed manifest. Returns {ok, errors[], manifest}
  // with a normalised copy (unknown fields dropped). Any doubt
  // (http URL, unknown file, missing hash, bad version) rejects
  // the whole manifest: a broken update must never be applied.
  function validateUpdateManifest(raw) {
    var errors = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      return { ok: false, errors: ["manifest is not an object"] };
    if (raw.schemaVersion !== 1) errors.push("schemaVersion must be 1");
    var out = { schemaVersion: 1, web: null, apk: null };
    if (raw.web != null) {
      var w = raw.web, web = { files: [] };
      if (!Number.isInteger(w.versionCode) || w.versionCode <= 0)
        errors.push("web.versionCode must be a positive integer");
      else web.versionCode = w.versionCode;
      web.versionName = typeof w.versionName === "string"
        ? w.versionName.slice(0, 40) : "";
      web.releaseNotes = typeof w.releaseNotes === "string"
        ? w.releaseNotes.slice(0, 1000) : "";
      web.minAppVersionCode = Number.isInteger(w.minAppVersionCode)
        ? w.minAppVersionCode : 0;
      if (!Array.isArray(w.files) || !w.files.length)
        errors.push("web.files must be a non-empty array");
      else {
        var seen = {};
        w.files.forEach(function (f) {
          if (!f || UPDATE_WEB_FILES.indexOf(f.path) < 0) {
            errors.push("web file not allowed: "
              + (f && f.path)); return;
          }
          if (seen[f.path]) {
            errors.push("duplicate web file: " + f.path); return;
          }
          seen[f.path] = true;
          if (!isHttpsUrl(f.url))
            errors.push("web file url must be https: " + f.path);
          if (!isSha256Hex(f.sha256))
            errors.push("web file sha256 invalid: " + f.path);
          web.files.push({ path: f.path, url: f.url,
            sha256: String(f.sha256 || "").toLowerCase() });
        });
      }
      out.web = web;
    }
    if (raw.apk != null) {
      var a = raw.apk, apk = {};
      if (!Number.isInteger(a.versionCode) || a.versionCode <= 0)
        errors.push("apk.versionCode must be a positive integer");
      else apk.versionCode = a.versionCode;
      apk.versionName = typeof a.versionName === "string"
        ? a.versionName.slice(0, 40) : "";
      if (!isHttpsUrl(a.url)) errors.push("apk.url must be https");
      else apk.url = a.url;
      if (a.sha256 != null && !isSha256Hex(a.sha256))
        errors.push("apk.sha256 invalid");
      apk.sha256 = isSha256Hex(a.sha256)
        ? a.sha256.toLowerCase() : "";
      apk.releaseNotes = typeof a.releaseNotes === "string"
        ? a.releaseNotes.slice(0, 1000) : "";
      out.apk = apk;
    }
    if (!out.web && !out.apk)
      errors.push("manifest has neither web nor apk update");
    return { ok: errors.length === 0, errors: errors,
      manifest: errors.length === 0 ? out : null };
  }
  // Decide what to do with a validated manifest.
  // current: {appVersionCode, webVersionCode} (webVersionCode is
  // the applied OTA version, 0 = bundled assets only). A web
  // update that needs a newer APK than installed is not applied
  // over the air; it is reported as needing the APK instead.
  function decideUpdate(manifest, current) {
    var appCode = (current && current.appVersionCode) || 0;
    var webCode = (current && current.webVersionCode) || 0;
    var res = { webUpdate: null, apkUpdate: null,
      webNeedsNewerApp: false };
    if (!manifest) return res;
    if (manifest.apk && manifest.apk.versionCode > appCode)
      res.apkUpdate = manifest.apk;
    if (manifest.web && manifest.web.versionCode > webCode) {
      if (manifest.web.minAppVersionCode > appCode) {
        res.webNeedsNewerApp = true;
        // If no explicit apk entry was given, still surface the
        // web release notes as an APK-needed notice.
        if (!res.apkUpdate) res.apkUpdate = {
          versionCode: manifest.web.minAppVersionCode,
          versionName: manifest.web.versionName,
          url: "", sha256: "",
          releaseNotes: manifest.web.releaseNotes };
      } else res.webUpdate = manifest.web;
    }
    return res;
  }


  var api = {
    GROUPS: GROUPS, groupById: groupById,
    groupVisible: groupVisible, groupsMentioned: groupsMentioned,
    textVisible: textVisible,
    stripTags: stripTags, absolutize: absolutize,
    parseOfficialNews: parseOfficialNews,
    classifyNews: classifyNews,
    extractEventDates: extractEventDates,
    upcomingEvents: upcomingEvents, daysLeftLabel: daysLeftLabel,
    parseMemberImages: parseMemberImages,
    upcomingBirthdays: upcomingBirthdays,
    normalizeSearchText: normalizeSearchText,
    memberMatchesSearch: memberMatchesSearch,
    buildSchedule: buildSchedule, nowLineRatio: nowLineRatio,
    songKey: songKey, filterMusicPool: filterMusicPool,
    pickNextSong: pickNextSong,
    songMatchesSearch: songMatchesSearch,
    filterSongs: filterSongs, shuffleArray: shuffleArray,
    buildQueue: buildQueue, advanceQueue: advanceQueue,
    nextQueuedId: nextQueuedId, formatTime: formatTime,
    EQ_BANDS: EQ_BANDS, EQ_PRESETS: EQ_PRESETS,
    clampEqGain: clampEqGain, normalizeEqGains: normalizeEqGains,
    isAudioFileName: isAudioFileName,
    trackTitleFromFileName: trackTitleFromFileName,
    crossfadeGains: crossfadeGains,
    bulletinIsRead: bulletinIsRead, pruneReadMap: pruneReadMap,
    loginDateKey: loginDateKey,
    normalizeLoginHistory: normalizeLoginHistory,
    recordLoginDay: recordLoginDay, loginCalendar: loginCalendar,
    RELEASE_NOTES: RELEASE_NOTES,
    RELEASE_NOTES_BASELINE: RELEASE_NOTES_BASELINE,
    pendingReleaseNotes: pendingReleaseNotes,
    UPDATE_WEB_FILES: UPDATE_WEB_FILES,
    isHttpsUrl: isHttpsUrl,
    validateUpdateManifest: validateUpdateManifest,
    decideUpdate: decideUpdate
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LoveLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
