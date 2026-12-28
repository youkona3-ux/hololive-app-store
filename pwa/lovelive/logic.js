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
  // Official image URLs sometimes come as an image.php proxy
  // (.../image.php?img_path=/lovelive/jp/...jpeg). The proxy
  // answers with an HTML page (wrong content type) outside the
  // official site, so <img> shows a broken icon. The img_path /
  // path value is the real file path on lovelive-anime.jp and
  // loads directly as an image (verified 2026-12-18).
  function normalizeOfficialImageUrl(url) {
    var m = String(url || "").match(
      /^https:\/\/www\.lovelive-anime\.jp\/[^?]*image\.php\?(?:[^&]*&)*(?:img_path|path)=([^&]+)/i);
    if (!m) return url;
    var p;
    try { p = decodeURIComponent(m[1]); } catch (e) { p = m[1]; }
    if (p.charAt(0) !== "/") p = "/" + p;
    return "https://www.lovelive-anime.jp" + p;
  }
  function absolutize(url, baseUrl) {
    if (!url) return "";
    url = decodeEntities(url).trim();
    if (/^https:\/\//i.test(url)) return normalizeOfficialImageUrl(url);
    if (/^\/\//.test(url)) return normalizeOfficialImageUrl("https:" + url);
    try {
      return normalizeOfficialImageUrl(new URL(url, baseUrl).href);
    } catch (e) { return ""; }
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
  // Detailed event category for display. "ラブライブ！" itself
  // must not match the ライブ (live concert) keyword.
  function classifyEventCategory(title, officialCategory) {
    var raw = String(title || "");
    var t = raw.replace(/ラブライブ[！!]?/g, "")
      .replace(/イキヅライブ[！!]?/g, "")
      .replace(/ぬいライブ[！!]?/g, "")
      .replace(/LoveLive!?\s*(?:Tour|ツアー)/gi, "ライブツアー")
      .replace(/LoveLive!?/gi, "");
    var off = String(officialCategory || "");
    function ticket() {
      return /申込|抽選|受付期間|先行受付|チケット/.test(t)
        && !/ムビチケ/.test(t);
    }
    function cafe() {
      return /コラボカフェ|カフェ.*コラボ|コラボ.*カフェ|キャラCAF|キッチンカー/i.test(t);
    }
    function exhibit() {
      return /展示|展覧会|ポップアップ|POP\s?UP|掲出/i.test(t);
    }
    // The official subcategory is authoritative; the title only
    // refines it (e.g. a グッズ article about a movie is not 映画).
    if (off === "グッズ" || off === "キャンペーン") {
      if (ticket()) return "チケット申込";
      if (cafe()) return "コラボカフェ";
      if (exhibit()) return "展示";
      if (/コラボマッチ|フェス|開催決定/.test(t)
          && !/キャンペーン/.test(t)) return "イベント";
      if (/発売|リリース|予約開始|販売開始|通販開始|予約受付/.test(t))
        return "発売日";
      return off === "キャンペーン" ? "キャンペーン" : "グッズ";
    }
    if (off === "キャスト配信/ラジオ" || off === "アニメ放送/配信")
      return "配信・生放送";
    if (off === "音楽商品" || off === "アニメ映像商品"
        || off === "キャスト映像商品" || off === "ブック")
      return "発売日";
    if (off === "劇場") return "映画";
    if (off === "メディア")
      return /生放送|配信|ラジオ|放送/.test(t) ? "配信・生放送" : "メディア";
    if (off === "ゲーム") return "ゲーム";
    // ライブ/イベント, ご当地情報, その他, or no official category:
    // classify from the title.
    if (ticket()) return "チケット申込";
    if (/オーケストラ|Orchestra|交響楽団/i.test(t)) return "オーケストラ";
    if (/ミュージカル/.test(t)) return "ミュージカル";
    if (/朗読劇|演劇|舞台(?!挨拶)/.test(t)) return "舞台";
    if (/映画|劇場版|上映|ムビチケ|舞台挨拶|公開記念/.test(t))
      return "映画";
    if (cafe()) return "コラボカフェ";
    if (exhibit()) return "展示";
    if (/生放送|配信|ニコ生|ラジオ|放送/.test(t)) return "配信・生放送";
    if (/ライブ|公演|コンサート|ツアー/.test(t)) return "ライブ";
    if (/フェス|ファンミーティング|イベント|コラボマッチ|開催決定|開催！|開催!|まつり|祭り/.test(t)
        || off === "ライブ/イベント" || off === "ご当地情報")
      return "イベント";
    if (/発売|リリース|予約開始|販売開始|通販開始|予約受付/.test(t))
      return "発売日";
    if (/グッズ|商品|くじ|コラボ/.test(t)) return "グッズ";
    if (/キャンペーン/.test(t)) return "キャンペーン";
    if (/CD|Blu-ray|DVD|楽曲|シングル|アルバム|音楽/.test(t))
      return "音楽";
    if (/アニメ|メディア|出演/.test(t)) return "メディア";
    return "NEWS";
  }
  // Coarse category kept for home sections / notifications.
  function classifyNews(title, officialCategory) {
    var off = String(officialCategory || "");
    var detail = classifyEventCategory(title, off);
    if (off === "グッズ" || off === "キャンペーン") return "グッズ";
    if (off === "音楽商品") return "音楽";
    if (off === "アニメ映像商品" || off === "キャスト映像商品"
        || off === "ブック") return "メディア";
    if (off === "劇場" || off === "ライブ/イベント"
        || off === "ご当地情報") return "イベント";
    if (off === "キャスト配信/ラジオ" || off === "アニメ放送/配信")
      return "配信";
    if (detail === "配信・生放送") return "配信";
    if (detail === "グッズ" || detail === "キャンペーン") return "グッズ";
    if (detail === "発売日")
      return /グッズ|商品/.test(String(title || "")) ? "グッズ" : "音楽";
    if (detail === "音楽") return "音楽";
    if (detail === "メディア" || detail === "ゲーム") return "メディア";
    if (detail === "NEWS") return "NEWS";
    return "イベント"; // ライブ/映画/展示/コラボカフェ/チケット申込 etc.
  }
  var SERIES_GROUPS = {
    "ラブライブ！": "muse", "サンシャイン!!": "aqours",
    "虹ヶ咲学園": "nijigasaki", "スーパースター!!": "liella",
    "蓮ノ空女学院": "hasunosora", "イキヅライブ！": "ikizurai",
    "幻日のヨハネ": "aqours"
  };
  function newsItemFromParts(parts, baseUrl) {
    var title = stripTags(parts.title || "");
    if (title.length < 6 || !parts.href) return null;
    var href = absolutize(parts.href, baseUrl);
    if (!href || !/lovelive-anime\.jp/.test(href)) return null;
    var officialCategory = stripTags(parts.officialCategory || "");
    var series = stripTags(parts.series || "");
    var groups = groupsMentioned(title + " " + (parts.hashtags || ""));
    if (SERIES_GROUPS[series]
        && groups.indexOf(SERIES_GROUPS[series]) < 0)
      groups.push(SERIES_GROUPS[series]);
    return {
      title: title, url: href,
      publishedAt: parts.publishedAt || 0,
      category: classifyNews(title, officialCategory),
      eventCategory: classifyEventCategory(title, officialCategory),
      officialCategory: officialCategory, series: series,
      image: parts.image ? absolutize(parts.image, baseUrl) : "",
      groups: groups
    };
  }
  function imgSrcFromTag(tag) {
    var m = String(tag || "").match(
      /(?:data-splide-lazy|data-src|src)=["']([^"']+)["']/i);
    if (m) return m[1];
    m = String(tag || "").match(/srcset=["']([^"'\s,]+)/i);
    return m ? m[1] : "";
  }
  function firstNewsImage(block) {
    var imgs = String(block || "").match(/<img\b[^>]*>/gi) || [];
    var fallback = "";
    for (var i = 0; i < imgs.length; i++) {
      var src = imgSrcFromTag(imgs[i]);
      if (!src || /\/images\/common\//.test(src)) continue;
      if (/\/lovelive\/jp\/(news|banner)\//.test(src)) return src;
      if (!fallback) fallback = src;
    }
    return fallback;
  }
  function parseCardBlock(block, baseUrl) {
    var hrefM = block.match(
      /href=["']([^"']*\/news\/\d+_\d+\.html[^"']*)["']/i);
    if (!hrefM) return null;
    var titleM = block.match(
      /class=["'][^"']*(?:c-card__title|p-newslist__title)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    var publishedAt = 0;
    var dtM = block.match(/datetime=["'](20\d{2})-(\d{1,2})-(\d{1,2})["']/);
    if (dtM) publishedAt = new Date(+dtM[1], +dtM[2] - 1, +dtM[3], 12).getTime();
    else {
      var yM = block.match(/class=["']year["']\s+datetime=["'](20\d{2})["']/);
      var dM = block.match(/class=["']date["']\s+datetime=["'](\d{1,2})-(\d{1,2})["']/);
      if (yM && dM)
        publishedAt = new Date(+yM[1], +dM[1] - 1, +dM[2], 12).getTime();
      else publishedAt = parseNewsDate(stripTags(block));
    }
    var subM = block.match(
      /c-category__subcategory[^>]*>\s*(?:<span>)?([^<]+)/i);
    var serM = block.match(/c-category__series[^>]*>([^<]+)/i);
    var tags = [];
    var tagRe = /href=["']\/news\/\?freeword=[^"']*["'][^>]*>([^<]+)</gi, tm;
    while ((tm = tagRe.exec(block)) !== null) tags.push(tm[1]);
    return newsItemFromParts({
      href: hrefM[1], title: titleM ? titleM[1] : "",
      publishedAt: publishedAt,
      officialCategory: subM ? subM[1] : "",
      series: serM ? serM[1] : "",
      hashtags: tags.join(" "), image: firstNewsImage(block)
    }, baseUrl);
  }
  // Official list structure (verified 2026-12-18 on the live
  // site): /news/ cards are <li class="c-card p-articlelist__item">
  // with a separate image anchor and a "detailwrap" anchor holding
  // date / subcategory / series / title; the top page uses
  // <li class="p-info__item"> + p-newslist__* (no image). Parse
  // per card so image, date and official category stay together.
  // Hashtag links (/news/?freeword=...) are not articles.
  function parseOfficialNews(html, baseUrl) {
    var src = String(html || "");
    var items = [], seen = {};
    function add(item) {
      if (!item) return;
      var prev = seen[item.url];
      if (!prev) { seen[item.url] = item; items.push(item); return; }
      if (!prev.image && item.image) prev.image = item.image;
      if (!prev.publishedAt && item.publishedAt)
        prev.publishedAt = item.publishedAt;
      if (!prev.officialCategory && item.officialCategory) {
        prev.officialCategory = item.officialCategory;
        prev.category = item.category;
        prev.eventCategory = item.eventCategory;
      }
      if (!prev.series && item.series) prev.series = item.series;
    }
    var starts = [];
    var cardRe = /p-articlelist__item|p-info__item/g, cm;
    while ((cm = cardRe.exec(src)) !== null) starts.push(cm.index);
    for (var i = 0; i < starts.length; i++) {
      var blockEnd = i + 1 < starts.length
        ? starts[i + 1] : starts[i] + 6000;
      var tail = src.slice(starts[i], blockEnd);
      var cut = tail.search(/p-info__more|p-series|p-pagination|p-articlelist__pager/);
      var block = cut > 0 ? tail.slice(0, cut) : tail;
      add(parseCardBlock(block, baseUrl));
    }
    if (!items.length) {
      // Fallback for other layouts: article anchors only, merging
      // an image-only anchor with the text anchor of the same URL.
      var byUrl = {};
      var re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, m;
      while ((m = re.exec(src)) !== null) {
        if (!/\/news\/\d+_\d+\.html|detail\.php/i.test(m[1])) continue;
        var href = absolutize(m[1], baseUrl);
        if (!href || !/lovelive-anime\.jp/.test(href)) continue;
        var rec = byUrl[href] || (byUrl[href] = { href: m[1] });
        var img = firstNewsImage(m[2]);
        if (img && !rec.image) rec.image = img;
        var text = stripTags(m[2]);
        if (text.length >= 6 && (!rec.title || text.length > rec.title.length)) {
          rec.publishedAt = parseNewsDate(text);
          rec.title = text
            .replace(/20\d{2}[.\/年\s]+\d{1,2}[.\/月\s]+\d{1,2}日?/g, " ")
            .replace(/^(音楽商品|アニメ映像商品|キャスト映像商品|劇場|アニメ放送・配信|アニメ放送\/配信|キャスト配信・ラジオ|キャスト配信\/ラジオ|ライブ・イベント|ライブ\/イベント|ブック|グッズ|ゲーム|メディア|ご当地情報|キャンペーン|その他|NEWS)\s+/, "")
            .replace(/^(ラブライブ！|サンシャイン!!|虹ヶ咲学園|スーパースター!!|蓮ノ空女学院|イキヅライブ！|幻日のヨハネ|ミュージカル)\s+/, "")
            .replace(/\s+/g, " ").trim();
        }
      }
      Object.keys(byUrl).forEach(function (k) {
        add(newsItemFromParts(byUrl[k], baseUrl));
      });
    }
    items.sort(function (a, b) { return b.publishedAt - a.publishedAt; });
    return items;
  }
  // Article detail page: dates are taken only from labelled
  // fields (【開催日】, 【申込期間】, 発売日: etc.) inside
  // p-article__content, never from related-news dates and never
  // guessed. Also returns the article's official image.
  var DATE_LABEL_RE = /開催|公演|配信|放送|発売|公開|申込|受付|販売|予約|展示|上映|期間|日時|日程/;
  function parseNewsDetail(html, baseUrl, publishedAt) {
    var src = String(html || "");
    var start = src.indexOf("p-article__content");
    var content = start >= 0 ? src.slice(start) : src;
    var end = content.search(/p-article__share|p-article__related/);
    if (end > 0) content = content.slice(0, end);
    var text = stripTags(content.replace(/<br\s*\/?>/gi, "\n"));
    var dates = [], labels = [];
    function collect(label, segment) {
      var found = extractEventDates(segment, publishedAt);
      if (found.length) {
        labels.push({ label: label, dates: found });
        found.forEach(function (d) {
          if (dates.indexOf(d) < 0) dates.push(d);
        });
      }
    }
    var parts = text.split(/【([^】]{1,30})】/);
    for (var i = 1; i < parts.length; i += 2) {
      if (DATE_LABEL_RE.test(parts[i]))
        collect(parts[i], (parts[i + 1] || "")
          .split(/[※□■]/)[0].slice(0, 240));
    }
    var inlineRe = /(開催日時|開催日|開催期間|公演日時|公演日|配信日時|配信日|配信期間|放送日時|放送日|発売日|公開日|申込期間|受付期間|販売期間|予約期間|展示期間|上映期間|掲出期間|実施期間|日時|日程)\s*[:：]?\s*([^\n【※■]{0,90})/g, im;
    while ((im = inlineRe.exec(text)) !== null) collect(im[1], im[2]);
    dates.sort(function (a, b) { return a - b; });
    var image = firstNewsImage(content);
    return { image: image ? absolutize(image, baseUrl) : "",
      eventDates: dates, labels: labels };
  }

  // Live detail pages linked from the official portal top
  // (lovelive-anime.jp): .../live/live_detail.php?...  Only
  // 【日程】/【開催日】/【公演日】 labelled dates are taken as
  // performance dates; ticket 受付期間 etc. are not events.
  function parseLiveDetailLinks(html, baseUrl) {
    var out = [], seen = {}, re = /href=["']([^"']*live_detail\.php[^"']*)["']/gi, m;
    while ((m = re.exec(String(html || ""))) !== null) {
      var href = absolutize(m[1], baseUrl);
      if (!href || !/lovelive-anime\.jp/.test(href) || seen[href]) continue;
      seen[href] = true; out.push(href);
    }
    return out;
  }
  function parseLiveDetailPage(html, url) {
    var src = String(html || "");
    var titleM = src.match(/<title>([^<]+)<\/title>/i);
    var title = titleM ? stripTags(titleM[1]).split(/\s*[|｜]\s*/)[0].trim() : "";
    if (title.length < 6) return null;
    var ogM = src.match(/property=["']og:image["']\s+content=["']([^"']+)["']/i)
      || src.match(/content=["']([^"']+)["']\s+property=["']og:image["']/i);
    var image = ogM ? absolutize(ogM[1], url) : "";
    if (/\/ogp\.(png|jpe?g)$/i.test(image)) image = "";
    var detail = parseNewsDetail(src, url, Date.now());
    var dates = [];
    detail.labels.forEach(function (l) {
      if (/^(日程|開催日|公演日|開催日時|公演日時)/.test(l.label))
        l.dates.forEach(function (d) {
          if (dates.indexOf(d) < 0) dates.push(d);
        });
    });
    dates.sort(function (a, b) { return a - b; });
    return { title: title, url: url, publishedAt: 0,
      category: "イベント", eventCategory: "ライブ",
      officialCategory: "ライブ/イベント", series: "",
      image: image, groups: groupsMentioned(title),
      eventDates: dates };
  }

  // ---- Event dates from news titles ----------------------------
  // Only explicit dates are used; nothing is guessed. A date with
  // no year is taken as the next occurrence on/after publication.
  function validDateMs(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return 0;
    var d = new Date(year, month - 1, day, 12);
    return (d.getFullYear() === year && d.getMonth() === month - 1
      && d.getDate() === day) ? d.getTime() : 0;
  }
  function extractEventDates(title, publishedAt) {
    var t = String(title || "")
      .replace(/[０-９]/g, function (c) {
        return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
      })
      .replace(/[〜～]/g, "~");
    var base = publishedAt ? new Date(publishedAt) : new Date();
    var out = [], prev = null, prevEnd = -100;
    function push(year, month, day) {
      var at = validDateMs(year, month, day);
      if (!at) return null;
      if (out.indexOf(at) < 0) out.push(at);
      return { year: year, month: month, day: day, at: at };
    }
    function inferYear(month, day) {
      var year = base.getFullYear();
      var at = validDateMs(year, month, day);
      if (prev && at && at < prev.at
          && prev.month - month > 6) return prev.year + 1;
      // Announced in December for January: next year. A date
      // already past at publication is a report, not an event.
      if (at && at < base.getTime() - 86400000
          && base.getMonth() - (month - 1) > 6) return year + 1;
      return year;
    }
    var re = /(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日|(\d{1,2})月\s*(\d{1,2})日|(20\d{2})[.\/](\d{1,2})[.\/](\d{1,2})|(\d{1,2})\/(\d{1,2})(?![\d\/])|(?:~|・|、)\s*(\d{1,2})日/g;
    var m;
    while ((m = re.exec(t)) !== null) {
      var before = m.index > 0 ? t[m.index - 1] : "";
      if (/[\d\/]/.test(before)) continue; // part of a longer number
      var rec = null;
      if (m[1]) rec = push(+m[1], +m[2], +m[3]);
      else if (m[4]) rec = push(inferYear(+m[4], +m[5]), +m[4], +m[5]);
      else if (m[6]) rec = push(+m[6], +m[7], +m[8]);
      else if (m[9]) {
        // M/D form: require a plausible month/day and not a
        // fraction-like "1/2" with no date context is still an
        // explicit M/D in official titles (e.g. 12/25(木)).
        if (+m[9] >= 1 && +m[9] <= 12)
          rec = push(inferYear(+m[9], +m[10]), +m[9], +m[10]);
      } else if (m[11] && prev && m.index - prevEnd <= 4) {
        // Range shorthand: 12月25日~27日 / 12月30日~2日 (next month)
        var month = prev.month, year = prev.year, day = +m[11];
        if (day < prev.day) {
          month++;
          if (month > 12) { month = 1; year++; }
        }
        rec = push(year, month, day);
      }
      if (rec) { prev = rec; prevEnd = m.index + m[0].length; }
    }
    return out.sort(function (a, b) { return a - b; });
  }
  // Which articles are worth fetching the detail page for
  // (labelled event dates). Event-like articles first, goods
  // release notices second; articles whose title already has a
  // date go last within their tier.
  function newsDetailCandidates(newsItems, limit) {
    function tier(n) {
      if (n.officialCategory !== "グッズ"
          || ["コラボカフェ", "展示", "チケット申込"]
            .indexOf(n.eventCategory) >= 0) return 1;
      if (n.eventCategory === "発売日") return 2;
      return 3;
    }
    return (newsItems || []).filter(function (n) {
      return tier(n) < 3 && n.url
        && !/live_detail\.php/.test(n.url);
    }).slice().sort(function (a, b) {
      var ta = tier(a), tb = tier(b);
      if (ta !== tb) return ta - tb;
      var da = extractEventDates(a.title, a.publishedAt).length ? 1 : 0;
      var db = extractEventDates(b.title, b.publishedAt).length ? 1 : 0;
      if (da !== db) return da - db;
      return (b.publishedAt || 0) - (a.publishedAt || 0);
    }).slice(0, limit || 14);
  }
  var EVENT_CATEGORIES = ["イベント", "配信", "グッズ", "音楽", "メディア"];
  function upcomingEvents(newsItems, nowMs, limit) {
    var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
    var out = [], seen = {};
    (newsItems || []).forEach(function (n) {
      if (EVENT_CATEGORIES.indexOf(n.category) < 0) return;
      var dates = (n.eventDates && n.eventDates.length)
        ? n.eventDates : extractEventDates(n.title, n.publishedAt);
      dates.forEach(function (at) {
        if (at < today.getTime()) return;
        var key = n.url + "@" + at;
        var coreKey = at + "|" + String(n.title || "")
          .replace(/\s/g, "")
          .replace(/(アーカイブ配信)?のお知らせ.*$/, "").slice(0, 48);
        if (seen[key] || seen[coreKey]) return;
        seen[key] = true; seen[coreKey] = true;
        out.push({ title: n.title, url: n.url, at: at,
          category: n.category,
          eventCategory: n.eventCategory || n.category,
          officialCategory: n.officialCategory || "",
          series: n.series || "",
          publishedAt: n.publishedAt || 0,
          groups: n.groups || [], image: n.image || "" });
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
  // Official alt text separates family/given names with a space
  // for some members (星空 凛, 渡辺 曜, 鐘 嵐珠 ...), so compare
  // with whitespace removed. 鬼塚冬毬 appears as 鬼塚冬鞠 in the
  // official alt (verified on /members/ 2026-12-18).
  var MEMBER_NAME_ALIASES = { "鬼塚冬毬": "鬼塚冬鞠" };
  function normalizeMemberName(name) {
    return String(name || "").replace(/[\s　]+/g, "");
  }
  function parseMemberImages(html, baseUrl, roster) {
    var map = {};
    var imgs = [];
    var re = /<img\b[^>]*>/gi, m;
    while ((m = re.exec(String(html || ""))) !== null) {
      var tag = m[0];
      var src = imgSrcFromTag(tag);
      var alt = (tag.match(/alt=["']([^"']*)["']/i) || [])[1] || "";
      if (src) imgs.push({ src: absolutize(src, baseUrl),
        alt: normalizeMemberName(decodeEntities(alt)) });
    }
    (roster || []).forEach(function (member) {
      var wanted = [normalizeMemberName(member.name)];
      if (MEMBER_NAME_ALIASES[member.name])
        wanted.push(normalizeMemberName(MEMBER_NAME_ALIASES[member.name]));
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i].alt && wanted.indexOf(imgs[i].alt) >= 0) {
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
        category: e.category,
        eventCategory: e.eventCategory || e.category,
        officialCategory: e.officialCategory || "",
        publishedAt: e.publishedAt || 0, image: e.image || "",
        groups: e.groups || [] });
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
  // opts: {group, query, favOnly, favKeys, excludedKeys, settings,
  //        mvFilter: "all" | "mv" (MVあり) | "nomv" (MV無し)}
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
        if (opts.mvFilter === "mv" && s.mv !== true) return false;
        if (opts.mvFilter === "nomv" && s.mv === true) return false;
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


  // ---- Native DSP settings (ARMv8+NEON64 / precision) -----------
  // precision: standard | high | max. use64 defaults ON (64-bit
  // double processing path). Oversampling / FIR only apply above
  // standard. Engine: auto (native if present) | native | web.
  var DSP_DEFAULTS = {
    preset: "flat", gains: EQ_PRESETS.flat.slice(),
    crossfade: 0, fade: 1, normalize: false,
    engine: "auto", precision: "max", use64: true,
    oversample: 4, eqType: "biquad", crossfeed: 0,
    usbDirect: false, replayGain: true
  };
  function normalizeDspSettings(raw) {
    var d = {};
    var src = raw && typeof raw === "object" ? raw : {};
    Object.keys(DSP_DEFAULTS).forEach(function (k) {
      d[k] = src[k] === undefined ? DSP_DEFAULTS[k] : src[k];
    });
    d.gains = normalizeEqGains(d.gains);
    if (["auto", "native", "web"].indexOf(d.engine) < 0) d.engine = "auto";
    if (["standard", "high", "max"].indexOf(d.precision) < 0)
      d.precision = "max";
    d.use64 = d.use64 !== false;
    d.oversample = [1, 2, 4].indexOf(Number(d.oversample)) >= 0
      ? Number(d.oversample) : 4;
    if (["biquad", "fir"].indexOf(d.eqType) < 0) d.eqType = "biquad";
    d.crossfeed = Math.max(0, Math.min(1, Number(d.crossfeed) || 0));
    d.crossfade = Math.max(0, Math.min(10, Number(d.crossfade) || 0));
    d.fade = Math.max(0, Math.min(5, Number(d.fade) || 0));
    d.normalize = !!d.normalize;
    d.usbDirect = !!d.usbDirect;
    d.replayGain = d.replayGain !== false;
    return d;
  }
  // Numeric parameters handed to the native engine.
  function dspNativeParams(d) {
    d = normalizeDspSettings(d);
    var precision = { standard: 0, high: 1, max: 2 }[d.precision];
    return {
      gains: d.gains, precision: precision,
      use64: d.use64, oversample: precision === 0 ? 1 : d.oversample,
      fir: precision > 0 && d.eqType === "fir",
      normalize: d.normalize || d.replayGain,
      crossfeed: d.crossfeed, usbDirect: d.usbDirect, fade: d.fade,
      masterGain: 1.0
    };
  }
  // ReplayGain-style track gain: bring RMS to -18 dBFS, clamped so a
  // quiet track is never boosted into clipping by more than +6 dB.
  function replayGainDb(rms) {
    rms = Number(rms);
    if (!isFinite(rms) || rms <= 0) return 0;
    var db = -18 - 20 * Math.log10(rms);
    return Math.max(-12, Math.min(6, db));
  }
  function engineLabel(engine, nativeAvailable) {
    if (engine === "web") return "Web Audio";
    if (nativeAvailable) return "ARMv8+NEON64（ネイティブ）";
    return "Web Audio（ネイティブ非対応のためフォールバック）";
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

  // MV variants for a song: variantsMap is window.MV_VARIANTS
  // ({mainVideoId: [[label, videoId], ...]}). Returns [] when the
  // song has no alternate MV, else [{label, videoId}, ...] with the
  // main video first.
  function mvVariantsFor(song, variantsMap) {
    if (!song || !variantsMap) return [];
    var list = variantsMap[song.videoId];
    if (!Array.isArray(list) || list.length < 2) return [];
    var out = [], seen = {};
    list.forEach(function (pair) {
      if (!Array.isArray(pair) || pair.length < 2) return;
      var label = String(pair[0] || ""), id = String(pair[1] || "");
      if (!label || !id || seen[id]) return;
      seen[id] = true;
      out.push({ label: label, videoId: id });
    });
    return out.length >= 2 ? out : [];
  }

  var RELEASE_NOTES = [
    { versionCode: 150, versionName: "1.3.20", notes: [
      "PWA版（iPhone等）でMVの全画面表示ボタンを押しても何も反応しなかった不具合を修正しました。iPhoneでは全画面APIが使えないため、画面いっぱいにプレイヤーを表示する方式に切り替え、「全画面終了」ボタンで戻れるようになりました（横向きにすると大きく見えます）"
    ] },
    { versionCode: 149, versionName: "1.3.19", notes: [
      "ジャケット写真モードで大きなジャケット画像と小さいプレイヤーが重なって2重に表示されていた問題を修正しました。別途ジャケット画像を表示せず、YouTubeプレイヤー自体を大きく表示して、MVモード・ジャケット写真モードとも画面上の表示は1つだけになりました（MVバリエーションを選ぶとMV表示になります）"
    ] },
    { versionCode: 148, versionName: "1.3.18", notes: [
      "アプリ内アップデート（APKダウンロード／Web更新の適用）もEPISODE STOREのダウンロード回数に含めるようになりました（同じバージョンは1台の端末で1回だけ数えます）"
    ] },
    { versionCode: 147, versionName: "1.3.17", notes: [
      "ジャケット写真モードに切り替えできない不具合を修正しました（切替ボタンを押しても表示が変わらなくなっていました。ジャケット写真モードではジャケット写真／サムネイルを主表示し、プレイヤーは小さく隅に表示します）"
    ] },
    { versionCode: 146, versionName: "1.3.16", notes: [
      "曲検索・メンバー検索で、入力のたびに1文字ごとに確定されて漢字変換できなかった不具合を修正しました（検索欄を作り直さず結果だけを更新するようになりました）"
    ] },
    { versionCode: 145, versionName: "1.3.15", notes: [
      "MV全画面表示中に、画面右上に半透明の「全画面終了」ボタンを常時表示するようになりました（タップで縦画面に戻ります。戻るボタンでも戻れます）"
    ] },
    { versionCode: 144, versionName: "1.3.14", notes: [
      "MVバリエーションを全数再確認して追加しました（公式YouTubeチャンネル全動画を再走査し、Angelic Angelのアニメーション版など未収録だった215件を追加。合計371曲・824件）",
      "MVを全画面表示できるようになりました（音楽バーの全画面ボタン、横画面対応）",
      "画面上部の音楽バーを縮小表示できるようになり、縮小がデフォルトになりました（展開／縮小ボタンで切替、状態を保持します）"
    ] },
    { versionCode: 143, versionName: "1.3.13", notes: [
      "同じ曲に複数のMVがある場合、音楽バーと楽曲ページで切り替えて表示できるようになりました（スクスタ版／アニメーション版／リリックビデオ／試聴動画／ライブ映像等、公式YouTubeチャンネルで確認できた198曲・436件を収録。例: Snow halationはスクスタ版とアニメーション版を切替可能）",
      "楽曲リストで、MVバリエーションがある曲に「MV×N」バッジを表示するようになりました"
    ] },
    { versionCode: 142, versionName: "1.3.12", notes: [
      "下部メニューのお気に入りアイコンだけを♡に変更しました（未選択は輪郭のみ、選択中は同じ形の塗りつぶし。他のメニューアイコンは既存のままです）"
    ] },
    { versionCode: 141, versionName: "1.3.11", notes: [
      "お気に入りのハートマークを変更しました。選択前は輪郭だけの♡、選択後は同じ形を塗りつぶしたハートで表示します（音楽バー・楽曲リスト・メンバーリスト等すべて統一）"
    ] },
    { versionCode: 140, versionName: "1.3.10", notes: [
      "ジャケット写真モードで画像が2重（大きなジャケット画像＋小さいプレイヤー）に表示されていた問題を修正しました。別途ジャケット画像を表示せず、YouTubeプレイヤー自体を大きく表示して、MVモード・ジャケット写真モードとも画面上の画像は1つだけになりました"
    ] },
    { versionCode: 139, versionName: "1.3.9", notes: [
      "ジャケット写真モードで、プレイヤーをジャケット画像の隅に小さく重ねて表示するようになりました（画像が2つ並んで見えなくなりました）",
      "近日イベント・ライブ・配信やNEWS、メンバーの公式画像が壊れた画像アイコンになっていた問題を修正しました（公式サイトのホットリンク防止で読み込めなかったため、読み込み方法と画像URLを修正。読み込めない場合はプレースホルダ表示になります）"
    ] },
    { versionCode: 138, versionName: "1.3.8", notes: [
      "音楽バーの画像表示を修正しました（MVモードはプレイヤー映像だけ、ジャケット写真モードはジャケット画像を主表示にしてプレイヤーは最小表示。画像が2つ並んで見えなくなりました）",
      "MV／ジャケット写真の切替ボタンが現在のモードを表示するようになり、楽曲ページ側のボタンとも同期しました",
      "音楽バーと楽曲ページのボタンの絵文字を廃止し、ピンク基調の自作SVGアイコンに変更しました"
    ] },
    { versionCode: 137, versionName: "1.3.7", notes: [
      "Web更新が開き直しても適用されない問題を修正しました（取得したらその場で再読み込みして即時反映、アプリに戻ってきた時も再確認、マニフェストのキャッシュ回避）",
      "更新確認の結果・失敗理由を設定画面に表示するようになりました"
    ] },
    { versionCode: 136, versionName: "1.3.6", notes: [
      "画面レイアウトが崩れてヘッダーロゴや音楽バー、ボタンのデザインが表示されなくなっていた問題を修正しました"
    ] },
    { versionCode: 135, versionName: "1.3.5", notes: [
      "APKを更新しても古いWeb更新が残って表示・機能が旧版のままになる問題を修正しました（APKの版以上の古いWeb更新は起動時に自動で破棄し、同梱版を使います）",
      "バージョン表示を、実際に適用されている版（APK／Web更新の新しい方）に合わせて正確に表示するようになりました"
    ] },
    { versionCode: 134, versionName: "1.3.4", notes: [
      "ジャケット写真モードで画像が2つ表示される問題を修正しました（ジャケット画像は1つだけ表示し、プレイヤーは最小表示に整理）",
      "停止・MV・ジャケット写真など音楽バーのボタンを、ラブライブ公式風のピンク基調デザインに統一しました",
      "公式情報とメンバー画像を、公式ポータル（lovelive-anime.jp）と各シリーズ公式ページから取得した同梱データで初回起動直後から表示するようになりました（取得日時を表示。再取得に成功したら更新し、失敗しても同梱データを表示し続けます）",
      "公式ポータル掲載のライブ詳細（虹ヶ咲9th Live等）の公演日もイベント・予定表に表示するようになりました"
    ] },
    { versionCode: 133, versionName: "1.3.3", notes: [
      "ヘッダーと起動画面のロゴを提出ロゴ画像に確実に表示するよう修正しました",
      "起動アニメーションを追加: ロゴが「ラブライブinfo」の順に2秒かけて1文字ずつ表示されます",
      "アプリアイコンをロゴの「ラ」だけの表示に変更しました",
      "メンバー画像と公式情報（NEWS・イベント等）が取得できない問題を修正しました（取得方式の改善・リトライ・部分成功でも表示）"
    ] },
    { versionCode: 132, versionName: "1.3.2", notes: [
      "画面全体が横方向に動いてしまう問題を修正しました（横スクロール防止、絞込み行だけ横スライド可能）"
    ] },
    { versionCode: 131, versionName: "1.3.1", notes: [
      "アプリのロゴを新しいロゴ画像に変更しました（ヘッダーと起動画面）"
    ] },
    { versionCode: 130, versionName: "1.3.0", notes: [
      "ローカル再生の音声処理を強化: ARMv8+NEON64ネイティブDSP（64bit端末）を追加。非対応端末はWeb Audioに自動フォールバック",
      "最高精度モード（CPU最高負荷・64bit浮動小数点・オーバーサンプリング2x/4x・倍精度biquad／線形位相FIR EQ選択・TPDFディザ）を追加。標準／高精度／最高精度を設定で選択できます",
      "「64ビット処理」トグルを追加（デフォルトON）。OFFで32bit処理経路になります",
      "USBダイレクトオーディオ設定を追加（USB DAC検出・状態表示・USB DACへの出力ルーティングとソースサンプルレート維持。完全な排他／ビットパーフェクト転送ではありません）",
      "リプレイゲイン風音量正規化、クロスフィード、フェード、ギャップレスに近い切替を維持。音質・負荷・実機動作は未検証です"
    ] },
    { versionCode: 120, versionName: "1.2.0", notes: [
      "全曲収録を2339曲に拡大（MVあり334曲／MV無し2005曲）",
      "楽曲ページに「MVあり／MV無し」フィルタとMVバッジを追加。MV無し曲はジャケット写真／サムネイル表示で再生できます",
      "楽曲一覧を初期100件＋「もっと表示」にし、長い曲名・メンバー名の省略表示などUI全体のはみ出し・重なりを修正",
      "公式サイトのメンバー画像・NEWS／グッズ画像・イベント情報（ライブ／映画／コラボカフェ／発売日／配信・生放送／チケット申込等）の取得を改善"
    ] },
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
    // 同梱Web(APK)はappCode相当。旧OTAが残っていても
    // APK以下のWebを現在版として扱わない。
    var webCode = Math.max(
      (current && current.webVersionCode) || 0, appCode);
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


  // EPISODE STORE download counting (Abacus counter). The
  // store install button and in-app updates (APK download
  // started / Web OTA update applied) share one counter key.
  // Dedup is per versionCode on this device, across the APK
  // and Web channels: the same version is counted at most
  // once. Record shape: {done:[code...], pending:[code...]}.
  // A send that is not confirmed (offline, HTTP error) stays
  // pending and is retried on a later launch / update check;
  // only a confirmed send moves a code to done, so a retry
  // never re-counts a confirmed send. (If the request reached
  // the server but the response was lost, a retry could in
  // principle count twice; the counter API has no idempotency
  // key, so this is a best-effort approximate count.)
  var DOWNLOAD_COUNTER_NAMESPACE = "youkona3-ux.github.io";
  var DOWNLOAD_COUNTER_KEY = "lovelive-downloads";
  function downloadCounterUrl() {
    return "https://abacus.jasoncameron.dev/hit/"
      + DOWNLOAD_COUNTER_NAMESPACE + "/" + DOWNLOAD_COUNTER_KEY;
  }
  function normalizeDownloadCountRecord(raw) {
    var out = { done: [], pending: [] };
    if (!raw || typeof raw !== "object") return out;
    ["done", "pending"].forEach(function (field) {
      var seen = {};
      (Array.isArray(raw[field]) ? raw[field] : []).forEach(
        function (code) {
          if (Number.isInteger(code) && code > 0 && !seen[code]
              && out.done.indexOf(code) < 0) {
            seen[code] = true; out[field].push(code);
          }
        });
    });
    out.done.sort(function (a, b) { return a - b; });
    out.pending.sort(function (a, b) { return a - b; });
    if (out.done.length > 50) out.done = out.done.slice(-50);
    return out;
  }
  function enqueueDownloadCount(record, versionCode) {
    var rec = normalizeDownloadCountRecord(record);
    if (!Number.isInteger(versionCode) || versionCode <= 0
        || rec.done.indexOf(versionCode) >= 0
        || rec.pending.indexOf(versionCode) >= 0)
      return { record: rec, added: false };
    rec.pending.push(versionCode);
    rec.pending.sort(function (a, b) { return a - b; });
    return { record: rec, added: true };
  }
  function completeDownloadCount(record, versionCode) {
    var rec = normalizeDownloadCountRecord(record);
    rec.pending = rec.pending.filter(function (c) {
      return c !== versionCode;
    });
    if (Number.isInteger(versionCode) && versionCode > 0
        && rec.done.indexOf(versionCode) < 0) {
      rec.done.push(versionCode);
      rec.done.sort(function (a, b) { return a - b; });
      if (rec.done.length > 50) rec.done = rec.done.slice(-50);
    }
    return rec;
  }


  var api = {
    GROUPS: GROUPS, groupById: groupById,
    groupVisible: groupVisible, groupsMentioned: groupsMentioned,
    textVisible: textVisible,
    stripTags: stripTags, absolutize: absolutize,
    normalizeOfficialImageUrl: normalizeOfficialImageUrl,
    parseOfficialNews: parseOfficialNews,
    parseNewsDetail: parseNewsDetail,
    newsDetailCandidates: newsDetailCandidates,
    classifyNews: classifyNews,
    classifyEventCategory: classifyEventCategory,
    extractEventDates: extractEventDates,
    upcomingEvents: upcomingEvents, daysLeftLabel: daysLeftLabel,
    parseMemberImages: parseMemberImages,
    parseLiveDetailLinks: parseLiveDetailLinks,
    parseLiveDetailPage: parseLiveDetailPage,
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
    DSP_DEFAULTS: DSP_DEFAULTS,
    normalizeDspSettings: normalizeDspSettings,
    dspNativeParams: dspNativeParams,
    replayGainDb: replayGainDb, engineLabel: engineLabel,
    bulletinIsRead: bulletinIsRead, pruneReadMap: pruneReadMap,
    loginDateKey: loginDateKey,
    normalizeLoginHistory: normalizeLoginHistory,
    recordLoginDay: recordLoginDay, loginCalendar: loginCalendar,
    mvVariantsFor: mvVariantsFor,
    RELEASE_NOTES: RELEASE_NOTES,
    RELEASE_NOTES_BASELINE: RELEASE_NOTES_BASELINE,
    pendingReleaseNotes: pendingReleaseNotes,
    UPDATE_WEB_FILES: UPDATE_WEB_FILES,
    isHttpsUrl: isHttpsUrl,
    validateUpdateManifest: validateUpdateManifest,
    decideUpdate: decideUpdate,
    DOWNLOAD_COUNTER_NAMESPACE: DOWNLOAD_COUNTER_NAMESPACE,
    DOWNLOAD_COUNTER_KEY: DOWNLOAD_COUNTER_KEY,
    downloadCounterUrl: downloadCounterUrl,
    normalizeDownloadCountRecord: normalizeDownloadCountRecord,
    enqueueDownloadCount: enqueueDownloadCount,
    completeDownloadCount: completeDownloadCount
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LoveLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
