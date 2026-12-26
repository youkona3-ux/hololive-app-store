// イヤホンチェック: 純粋ロジック（テスト可能、OTA対象）
(function (root) {
  "use strict";
  var Data = (typeof require !== "undefined" && typeof module !== "undefined")
    ? require("./roster.js")
    : root.EarphoneData;
  var RATING_ITEMS = Data.RATING_ITEMS, BANDS = Data.BANDS;

  function clampRating(v) {
    v = Math.round(Number(v) || 0);
    return Math.max(0, Math.min(5, v));
  }
  function normalizeRatings(raw) {
    var out = {};
    RATING_ITEMS.forEach(function (it) {
      out[it.id] = clampRating(raw && raw[it.id]);
    });
    return out;
  }
  function normalizeBands(raw) {
    var out = {};
    BANDS.forEach(function (b) {
      out[String(b.hz)] = clampRating(raw && raw[String(b.hz)]);
    });
    return out;
  }
  function averageScore(ratings) {
    var r = normalizeRatings(ratings), sum = 0, n = 0;
    RATING_ITEMS.forEach(function (it) {
      if (it.id === "overall") return;
      if (r[it.id] > 0) { sum += r[it.id]; n++; }
    });
    return n ? Math.round(sum / n * 100) / 100 : 0;
  }
  // 帯域評価から得意帯を判定。未評価(0)は除外。
  function bandProfile(bands) {
    var b = normalizeBands(bands);
    var groups = { low: [], mid: [], high: [] };
    BANDS.forEach(function (band) {
      var v = b[String(band.hz)];
      if (v > 0) groups[band.group].push(v);
    });
    function avg(a) {
      return a.length
        ? Math.round(a.reduce(function (s, x) { return s + x; }, 0)
            / a.length * 100) / 100 : 0;
    }
    var profile = { low: avg(groups.low), mid: avg(groups.mid),
      high: avg(groups.high), rated: 0, tendency: "未評価",
      strongest: null, weakest: null };
    BANDS.forEach(function (band) {
      var v = b[String(band.hz)];
      if (!v) return;
      profile.rated++;
      if (!profile.strongest || v > profile.strongest.value)
        profile.strongest = { hz: band.hz, label: band.label, value: v };
      if (!profile.weakest || v < profile.weakest.value)
        profile.weakest = { hz: band.hz, label: band.label, value: v };
    });
    if (profile.rated >= 3) {
      var vals = [["低域寄り", profile.low], ["中域寄り", profile.mid],
        ["高域寄り", profile.high]]
        .filter(function (x) { return x[1] > 0; })
        .sort(function (a, c) { return c[1] - a[1]; });
      if (vals.length >= 2 && vals[0][1] - vals[1][1] >= 0.5)
        profile.tendency = vals[0][0];
      else if (vals.length) profile.tendency = "バランス型";
    }
    return profile;
  }
  function normalizeRecord(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = String(raw.name || "").trim().slice(0, 80);
    if (!name) return null;
    var price = Math.max(0, Math.round(Number(raw.price) || 0));
    return {
      id: String(raw.id || ("r" + Date.now())),
      name: name, price: price,
      place: String(raw.place || "").trim().slice(0, 80),
      date: String(raw.date || "").slice(0, 10),
      source: String(raw.source || "").trim().slice(0, 80),
      memo: String(raw.memo || "").slice(0, 1000),
      ratings: normalizeRatings(raw.ratings),
      bands: normalizeBands(raw.bands),
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now()
    };
  }
  function normalizeRecords(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = {}, out = [];
    raw.forEach(function (r) {
      var n = normalizeRecord(r);
      if (n && !seen[n.id]) { seen[n.id] = true; out.push(n); }
    });
    return out;
  }
  function rankRecords(records, key) {
    return normalizeRecords(records).slice().sort(function (a, b) {
      var va = key === "average" ? averageScore(a.ratings)
        : (a.ratings[key] || 0);
      var vb = key === "average" ? averageScore(b.ratings)
        : (b.ratings[key] || 0);
      if (vb !== va) return vb - va;
      return averageScore(b.ratings) - averageScore(a.ratings);
    });
  }
  function formatPrice(v) {
    v = Math.max(0, Math.round(Number(v) || 0));
    return v ? "¥" + v.toLocaleString("ja-JP") : "価格未入力";
  }
  // ---- Web OTA (EPISODE STORE manifest) ----
  var UPDATE_WEB_FILES = ["index.html", "logic.js", "roster.js",
    "birthdays.js"];
  function isHttpsUrl(url) {
    if (typeof url !== "string") return false;
    var m = url.match(/^https:\/\/([^/?#@\s]+)([/?#]\S*)?$/i);
    return !!m && m[1].indexOf(".") >= 0;
  }
  function isSha256Hex(v) {
    return typeof v === "string" && /^[0-9a-f]{64}$/i.test(v);
  }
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
            errors.push("web file not allowed: " + (f && f.path)); return;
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
      apk.sha256 = isSha256Hex(a.sha256) ? a.sha256.toLowerCase() : "";
      apk.releaseNotes = typeof a.releaseNotes === "string"
        ? a.releaseNotes.slice(0, 1000) : "";
      out.apk = apk;
    }
    if (!out.web && !out.apk)
      errors.push("manifest has neither web nor apk update");
    return { ok: errors.length === 0, errors: errors,
      manifest: errors.length === 0 ? out : null };
  }
  function decideUpdate(manifest, current) {
    var appCode = (current && current.appVersionCode) || 0;
    var webCode = Math.max((current && current.webVersionCode) || 0,
      appCode);
    var res = { webUpdate: null, apkUpdate: null,
      webNeedsNewerApp: false };
    if (!manifest) return res;
    if (manifest.apk && manifest.apk.versionCode > appCode)
      res.apkUpdate = manifest.apk;
    if (manifest.web && manifest.web.versionCode > webCode) {
      if (manifest.web.minAppVersionCode > appCode) {
        res.webNeedsNewerApp = true;
        if (!res.apkUpdate) res.apkUpdate = {
          versionCode: manifest.web.minAppVersionCode,
          versionName: manifest.web.versionName, url: "",
          sha256: "", releaseNotes: manifest.web.releaseNotes };
      } else res.webUpdate = manifest.web;
    }
    return res;
  }
  // Download counting (Abacus, shared with store install button)
  var DOWNLOAD_COUNTER_NAMESPACE = "youkona3-ux.github.io";
  var DOWNLOAD_COUNTER_KEY = "earphone-downloads";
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

  // ---- Lossless file header parsing (WAV / FLAC) ----
  function parseWavHeader(bytes) {
    if (!bytes || bytes.length < 44) return null;
    function str(o, n) { var t = ""; for (var i = 0; i < n; i++)
      t += String.fromCharCode(bytes[o + i]); return t; }
    function u32(o) { return (bytes[o] | bytes[o+1] << 8
      | bytes[o+2] << 16 | bytes[o+3] << 24) >>> 0; }
    function u16(o) { return bytes[o] | bytes[o+1] << 8; }
    if (str(0, 4) !== "RIFF" || str(8, 4) !== "WAVE") return null;
    var off = 12;
    while (off + 8 <= bytes.length) {
      var id = str(off, 4), size = u32(off + 4);
      if (id === "fmt " && size >= 16 && off + 8 + 16 <= bytes.length) {
        var fmt = u16(off + 8);
        return { format: fmt === 1 ? "WAV (PCM)"
            : fmt === 3 ? "WAV (Float)" : "WAV",
          channels: u16(off + 10), sampleRate: u32(off + 12),
          bitsPerSample: u16(off + 22) };
      }
      if (size <= 0) break;
      off += 8 + size + (size % 2);
    }
    return null;
  }
  function parseFlacHeader(bytes) {
    if (!bytes || bytes.length < 42) return null;
    if (!(bytes[0] === 0x66 && bytes[1] === 0x4C
        && bytes[2] === 0x61 && bytes[3] === 0x43)) return null;
    // First metadata block must be STREAMINFO (type 0, 34 bytes)
    if ((bytes[4] & 0x7F) !== 0) return null;
    var o = 8; // STREAMINFO start
    var sampleRate = (bytes[o+10] << 12) | (bytes[o+11] << 4)
      | (bytes[o+12] >> 4);
    var channels = ((bytes[o+12] >> 1) & 0x7) + 1;
    var bps = (((bytes[o+12] & 1) << 4) | (bytes[o+13] >> 4)) + 1;
    if (!sampleRate) return null;
    return { format: "FLAC", channels: channels,
      sampleRate: sampleRate, bitsPerSample: bps };
  }
  function parseAudioHeader(bytes) {
    return parseFlacHeader(bytes) || parseWavHeader(bytes);
  }
  function formatAudioInfo(info) {
    if (!info) return "";
    var khz = info.sampleRate % 1000 === 0
      ? (info.sampleRate / 1000) + "kHz"
      : (info.sampleRate / 1000) + "kHz";
    return info.format + " / " + khz + " / "
      + info.bitsPerSample + "bit / "
      + (info.channels === 2 ? "ステレオ"
        : info.channels + "ch");
  }
  function isLosslessFileName(name) {
    return /\.(flac|wav|wave|aif|aiff|alac|m4a)$/i.test(
      String(name || ""));
  }
  var RELEASE_NOTES = [
    { versionCode: 101, versionName: "1.0.1", notes: [
      "エージング再生が停止できない不具合を修正",
      "再生中は画面下に大きな停止ボタンを常時表示（どの画面でも停止可能）",
      "参考動画（YouTube）も停止ボタンで止まるように修正"
    ] },
    { versionCode: 100, versionName: "1.0.0", notes: [
      "イヤホンチェック初版。聴感15項目の5段階評価",
      "周波数帯テスト（20Hz〜16kHz順次再生・帯域別評価・得意帯グラフ）",
      "テスト音源（スイープ／左右／位相／ピンクノイズ）",
      "視聴記録・レーダーチャート比較・ランキング",
      "ロスレス曲再生（FLAC/WAV等、基準曲として使用可）"
    ] }
  ];
  function pendingReleaseNotes(lastShownCode, currentCode) {
    var last = Number.isInteger(lastShownCode) ? lastShownCode : 0;
    var cur = Number.isInteger(currentCode) ? currentCode : 0;
    return RELEASE_NOTES.filter(function (e) {
      return e.versionCode > last && e.versionCode <= cur;
    });
  }
  var api = {
    RATING_ITEMS: RATING_ITEMS, BANDS: BANDS,
    clampRating: clampRating, normalizeRatings: normalizeRatings,
    normalizeBands: normalizeBands, averageScore: averageScore,
    bandProfile: bandProfile, normalizeRecord: normalizeRecord,
    normalizeRecords: normalizeRecords, rankRecords: rankRecords,
    formatPrice: formatPrice,
    UPDATE_WEB_FILES: UPDATE_WEB_FILES, isHttpsUrl: isHttpsUrl,
    validateUpdateManifest: validateUpdateManifest,
    decideUpdate: decideUpdate,
    DOWNLOAD_COUNTER_NAMESPACE: DOWNLOAD_COUNTER_NAMESPACE,
    DOWNLOAD_COUNTER_KEY: DOWNLOAD_COUNTER_KEY,
    downloadCounterUrl: downloadCounterUrl,
    normalizeDownloadCountRecord: normalizeDownloadCountRecord,
    enqueueDownloadCount: enqueueDownloadCount,
    completeDownloadCount: completeDownloadCount,
    parseWavHeader: parseWavHeader,
    parseFlacHeader: parseFlacHeader,
    parseAudioHeader: parseAudioHeader,
    formatAudioInfo: formatAudioInfo,
    isLosslessFileName: isLosslessFileName,
    RELEASE_NOTES: RELEASE_NOTES,
    pendingReleaseNotes: pendingReleaseNotes
  };
  if (typeof module !== "undefined" && module.exports)
    module.exports = api;
  root.EarphoneLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
