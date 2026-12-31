// PureTone: 純粋ロジック（テスト可能、OTA対象）
(function (root) {
  "use strict";
  var Data = (typeof require !== "undefined" && typeof module !== "undefined")
    ? require("./roster.js")
    : root.PureToneData;
  var EQ_BANDS = Data.EQ_BANDS, EQ_PRESETS = Data.EQ_PRESETS;

  function clampGain(v) {
    v = Number(v) || 0;
    return Math.max(-12, Math.min(12, Math.round(v * 10) / 10));
  }
  function normalizeGains(raw) {
    var out = [];
    for (var i = 0; i < 10; i++) out.push(clampGain(raw && raw[i]));
    return out;
  }
  function presetGains(id) {
    for (var i = 0; i < EQ_PRESETS.length; i++)
      if (EQ_PRESETS[i].id === id)
        return normalizeGains(EQ_PRESETS[i].gains);
    return normalizeGains(null);
  }
  // 次の曲インデックス。repeat: 0なし/1全曲/2一曲。
  // shuffle時はorder（シャッフル済み順序配列）内位置で進む。
  function nextIndex(current, count, repeat, shuffleOrder, dir) {
    if (!count || count < 1) return -1;
    dir = dir < 0 ? -1 : 1;
    if (repeat === 2 && dir > 0) return current;
    if (shuffleOrder && shuffleOrder.length === count) {
      var pos = shuffleOrder.indexOf(current);
      if (pos < 0) pos = 0;
      var np = pos + dir;
      if (np >= count) return repeat === 1 ? shuffleOrder[0] : -1;
      if (np < 0) return shuffleOrder[count - 1];
      return shuffleOrder[np];
    }
    var n = current + dir;
    if (n >= count) return repeat === 1 ? 0 : -1;
    if (n < 0) return count - 1;
    return n;
  }
  function makeShuffleOrder(count, current, rand) {
    rand = rand || Math.random;
    var arr = [];
    for (var i = 0; i < count; i++) if (i !== current) arr.push(i);
    for (var j = arr.length - 1; j > 0; j--) {
      var k = Math.floor(rand() * (j + 1));
      var t = arr[j]; arr[j] = arr[k]; arr[k] = t;
    }
    if (current >= 0 && current < count) arr.unshift(current);
    return arr;
  }
  function formatTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60),
      s = sec % 60;
    var mm = h ? ("0" + m).slice(-2) : String(m);
    return (h ? h + ":" : "") + mm + ":" + ("0" + s).slice(-2);
  }
  function trackTitle(name) {
    return String(name || "").replace(/\.[^.]+$/, "")
      .replace(/_/g, " ").trim() || "不明な曲";
  }
  function normalizeSettings(raw) {
    raw = raw || {};
    function num(v, def, lo, hi) {
      v = Number(v); if (!isFinite(v)) v = def;
      return Math.max(lo, Math.min(hi, v));
    }
    return {
      gains: normalizeGains(raw.gains),
      presetId: String(raw.presetId || "flat"),
      precision: [0,1,2].indexOf(raw.precision) >= 0 ? raw.precision : 2,
      use64: raw.use64 !== false,
      oversample: [1,2,4].indexOf(raw.oversample) >= 0
        ? raw.oversample : 4,
      fir: !!raw.fir,
      normalize: !!raw.normalize,
      crossfeed: num(raw.crossfeed, 0, 0, 10),
      masterGainDb: num(raw.masterGainDb, 0, -24, 12),
      usbDirect: !!raw.usbDirect,
      fadeSec: num(raw.fadeSec, 1, 0, 10),
      crossfadeSec: num(raw.crossfadeSec, 0, 0, 12),
      gapless: raw.gapless !== false,
      engine: ["auto","native","web"].indexOf(raw.engine) >= 0
        ? raw.engine : "auto",
      updateManifestUrl: String(raw.updateManifestUrl || "")
    };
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
  var DOWNLOAD_COUNTER_KEY = "puretone-downloads";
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
    { versionCode: 100, versionName: "1.0.0", notes: [
      "PureTone初版。高精度DSP音楽プレイヤー",
      "10バンドEQ（プリセット＋カスタム）・クロスフィード・ノーマライズ",
      "64ビット処理・オーバーサンプリング・FIR/IIR切替・ディザ",
      "USB DACダイレクト出力・スペクトラム表示",
      "分かりやすい独自UI（再生中／ライブラリ／EQ／設定）"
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
    EQ_BANDS: EQ_BANDS, EQ_PRESETS: EQ_PRESETS,
    clampGain: clampGain, normalizeGains: normalizeGains,
    presetGains: presetGains, nextIndex: nextIndex,
    makeShuffleOrder: makeShuffleOrder, formatTime: formatTime,
    trackTitle: trackTitle, normalizeSettings: normalizeSettings,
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
  root.PureToneLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
