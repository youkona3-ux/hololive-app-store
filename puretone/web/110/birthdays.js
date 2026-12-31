// PureTone: 追加データ用（現状なし。OTA対象4ファイル構成維持のため）
(function (root) {
  "use strict";
  var api = { SNAPSHOT_DATE: "" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PureToneExtra = api;
})(typeof window !== "undefined" ? window : globalThis);
