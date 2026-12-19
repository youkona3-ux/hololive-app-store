// Pure logic shared by the UI and the Node test harness.
// No DOM access here.
(function (root) {
  "use strict";

  function stripTags(html) {
    return String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ").trim();
  }

  // Parse the official schedule page (schedule.hololive.tv).
  // The page is server-rendered: day headers like "12/15" and entries
  // linking to YouTube watch pages with "HH:MM <name>" text. We parse
  // tolerantly and return [] when the structure is not recognised, so
  // the UI can honestly show "未取得" instead of inventing data.
  // now: Date used to resolve the year for MM/DD headers.
  function parseScheduleHtml(html, now) {
    if (!html) return [];
    var entries = [];
    var year = now.getFullYear();
    // Tokenise by day headers and youtube links in document order.
    var tokenRe = /(\d{1,2})\/(\d{1,2})\s*(?:\([^)]*\))?|<a[^>]+href="(https?:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{6,}))[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    var cur = null; // {month, day}
    var m;
    var seen = {};
    while ((m = tokenRe.exec(html)) !== null) {
      if (m[1] !== undefined && m[3] === undefined) {
        var mo = parseInt(m[1], 10), da = parseInt(m[2], 10);
        if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) cur = { month: mo, day: da };
        continue;
      }
      if (!cur) continue;
      var url = m[3], videoId = m[4];
      var text = stripTags(m[5]);
      var tm = text.match(/(\d{1,2}):(\d{2})\s*(.*)$/);
      if (!tm) continue;
      var hh = parseInt(tm[1], 10), mm = parseInt(tm[2], 10);
      if (hh > 23 || mm > 59) continue;
      var name = (tm[3] || "").trim();
      // Resolve year: a header far in the past relative to now belongs
      // to next year (e.g. January entries seen in late December).
      var y = year;
      var start = new Date(y, cur.month - 1, cur.day, hh, mm);
      if (start.getTime() < now.getTime() - 180 * 24 * 3600 * 1000) {
        start = new Date(y + 1, cur.month - 1, cur.day, hh, mm);
      }
      var key = videoId + "@" + start.getTime();
      if (seen[key]) continue;
      seen[key] = true;
      entries.push({
        videoId: videoId, url: url, name: name,
        startAt: start.getTime(), source: "official-schedule"
      });
    }
    entries.sort(function (a, b) { return a.startAt - b.startAt; });
    return entries;
  }

  // Classify entries relative to now. A stream is treated as "live"
  // from its scheduled start for liveWindowMin minutes (the official
  // schedule has no end time / live flag, so this is an estimate and
  // the UI labels it as such). Holodex data carries a real status.
  function classify(entries, nowMs, liveWindowMin) {
    var live = [], soon = [], upcoming = [], past = [];
    var win = (liveWindowMin || 180) * 60000;
    entries.forEach(function (e) {
      var st = e.status;
      if (st === "live") { live.push(e); return; }
      if (st === "upcoming") {
        (e.startAt - nowMs <= 60 * 60000 ? soon : upcoming).push(e); return;
      }
      if (st === "past") { past.push(e); return; }
      if (e.startAt <= nowMs && nowMs < e.startAt + win) live.push(e);
      else if (e.startAt > nowMs && e.startAt - nowMs <= 60 * 60000) soon.push(e);
      else if (e.startAt > nowMs) upcoming.push(e);
      else past.push(e);
    });
    return { live: live, soon: soon, upcoming: upcoming, past: past };
  }

  // Build a TV-guide grid: rows are hour slots, each entry placed in
  // its start hour. Returns [{label, hourStart, items:[...]}] covering
  // [dayStart, dayStart+24h). Entries outside the day are dropped.
  function buildGuide(entries, dayStartMs) {
    var rows = [];
    for (var h = 0; h < 24; h++) {
      var hourStart = dayStartMs + h * 3600000;
      var d = new Date(hourStart);
      rows.push({
        hourStart: hourStart,
        label: ("0" + d.getHours()).slice(-2) + ":00",
        items: []
      });
    }
    entries.forEach(function (e) {
      var idx = Math.floor((e.startAt - dayStartMs) / 3600000);
      if (idx >= 0 && idx < 24) rows[idx].items.push(e);
    });
    rows.forEach(function (r) {
      r.items.sort(function (a, b) { return a.startAt - b.startAt; });
    });
    return rows;
  }

  // Notification decision: entries that started within the last
  // windowMin minutes, match the filter, and were not notified yet.
  // filter: {favoritesOnly, favorites:[names], branches:[...] or null}
  // nameToBranch: map name -> branch (may be incomplete).
  function notifyCandidates(entries, nowMs, notifiedKeys, filter, nameToBranch, windowMin) {
    var win = (windowMin || 20) * 60000;
    var out = [];
    entries.forEach(function (e) {
      if (e.startAt > nowMs || nowMs - e.startAt > win) return;
      var key = e.videoId || (e.name + "@" + e.startAt);
      if (notifiedKeys && notifiedKeys[key]) return;
      if (filter && filter.favoritesOnly) {
        var favs = filter.favorites || [];
        var hit = favs.some(function (f) {
          return e.name && (e.name.indexOf(f) >= 0 || f.indexOf(e.name) >= 0);
        });
        if (!hit) return;
      }
      if (filter && filter.branches && filter.branches.length) {
        var br = nameToBranch ? nameToBranch[e.name] : null;
        if (br && filter.branches.indexOf(br) < 0) return;
      }
      out.push(e);
    });
    return out;
  }

  // Extract YouTube channel / X links from an official talent page.
  function parseTalentLinks(html) {
    var result = { youtube: null, channelId: null, x: null, xHandle: null };
    if (!html) return result;
    var yt = html.match(/https?:\/\/(?:www\.)?youtube\.com\/(channel\/(UC[\w-]{20,})|@[\w.-]+)/);
    if (yt) {
      result.youtube = yt[0];
      if (yt[2]) result.channelId = yt[2];
    }
    var xm = html.match(/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?=["'\/\s]|$)/);
    if (xm && ["share", "intent", "home"].indexOf(xm[1]) < 0) {
      result.x = "https://x.com/" + xm[1];
      result.xHandle = xm[1];
    }
    return result;
  }

  // Parse a YouTube channel RSS feed (latest videos).
  function parseYouTubeRss(xml) {
    if (!xml) return [];
    var videos = [];
    var entryRe = /<entry>([\s\S]*?)<\/entry>/g;
    var m;
    while ((m = entryRe.exec(xml)) !== null) {
      var block = m[1];
      var id = (block.match(/<yt:videoId>([\w-]+)<\/yt:videoId>/) || [])[1];
      var title = stripTags((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
      var published = (block.match(/<published>([^<]+)<\/published>/) || [])[1];
      if (!id) continue;
      videos.push({
        videoId: id, title: title,
        url: "https://www.youtube.com/watch?v=" + id,
        // Original thumbnail, referenced as-is (never modified).
        thumbnail: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
        publishedAt: published ? Date.parse(published) : null
      });
    }
    return videos;
  }

  // Normalise a Holodex /live response item.
  function parseHolodexLive(jsonText) {
    var arr;
    try { arr = JSON.parse(jsonText); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];
    return arr.map(function (v) {
      var start = v.start_actual || v.start_scheduled || v.available_at;
      return {
        videoId: v.id,
        url: "https://www.youtube.com/watch?v=" + v.id,
        name: (v.channel && (v.channel.english_name || v.channel.name)) || "",
        title: v.title || "",
        startAt: start ? Date.parse(start) : null,
        status: v.status || null,
        thumbnail: "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg",
        source: "holodex"
      };
    }).filter(function (e) { return e.videoId && e.startAt; });
  }

  function absolutize(url, baseUrl) {
    if (!url) return null;
    url = url.replace(/&amp;/g, "&");
    if (url.indexOf("//") === 0) return "https:" + url;
    if (url.charAt(0) === "/")
      return (baseUrl || "https://hololive.hololivepro.com") + url;
    return url;
  }

  // Extract talent cards (profile link + original image URL) from an
  // official talent list page, in document order. Covers hololive
  // (/talents/<slug>/) and HOLOSTARS (/talent/<slug>/, singular).
  // Images are only referenced by URL, never downloaded into the app
  // or modified. baseUrl resolves relative URLs for that site.
  function parseOfficialTalentCards(html, baseUrl) {
    if (!html) return [];
    var cards = [], bySlug = {};
    var aRe = /<a\b[^>]*href=["']([^"']*\/talents?\/([a-z0-9][a-z0-9-]*)\/?(?:[?#][^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRe.exec(html)) !== null) {
      var slug = m[2], inner = m[3] || "";
      if (slug === "feed") continue;
      // Prefer lazy-load data-src, then src, then srcset / data-srcset.
      var img = inner.match(/<img\b[^>]*\bdata-src=["']([^"']+)["']/i)
        || inner.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)
        || inner.match(/<img\b[^>]*\b(?:data-srcset|srcset)=["']([^"'\s,]+)/i);
      var image = img ? absolutize(img[1], baseUrl) : null;
      // Skip placeholder / theme assets; they are not the talent image.
      if (image && /\/themes\/|placeholder|blank\.|spacer/i.test(image))
        image = null;
      var href = absolutize(m[1], baseUrl);
      if (bySlug[slug]) {
        if (!bySlug[slug].image && image) bySlug[slug].image = image;
        continue;
      }
      var card = { slug: slug, href: href, image: image, text: stripTags(inner) };
      bySlug[slug] = card;
      cards.push(card);
    }
    return cards;
  }

  // Fallback for a talent missing from the list page: the official
  // profile page's og:image is that talent's original list thumbnail.
  // Generic site OGP images are rejected so we never show a wrong
  // picture; returns null then and the UI keeps "公式画像 未取得".
  function parseOfficialProfileImage(html, baseUrl) {
    if (!html) return null;
    var m = html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
    if (!m) return null;
    var image = absolutize(m[1], baseUrl);
    if (/ogp[_-]|og_image|\/themes\//i.test(image)) return null;
    return image;
  }

  // --- Music bar -------------------------------------------------
  // Song source design (honest limits): there is no API-key-free way
  // to enumerate "songs only" from YouTube channels (channel RSS mixes
  // streams/clips, and scraping YouTube pages would violate its
  // terms). Instead the app reads the official hololive music list
  // (hololive.hololivepro.com/music, the same official site already
  // used for the talent list): each entry is a released song with
  // title + singer, and its detail page embeds the official YouTube
  // video when one exists. Entries whose detail page has no YouTube
  // embed (some new singles) are skipped. Albums may embed a crossfade
  // (XFD) or short MV, so those can appear too. A small bundled
  // fallback list (verified official/talent-channel uploads) keeps
  // the bar working when the official list cannot be fetched/parsed.
  var MUSIC_FALLBACK_SONGS = [
    { title: "Shiny Smily Story", artist: "hololive IDOL PROJECT",
      videoId: "68KV7JnrvDo" },
    { title: "Stellar Stellar", artist: "星街すいせい",
      videoId: "a51VH9BYzZA" },
    { title: "Ahoy!! 我ら宝鐘海賊団☆", artist: "宝鐘マリン",
      videoId: "e7VK3pne8N4" }
  ];

  var MUSIC_CATEGORIES = ["ALL", "ALBUM", "SINGLE", "ORIGINAL",
    "IDOL PROJECT"];

  // Parse one page of the official music list. Tolerant: anchors to
  // /music/<id-or-slug>/ whose inner markup carries a heading (title)
  // and a following line (singer). Category/pagination links are
  // excluded. Returns [] when the structure is not recognised so the
  // UI can fall back instead of inventing songs.
  function parseOfficialMusicList(html, baseUrl) {
    if (!html) return [];
    var base = baseUrl || "https://hololive.hololivepro.com";
    var songs = [], seen = {};
    var aRe = /<a\b[^>]*href=["']([^"']*\/music\/([A-Za-z0-9][A-Za-z0-9_-]*)\/?(?:[?#][^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRe.exec(html)) !== null) {
      var url = absolutize(m[1], base);
      if (seen[url]) continue;
      var inner = m[3] || "";
      var head = inner.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i);
      var lines = inner
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, "\n")
        .split("\n")
        .map(function (s) {
          return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
            .replace(/\s+/g, " ").trim();
        })
        .filter(function (s) { return s.length > 0; });
      var title = head ? stripTags(head[1]) : (lines[0] || "");
      if (!title) continue;
      var artist = "";
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line === title) continue;
        if (MUSIC_CATEGORIES.indexOf(line.toUpperCase()) >= 0) continue;
        artist = line;
        break;
      }
      seen[url] = true;
      songs.push({ title: title, artist: artist, url: url });
    }
    return songs;
  }

  // Largest ?paged=N in the list pagination (71 pages when checked
  // 2026-12-16); null when not found.
  function parseOfficialMusicPageCount(html) {
    if (!html) return null;
    var max = null, m;
    var re = /[?&]paged=(\d+)/g;
    while ((m = re.exec(html)) !== null) {
      var n = parseInt(m[1], 10);
      if (max === null || n > max) max = n;
    }
    return max;
  }

  // YouTube video id embedded on an official music detail page
  // (embed / watch / youtu.be forms). Null when the page has no
  // YouTube video; the caller then skips that song.
  function parseOfficialMusicDetail(html) {
    if (!html) return null;
    var m = html.match(
      /youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/)
      || html.match(/youtube\.com\/watch\?[^"' ]*v=([\w-]{6,})/)
      || html.match(/youtu\.be\/([\w-]{6,})/);
    return m ? { videoId: m[1] } : null;
  }

  // --- Home bulletin board (最新ホロライブ情報) -------------------
  // Data source: the official hololive NEWS RSS feed
  // (hololive.hololivepro.com/news/feed/). RSS is published by the
  // official site for syndication, so reading it is the intended use
  // (no scraping of pages not meant for it, no API key needed). The
  // feed carries the latest few items only (5 when checked
  // 2026-12-16); older items live on the official NEWS page, which
  // each bulletin item links to. Thumbnails are the official
  // originals from the feed, referenced as-is, never modified or
  // bundled. Returns [] when the feed cannot be recognised so the UI
  // shows "未取得" instead of inventing news.
  function decodeEntities(s) {
    return String(s || "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
        return String.fromCharCode(parseInt(h, 16));
      })
      .replace(/&#(\d+);/g, function (_, n) {
        return String.fromCharCode(parseInt(n, 10));
      })
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ");
  }

  function parseOfficialNewsFeed(xml) {
    if (!xml) return [];
    var items = [], seen = {};
    var itemRe = /<item>([\s\S]*?)<\/item>/g;
    var m;
    while ((m = itemRe.exec(xml)) !== null) {
      var block = m[1];
      var title = stripTags(decodeEntities(
        (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ""));
      var url = decodeEntities(
        (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "").trim();
      if (!title || !/^https:\/\/hololive\.hololivepro\.com\/news\//.test(url))
        continue;
      if (seen[url]) continue;
      seen[url] = true;
      var pub = (block.match(/<pubDate>([^<]+)<\/pubDate>/) || [])[1];
      var cats = [], cm;
      var catRe = /<category>([\s\S]*?)<\/category>/g;
      while ((cm = catRe.exec(block)) !== null) {
        var c = stripTags(decodeEntities(cm[1]));
        if (c && cats.indexOf(c) < 0) cats.push(c);
      }
      // First image in the description is the article's official
      // thumbnail (original, referenced only).
      var desc = decodeEntities(
        (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || "");
      var img = desc.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
      items.push({
        title: title, url: url,
        publishedAt: pub ? Date.parse(pub) : null,
        categories: cats,
        thumbnail: img ? absolutize(img[1]) : null
      });
    }
    items.sort(function (a, b) {
      return (b.publishedAt || 0) - (a.publishedAt || 0);
    });
    return items;
  }

  // Official NEWS list page (hololive.hololivepro.com/news/?paged=N):
  // 5 items per page with date, title, excerpt and thumbnail. The
  // bulletin reads the first few pages so event announcements older
  // than the RSS feed's latest 5 (e.g. ゆくホロくるホロ announced
  // 2026-11-20, 雪花ラミィ 1st LIVE announced 2026-11-29) are still
  // picked up while their event date is upcoming.
  function parseOfficialNewsList(html) {
    if (!html) return [];
    var items = [], seen = {};
    var aRe = /<a\b[^>]*href=["'](https:\/\/hololive\.hololivepro\.com\/news\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRe.exec(html)) !== null) {
      var url = decodeEntities(m[1]);
      if (seen[url]) continue;
      var inner = m[2] || "";
      var dateM = inner.match(/class=["']date["']>\s*(\d{4})\.(\d{1,2})\.(\d{1,2})/);
      var dt = inner.match(/<dt\b[^>]*>([\s\S]*?)<\/dt>/i);
      if (!dateM || !dt) continue;
      var title = stripTags(decodeEntities(dt[1]))
        .replace(/^\d{4}\.\d{1,2}\.\d{1,2}\s*/, "");
      if (!title) continue;
      var dd = inner.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>/i);
      var img = inner.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
      seen[url] = true;
      items.push({
        title: title, url: url,
        publishedAt: new Date(+dateM[1], +dateM[2] - 1, +dateM[3]).getTime(),
        excerpt: dd ? stripTags(decodeEntities(dd[1])) : "",
        categories: [],
        thumbnail: img ? absolutize(decodeEntities(img[1])) : null
      });
    }
    return items;
  }

  // Event dates mentioned in a NEWS title/excerpt, in text order
  // (title first, then excerpt). Handles 2027年2月26日 and bare
  // 12月31日 (year resolved against the publish date: a date well
  // before publishing belongs to the next year, e.g. a February
  // release announced in December). All dates are returned because
  // an excerpt can mention an earlier ticket-sale date before the
  // event date itself; upcomingEvents picks the earliest date that
  // is today or later, so an event held today is shown as 本日.
  function extractEventDates(title, excerpt, publishedAt) {
    var out = [], seen = {};
    [title || "", excerpt || ""].forEach(function (text) {
      var re = /(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/g, m;
      while ((m = re.exec(text)) !== null) {
        var at;
        if (m[1]) {
          at = new Date(+m[1], +m[2] - 1, +m[3]).getTime();
        } else if (publishedAt) {
          var pub = new Date(publishedAt);
          var cand = new Date(pub.getFullYear(), +m[2] - 1, +m[3]);
          if (cand.getTime() < publishedAt - 7 * 86400000)
            cand = new Date(pub.getFullYear() + 1, +m[2] - 1, +m[3]);
          at = cand.getTime();
        } else continue;
        if (!seen[at]) { seen[at] = true; out.push(at); }
      }
    });
    return out;
  }

  // First stated event date, or null when none is stated; the UI
  // then does not present it as a dated event (no guessing).
  function extractEventDate(title, excerpt, publishedAt) {
    var dates = extractEventDates(title, excerpt, publishedAt);
    return dates.length ? dates[0] : null;
  }

  // Official EVENTS list (hololive.hololivepro.com/events): each
  // entry links to /events/<slug>/ and carries its date(s) as
  // YYYY.M.D in the link text (a range for multi-day / ongoing
  // entries). This list is the reliable source for long-lead solo
  // lives: their NEWS announcement can be months old (e.g. 鷹嶺ルイ
  // 1stライブ announced 2026-10-04, NEWS list page 5, for the
  // 2026-12-16 show), far beyond the NEWS pages the bulletin reads,
  // while the event itself stays on this list until it is held.
  // Thumbnails are official originals, referenced only.
  function parseOfficialEventsList(html) {
    if (!html) return [];
    var items = [], seen = {};
    var aRe = /<a\b[^>]*href=["'](https:\/\/hololive\.hololivepro\.com\/events\/[A-Za-z0-9][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRe.exec(html)) !== null) {
      var url = decodeEntities(m[1]);
      if (seen[url]) continue;
      var inner = m[2] || "";
      // Date parts can be split by markup (2026.<strong>12.16</strong>),
      // which stripTags turns into "2026. 12.16"; rejoin them.
      var text = stripTags(decodeEntities(inner))
        .replace(/(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g, "$1.$2.$3");
      var dates = [], dm;
      var dateRe = /(\d{4})\.(\d{1,2})\.(\d{1,2})/g;
      var firstAt = -1;
      while ((dm = dateRe.exec(text)) !== null) {
        if (firstAt < 0) firstAt = dm.index;
        dates.push(new Date(+dm[1], +dm[2] - 1, +dm[3]).getTime());
      }
      if (!dates.length) continue;
      var title = text.slice(0, firstAt).replace(/\s+/g, " ").trim();
      if (!title) continue;
      var img = inner.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)
        || inner.match(/<img\b[^>]*\bdata-src=["']([^"']+)["']/i);
      seen[url] = true;
      items.push({
        title: title, url: url, excerpt: "", categories: [],
        publishedAt: null, eventAt: dates[0],
        endAt: dates.length > 1 ? dates[dates.length - 1] : null,
        thumbnail: img ? absolutize(decodeEntities(img[1])) : null,
        source: "official-events"
      });
    }
    return items;
  }

  // Event classification for the bulletin: real/stream events,
  // memorial and birthday events, year-end specials. Past-event
  // reports and non-event notices are excluded even if they mention
  // an event, and an explicit upcoming date is required.
  var EVENT_KEYWORDS = /ライブ|LIVE|開催|イベント|ゆくホロ|COUNTDOWN|フェス|EXPO|誕生日|記念|結婚|展示会|スタンプラリー|上映会|学園祭|巡回|カウントダウン/i;
  var EVENT_EXCLUDE = /レポート|速報|リリース決定|サービス開始|お知らせ$|リニューアル|移転|遵守|お願い/;

  // aliasGroups (optional): [[nameJa, nameEn], ...] used to spot the
  // same solo live announced in NEWS (Japanese title) and listed on
  // the official EVENTS page (often an English title), so it is not
  // shown twice. The EVENTS-list entry wins (cleaner title, official
  // event page). Same-day events are included (daysLeft 0 = 本日);
  // only events whose date (or end date, for multi-day entries) is
  // before today are dropped, and past-event reports stay excluded.
  function upcomingEvents(items, nowMs, limit, aliasGroups) {
    var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
    var todayMs = today.getTime();
    var out = [];
    (items || []).forEach(function (n) {
      var at = null, endAt = n.endAt || null;
      if (n.eventAt) {
        // Official EVENTS list entry: date is explicit, no keyword
        // or report filtering needed.
        at = n.eventAt;
      } else {
        var text = n.title + " " + (n.excerpt || "");
        if (!EVENT_KEYWORDS.test(text)) return;
        if (EVENT_EXCLUDE.test(n.title)) return;
        var dates = extractEventDates(n.title, n.excerpt, n.publishedAt)
          .filter(function (d) { return d >= todayMs; })
          .sort(function (a, b) { return a - b; });
        if (!dates.length) return;
        at = dates[0];
        if (dates.length > 1) endAt = dates[dates.length - 1];
      }
      var ongoing = at < todayMs && endAt && endAt >= todayMs;
      if (at < todayMs && !ongoing) return;
      out.push({
        title: n.title, url: n.url, thumbnail: n.thumbnail || null,
        publishedAt: n.publishedAt || null, eventAt: at, endAt: endAt,
        ongoing: !!ongoing, source: n.source || "official-news",
        daysLeft: Math.max(0, Math.round((at - todayMs) / 86400000))
      });
    });
    // De-duplicate: same URL, same normalised title + date, or the
    // same talent's live on the same date from both sources.
    function normTitle(t) {
      return String(t || "").toLowerCase()
        .replace(/[\s　「」『』【】・･:：!！?？@＠\-ー~〜]/g, "");
    }
    function talentOf(title) {
      var hit = null;
      (aliasGroups || []).forEach(function (names) {
        names.forEach(function (name) {
          if (name && title.indexOf(name) >= 0) hit = names[0];
        });
      });
      return hit;
    }
    var deduped = [];
    out.sort(function (a, b) {
      // EVENTS-list entries first so they win de-duplication.
      var sa = a.source === "official-events" ? 0 : 1;
      var sb = b.source === "official-events" ? 0 : 1;
      return sa - sb;
    }).forEach(function (e) {
      var dup = deduped.some(function (k) {
        if (k.url === e.url) return true;
        if (k.eventAt !== e.eventAt) return false;
        if (normTitle(k.title) === normTitle(e.title)) return true;
        var liveRe = /ライブ|LIVE|コンサート|Concert/i;
        if (!liveRe.test(k.title) || !liveRe.test(e.title)) return false;
        var tk = talentOf(k.title), te = talentOf(e.title);
        return !!tk && tk === te;
      });
      if (!dup) deduped.push(e);
    });
    deduped.sort(function (a, b) {
      var ka = a.ongoing ? todayMs : a.eventAt;
      var kb = b.ongoing ? todayMs : b.eventAt;
      return ka - kb || a.eventAt - b.eventAt;
    });
    return limit ? deduped.slice(0, limit) : deduped;
  }

  // --- HOLOSTARS visibility setting ------------------------------
  // The settings checkboxes mean "hide" (hideHolostars /
  // hideHolostarsEn) and are ON by default, so both branches are
  // hidden until the user unchecks them. When hidden, that
  // branch's talents, labels and streams disappear everywhere
  // (talent list, filter chips, live/guide/favourites, bulletin,
  // official channels, notifications, music). Stored data
  // (favourites etc.) is kept and reappears when shown again.
  // Migration: a saved legacy showHolostars / showHolostarsEn
  // boolean is inverted into the new hide flag, so an existing
  // device keeps its current visible/hidden state; only a device
  // with no saved value gets the new hidden-by-default state.
  // The legacy show flags are kept in sync (show = !hide) so a
  // rollback to an older build keeps the same state too.
  function migrateHolostarsSettings(settings) {
    var s = settings || {};
    [["hideHolostars", "showHolostars"],
     ["hideHolostarsEn", "showHolostarsEn"]].forEach(function (pair) {
      if (typeof s[pair[0]] !== "boolean") {
        s[pair[0]] = typeof s[pair[1]] === "boolean" ? !s[pair[1]] : true;
      }
      s[pair[1]] = !s[pair[0]];
    });
    return s;
  }

  function branchHidden(branch, settings) {
    var s = settings || {};
    if (branch === "HOLOSTARS") {
      if (typeof s.hideHolostars === "boolean") return s.hideHolostars;
      if (typeof s.showHolostars === "boolean") return !s.showHolostars;
      return true; // unset: hidden by default
    }
    if (branch === "HOLOSTARS EN") {
      if (typeof s.hideHolostarsEn === "boolean") return s.hideHolostarsEn;
      if (typeof s.showHolostarsEn === "boolean") return !s.showHolostarsEn;
      return true; // unset: hidden by default
    }
    return false;
  }

  function branchVisible(branch, settings) {
    return !branchHidden(branch, settings);
  }

  // True when free text (NEWS / goods / song title, categories)
  // belongs to a hidden branch: it names a hidden talent (Japanese
  // or English name) or the branch label itself. "HOLOSTARS
  // English/EN" counts for EN only; a bare "HOLOSTARS"/"ホロスターズ"
  // counts for JP (and for both when both are hidden).
  function mentionsHiddenBranch(text, settings, roster) {
    var s = settings || {};
    var hideJp = branchHidden("HOLOSTARS", s);
    var hideEn = branchHidden("HOLOSTARS EN", s);
    if (!hideJp && !hideEn) return false;
    var t = String(text || "");
    if (!t) return false;
    if (hideEn && /HOLOSTARS\s*(English|EN)\b/i.test(t)) return true;
    if (hideJp && /HOLOSTARS(?!\s*(English|EN)\b)|ホロスターズ(?!\s*EN)/i.test(t))
      return true;
    return (roster || []).some(function (talent) {
      if (branchVisible(talent.branch, s)) return false;
      return (talent.nameJa && t.indexOf(talent.nameJa) >= 0)
        || (talent.nameEn && t.indexOf(talent.nameEn) >= 0);
    });
  }

  // Nearest upcoming birthdays from the official-profile snapshot
  // (birthdays.js). Feb 29 (ハコス・ベールズ) falls on Mar 1 in
  // non-leap years for countdown purposes; the label stays 2/29.
  function upcomingBirthdays(birthdays, nowMs, limit) {
    var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
    var out = [];
    Object.keys(birthdays || {}).forEach(function (name) {
      var p = String(birthdays[name]).split("/");
      var mo = +p[0], da = +p[1];
      if (!mo || !da) return;
      function at(year) {
        var d = new Date(year, mo - 1, da);
        if (d.getMonth() !== mo - 1) d = new Date(year, mo - 1, da + 1);
        return d;
      }
      var next = at(today.getFullYear());
      if (next.getTime() < today.getTime()) next = at(today.getFullYear() + 1);
      out.push({
        name: name, month: mo, day: da, at: next.getTime(),
        daysLeft: Math.round((next.getTime() - today.getTime()) / 86400000)
      });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return limit ? out.slice(0, limit) : out;
  }

  // Goods: official shop (shop.hololivepro.com, Shopify) public
  // products.json, newest first as returned. Price is the variant
  // price range; image is the official product image referenced
  // as-is. Each item links to its official product page.
  function parseShopProducts(jsonText) {
    var data;
    try { data = JSON.parse(jsonText); } catch (e) { return []; }
    if (!data || !Array.isArray(data.products)) return [];
    return data.products.map(function (p) {
      var prices = (p.variants || []).map(function (v) {
        return parseFloat(v.price);
      }).filter(function (x) { return isFinite(x) && x > 0; });
      return {
        title: p.title || "",
        url: "https://shop.hololivepro.com/products/" + p.handle,
        publishedAt: p.published_at ? Date.parse(p.published_at) : null,
        priceMin: prices.length ? Math.min.apply(null, prices) : null,
        priceMax: prices.length ? Math.max.apply(null, prices) : null,
        image: (p.images && p.images[0] && p.images[0].src) || null
      };
    }).filter(function (p) { return p.title && p.url; });
  }

  // Fisher-Yates shuffle with injectable RNG (tests). Returns a new
  // array; the input is not modified.
  function shuffleArray(arr, rand) {
    var out = (arr || []).slice();
    var r = rand || Math.random;
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }


  // --- Improvements (v1.6.0) ------------------------------------
  // 1) Bulletin urgency: same-day / tomorrow events are pinned at
  // the top of the board with a coloured badge.
  function eventUrgency(event, nowMs) {
    if (!event) return null;
    if (event.ongoing) return "today";
    var d = event.daysLeft;
    if (d === undefined || d === null) {
      var today = new Date(nowMs); today.setHours(0, 0, 0, 0);
      d = Math.round((event.eventAt - today.getTime()) / 86400000);
    }
    if (d <= 0) return "today";
    if (d === 1) return "tomorrow";
    return null;
  }

  // 2) Guide item state relative to now. Without Holodex the end
  // time is unknown, so a started item is "live" only inside the
  // same 3-hour estimate window classify() uses, then "started"
  // (開始済み, end unknown -- never presented as definitely over).
  function guideItemState(entry, nowMs) {
    if (!entry || !entry.startAt) return "upcoming";
    if (entry.status === "live") return "live";
    if (entry.status === "past") return "started";
    if (entry.startAt > nowMs)
      return entry.startAt - nowMs <= 60 * 60000 ? "soon" : "upcoming";
    return nowMs < entry.startAt + 180 * 60000 ? "live" : "started";
  }

  // 3) Favourite pre-notification candidates: favourite streams
  // starting within the next leadMin..windowMin minutes that have
  // not had a pre-notification yet. Keys carry a ":pre" suffix so
  // the 5-minutes-before notice never suppresses (or duplicates)
  // the live-start notice for the same stream.
  function preNotifyCandidates(entries, nowMs, notifiedKeys, favorites,
                               hiddenNames, windowMin) {
    var win = (windowMin || 75) * 60000;
    var out = [];
    (entries || []).forEach(function (e) {
      if (!e.startAt || e.startAt <= nowMs) return;
      if (e.startAt - nowMs > win) return;
      if (e.status === "live" || e.status === "past") return;
      var key = (e.videoId || (e.name + "@" + e.startAt)) + ":pre";
      if (notifiedKeys && notifiedKeys[key]) return;
      var name = e.name || "";
      var hidden = (hiddenNames || []).some(function (h) {
        return h && name && (name.indexOf(h) >= 0 || h.indexOf(name) >= 0);
      });
      if (hidden) return;
      var fav = (favorites || []).some(function (f) {
        return f && name && (name.indexOf(f) >= 0 || f.indexOf(name) >= 0);
      });
      if (!fav) return;
      out.push(e);
    });
    return out;
  }

  // 4) Music history / exclusion. A song key is stable across the
  // official-list entry (url) and its resolved video (videoId).
  function songKey(song) {
    if (!song) return "";
    return song.url || song.videoId
      || ((song.title || "") + "|" + (song.artist || ""));
  }
  // Pool minus excluded songs minus recently played ones. If that
  // would empty the pool, recent songs are allowed back first
  // (exclusions are the user's explicit choice and stay excluded);
  // only when every song is excluded does this return [].
  function filterMusicPool(pool, excludedKeys, recentKeys) {
    var ex = {}, recent = {};
    (excludedKeys || []).forEach(function (k) { ex[k] = true; });
    (recentKeys || []).forEach(function (k) { recent[k] = true; });
    var allowed = (pool || []).filter(function (s) {
      return !ex[songKey(s)];
    });
    var fresh = allowed.filter(function (s) {
      return !recent[songKey(s)];
    });
    return fresh.length ? fresh : allowed;
  }

  // 5) Next stream for a talent detail page: the earliest live or
  // upcoming entry whose name matches the talent (JP or EN).
  function nextStreamFor(entries, talent, nowMs) {
    if (!talent) return null;
    var names = [talent.nameJa, talent.nameEn].filter(Boolean);
    var best = null;
    (entries || []).forEach(function (e) {
      if (!e.startAt || !e.name) return;
      var hit = names.some(function (n) {
        return e.name === n || e.name.indexOf(n) >= 0
          || n.indexOf(e.name) >= 0;
      });
      if (!hit) return;
      var live = e.status === "live"
        || (e.startAt <= nowMs && nowMs < e.startAt + 180 * 60000);
      if (!live && e.startAt <= nowMs) return;
      if (e.status === "past") return;
      if (!best || e.startAt < best.startAt) best = e;
    });
    return best;
  }

  // 6) Talent search: hiragana query matches katakana names and
  // vice versa, romaji matches the English name and the official
  // slug (and its parts, e.g. "pekora", "marine", "lui"), and the
  // given/family name parts match on their own. No invented
  // nicknames: only name parts and the certain romanisation
  // "laplus" for ラプラス・ダークネス (slug la-darknesss).
  function normalizeSearchText(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, function (c) {
        return String.fromCharCode(c.charCodeAt(0) - 0x60);
      })
      .replace(/[\s\u3000・･\-_'’+＋]/g, "");
  }
  function talentSearchKeys(t) {
    var keys = [t.nameJa, t.nameEn, t.slug, t.group, t.branch];
    [t.nameJa, t.nameEn, t.slug].forEach(function (name) {
      String(name || "").split(/[\s・･\-]/).forEach(function (part) {
        if (part) keys.push(part);
      });
    });
    if (t.slug === "la-darknesss") keys.push("laplus", "らぷらす");
    return keys.map(normalizeSearchText).filter(Boolean);
  }
  function talentMatchesSearch(t, query) {
    var q = normalizeSearchText(query);
    if (!q) return true;
    return talentSearchKeys(t).some(function (k) {
      return k.indexOf(q) >= 0;
    });
  }

  // 7) Elapsed label for a live card, from the scheduled start
  // (an estimate without Holodex; the UI says 開始時刻から).
  function elapsedLabel(startAt, nowMs) {
    if (!startAt || nowMs < startAt) return "";
    var min = Math.floor((nowMs - startAt) / 60000);
    if (min < 1) return "開始直後";
    if (min < 60) return "約" + min + "分経過";
    var h = Math.floor(min / 60), m = min % 60;
    return "約" + h + "時間" + (m ? m + "分" : "") + "経過";
  }

  // 8) Bulletin read state: readMap url -> read-at ms. Unread
  // NEWS / goods get a NEW badge; read ones are muted + 既読.
  function bulletinIsRead(readMap, url) {
    return !!(readMap && url && readMap[url]);
  }
  function pruneReadMap(readMap, limit) {
    var keys = Object.keys(readMap || {});
    var max = limit || 300;
    if (keys.length <= max) return readMap || {};
    keys.sort(function (a, b) { return readMap[b] - readMap[a]; });
    var out = {};
    keys.slice(0, max).forEach(function (k) { out[k] = readMap[k]; });
    return out;
  }

  // 11) Favourite talents whose birthday is today (for the notice
  // pinned at the top of the bulletin). Feb 29 follows the same
  // Mar 1 rule as upcomingBirthdays in non-leap years.
  function todaysFavoriteBirthdays(birthdays, favorites, nowMs) {
    var fav = {};
    (favorites || []).forEach(function (n) { fav[n] = true; });
    return upcomingBirthdays(birthdays, nowMs, 0).filter(function (b) {
      return b.daysLeft === 0 && fav[b.name];
    });
  }

  // 12) Login stamp: one stamp per local calendar day (device
  // date, day rolls over at 00:00). History is an array of
  // "YYYY-MM-DD" keys kept on-device across months. Pure helpers
  // so streak / month count / calendar are unit-testable.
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

  // 13) Web (OTA) updates. The app checks an update manifest
  // (JSON, https only). Web assets that can be replaced safely
  // (text files only: index.html / logic.js / roster.js /
  // birthdays.js) are downloaded, SHA-256 verified and applied
  // from the next launch; anything that needs a new APK
  // (native code, permissions, bundled images) is announced
  // with a popup after the login stamp instead. Pure helpers
  // so manifest validation / update decisions are unit-testable.

  // Release notes shown once, on the first launch after an
  // update, after the login stamp. Entries are per version;
  // pendingReleaseNotes returns every entry newer than the
  // last shown versionCode (and not newer than the running
  // version), so next time only that version's notes appear.
  // The feature itself arrived in v1.7.0 with no stored value,
  // so a missing last-shown value defaults to 152 (v1.5.2):
  // the first display covers everything since v1.5.2, exactly
  // once, and later versions show only their own notes.
  var RELEASE_NOTES = [
    { versionCode: 160, versionName: "1.6.0", notes: [
      "掲示板の本日・明日のイベントを一番上に固定し、色付きで強調",
      "配信予定表に現在時刻の線と「まもなく開始」「開始済み」表示",
      "お気に入りタレントの配信は開始5分前にも通知（タレント名・配信タイトル入り）",
      "音楽バーに履歴（直近の曲を繰り返しにくく）と「次から流さない」除外を追加",
      "タレント詳細に次の配信予定（日時・待機所リンク）を表示",
      "検索がひらがな・ローマ字・名前の一部でもヒットするように",
      "配信中カードに開始からの経過時間を表示",
      "掲示板のNEWS・グッズに既読管理（未読NEW／既読は薄く表示）",
      "設定にHolodex未設定時の案内（ライブ中判定は推定であること）を追加",
      "取得失敗時は前回取得時刻付きでキャッシュ表示を明示",
      "お気に入りタレントの誕生日当日は掲示板上部でお知らせ",
      "設定でHOLOSTARS／HOLOSTARS ENの表示を切り替え可能に",
      "告知が数か月前のイベント（ソロライブ等）も掲示板に表示されるよう修正"
    ] },
    { versionCode: 161, versionName: "1.6.1", notes: [
      "ログインスタンプを追加。その日初めて開いたときに1回だけポップアップ表示",
      "今月カレンダーに公式マークのスタンプ（背景透過）が溜まっていきます",
      "連続ログイン日数・今月のログイン日数を表示、7日・30日・100日連続で特別バッジ",
      "本日のイベント・誕生日をログインスタンプと一緒に表示",
      "設定でログインスタンプの表示をOFFにできます（OFFでも履歴は記録）"
    ] },
    { versionCode: 170, versionName: "1.7.0", notes: [
      "HOLOSTARS／HOLOSTARS ENはデフォルトで非表示に（設定のチェックを外すと表示）",
      "Web経由アップデートに対応。Web上で適用できる更新は自動で取得し次回起動から反映",
      "APKが必要な更新はログインスタンプの後に通知ポップアップでお知らせ",
      "アップデート後の最初の起動で、バージョンと更新内容のお知らせを表示"
    ] },
    { versionCode: 171, versionName: "1.7.1", notes: [
      "アップデート確認先URLを内蔵し、設定不要で自動更新確認が始まるようになりました"
    ] }
  ];
  // Next release (version not decided yet; do not show
  // until then): move these notes into RELEASE_NOTES with
  // the decided versionCode/versionName at build time.
  var NEXT_RELEASE_NOTES = [
    "アプリ内アップデート（APKダウンロード／Web更新の適用）もEPISODE STOREのダウンロード回数に含めるようになりました（同じバージョンは1台の端末で1回だけ数えます）"
  ];
  var RELEASE_NOTES_BASELINE = 152;
  function pendingReleaseNotes(lastShownCode, currentCode) {
    var last = Number.isInteger(lastShownCode)
      ? lastShownCode : RELEASE_NOTES_BASELINE;
    var cur = Number.isInteger(currentCode) ? currentCode : 0;
    return RELEASE_NOTES.filter(function (e) {
      return e.versionCode > last && e.versionCode <= cur;
    });
  }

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
  var DOWNLOAD_COUNTER_KEY = "holochube-downloads";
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
    stripTags: stripTags,
    MUSIC_FALLBACK_SONGS: MUSIC_FALLBACK_SONGS,
    parseOfficialMusicList: parseOfficialMusicList,
    parseOfficialMusicPageCount: parseOfficialMusicPageCount,
    parseOfficialMusicDetail: parseOfficialMusicDetail,
    shuffleArray: shuffleArray,
    parseScheduleHtml: parseScheduleHtml,
    classify: classify,
    buildGuide: buildGuide,
    notifyCandidates: notifyCandidates,
    parseTalentLinks: parseTalentLinks,
    parseYouTubeRss: parseYouTubeRss,
    parseHolodexLive: parseHolodexLive,
    parseOfficialTalentCards: parseOfficialTalentCards,
    parseOfficialProfileImage: parseOfficialProfileImage,
    parseOfficialNewsFeed: parseOfficialNewsFeed,
    parseOfficialNewsList: parseOfficialNewsList,
    parseOfficialEventsList: parseOfficialEventsList,
    extractEventDate: extractEventDate,
    extractEventDates: extractEventDates,
    upcomingEvents: upcomingEvents,
    branchVisible: branchVisible,
    branchHidden: branchHidden,
    migrateHolostarsSettings: migrateHolostarsSettings,
    mentionsHiddenBranch: mentionsHiddenBranch,
    upcomingBirthdays: upcomingBirthdays,
    parseShopProducts: parseShopProducts,
    eventUrgency: eventUrgency,
    guideItemState: guideItemState,
    preNotifyCandidates: preNotifyCandidates,
    songKey: songKey,
    filterMusicPool: filterMusicPool,
    nextStreamFor: nextStreamFor,
    normalizeSearchText: normalizeSearchText,
    talentMatchesSearch: talentMatchesSearch,
    elapsedLabel: elapsedLabel,
    bulletinIsRead: bulletinIsRead,
    pruneReadMap: pruneReadMap,
    todaysFavoriteBirthdays: todaysFavoriteBirthdays,
    loginDateKey: loginDateKey,
    normalizeLoginHistory: normalizeLoginHistory,
    recordLoginDay: recordLoginDay,
    loginCalendar: loginCalendar,
    RELEASE_NOTES: RELEASE_NOTES,
    NEXT_RELEASE_NOTES: NEXT_RELEASE_NOTES,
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
  root.HoloLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
