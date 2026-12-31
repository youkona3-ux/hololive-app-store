// PureTone: EQ帯域・プリセット定義（OTA対象、独自設計）
(function (root) {
  "use strict";
  var EQ_BANDS = [
    { hz: 31, label: "31Hz" }, { hz: 62, label: "62Hz" },
    { hz: 125, label: "125Hz" }, { hz: 250, label: "250Hz" },
    { hz: 500, label: "500Hz" }, { hz: 1000, label: "1kHz" },
    { hz: 2000, label: "2kHz" }, { hz: 4000, label: "4kHz" },
    { hz: 8000, label: "8kHz" }, { hz: 16000, label: "16kHz" }
  ];
  var EQ_PRESETS = [
    { id: "flat", name: "フラット", gains: [0,0,0,0,0,0,0,0,0,0] },
    { id: "vocal", name: "ボーカル", gains: [-2,-1,0,1,2,3,3,2,1,0] },
    { id: "bass", name: "低音強調", gains: [5,4,3,1,0,0,0,0,0,0] },
    { id: "treble", name: "高音強調", gains: [0,0,0,0,0,1,2,3,4,4] },
    { id: "vshape", name: "ドンシャリ", gains: [4,3,1,-1,-2,-1,0,2,3,4] },
    { id: "acoustic", name: "アコースティック", gains: [2,1,1,1,1,1,2,2,2,1] },
    { id: "loudness", name: "ラウドネス", gains: [4,3,1,0,-1,-1,0,1,3,4] },
    { id: "female", name: "女性ボーカル", gains: [-3,-2,-1,0,1,3,4,3,1,-1] }
  ];
  var api = { EQ_BANDS: EQ_BANDS, EQ_PRESETS: EQ_PRESETS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PureToneData = api;
})(typeof window !== "undefined" ? window : globalThis);
