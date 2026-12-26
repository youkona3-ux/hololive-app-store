// イヤホンチェック: 評価項目・周波数帯の定義（OTA対象）
(function (root) {
  "use strict";
  var RATING_ITEMS = [
    { id: "bassAmount", label: "低域量感", hint: "低音の量・迫力" },
    { id: "bassTight", label: "低域締まり", hint: "緩さ・ブーミーさの少なさ" },
    { id: "midVocal", label: "中域（ボーカル）", hint: "声の近さ・厚み" },
    { id: "femaleVocal", label: "女性ボーカル聴き取り", hint: "燈の声など、伴奏に埋もれず聴き取れるか" },
    { id: "trebleExtend", label: "高域伸び", hint: "高音の伸び・空気感" },
    { id: "trebleHarsh", label: "高域刺さり（少なさ）", hint: "5=刺さらない" },
    { id: "resolution", label: "解像度", hint: "細部の描写" },
    { id: "soundstage", label: "音場広さ", hint: "広がり・奥行き" },
    { id: "imaging", label: "定位", hint: "音像の位置の分かりやすさ" },
    { id: "separation", label: "分離", hint: "楽器同士の分離" },
    { id: "dynamics", label: "ダイナミクス", hint: "強弱の表現" },
    { id: "timbre", label: "音色自然さ", hint: "不自然な色付けの少なさ" },
    { id: "fit", label: "装着感", hint: "フィット・疲れにくさ" },
    { id: "isolation", label: "遮音", hint: "外部音の遮断" },
    { id: "overall", label: "総合", hint: "全体の満足度" }
  ];
  // 1オクターブ間隔の帯域テスト（ISO中心周波数）
  var BANDS = [
    { hz: 20, label: "20Hz", group: "low" },
    { hz: 31.5, label: "31.5Hz", group: "low" },
    { hz: 63, label: "63Hz", group: "low" },
    { hz: 125, label: "125Hz", group: "low" },
    { hz: 250, label: "250Hz", group: "mid" },
    { hz: 500, label: "500Hz", group: "mid" },
    { hz: 1000, label: "1kHz", group: "mid" },
    { hz: 2000, label: "2kHz", group: "mid" },
    { hz: 4000, label: "4kHz", group: "high" },
    { hz: 8000, label: "8kHz", group: "high" },
    { hz: 16000, label: "16kHz", group: "high" }
  ];

  // 帯域ごとの得意曲（公式チャンネル、oEmbedで実在・投稿者確認済み
  // 2026-12-27）。聴きどころは目安であり測定値ではない。
  var BAND_SONGS = [
    { id: "sub", label: "超低域", range: "〜60Hz",
      point: "サブベースの沈み込み・量感",
      songs: [
        { videoId: "DyDfgMOUjCI", title: "bad guy",
          artist: "Billie Eilish", channel: "BillieEilishVEVO" },
        { videoId: "YJVmu6yttiw", title: "Bangarang",
          artist: "Skrillex feat. Sirah", channel: "Skrillex" },
        { videoId: "34Na4j8AVgA", title: "Starboy",
          artist: "The Weeknd ft. Daft Punk",
          channel: "TheWeekndVEVO" } ] },
    { id: "bass", label: "低域", range: "60〜250Hz",
      point: "ベースラインの締まり・輪郭",
      songs: [
        { videoId: "rY0WxgSXdEE", title: "Another One Bites the Dust",
          artist: "Queen", channel: "Queen Official" },
        { videoId: "Zi_XLOBDo_Y", title: "Billie Jean",
          artist: "Michael Jackson", channel: "michaeljacksonVEVO" },
        { videoId: "7PCkvCPvDXk", title: "All About That Bass",
          artist: "Meghan Trainor", channel: "MeghanTrainorVEVO" } ] },
    { id: "lowmid", label: "中低域", range: "250〜500Hz",
      point: "厚み・温かさ、濁りの少なさ",
      songs: [
        { videoId: "5NV6Rdv1a3I", title: "Get Lucky",
          artist: "Daft Punk ft. Pharrell Williams",
          channel: "DaftPunkVEVO" },
        { videoId: "OPf0YbXqDm0", title: "Uptown Funk",
          artist: "Mark Ronson ft. Bruno Mars",
          channel: "MarkRonsonVEVO" },
        { videoId: "09839DpTctU", title: "Hotel California (Live 1977)",
          artist: "Eagles", channel: "Eagles" } ] },
    { id: "mid", label: "中域", range: "500Hz〜2kHz",
      point: "ボーカルの近さ・聴き取りやすさ",
      songs: [
        { videoId: "YQHsXMglC9A", title: "Hello",
          artist: "Adele", channel: "Adele" },
        { videoId: "3JWTaaS7LdU", title: "I Will Always Love You",
          artist: "Whitney Houston", channel: "whitneyhoustonVEVO" },
        { videoId: "JF8BRvqGCNs", title: "Stay",
          artist: "Rihanna ft. Mikky Ekko", channel: "RihannaVEVO" } ] },
    { id: "highmid", label: "中高域", range: "2〜6kHz",
      point: "女性ボーカルの抜け・刺さりの少なさ",
      songs: [
        { videoId: "x8VYWazR5mE", title: "夜に駆ける",
          artist: "YOASOBI", channel: "YOASOBI" },
        { videoId: "2vjPBrBU-TM", title: "Chandelier",
          artist: "Sia", channel: "SiaVEVO" },
        { videoId: "fJ9rUzIMcZQ", title: "Bohemian Rhapsody",
          artist: "Queen", channel: "Queen Official" } ] },
    { id: "high", label: "高域", range: "6〜12kHz",
      point: "ギター・シンバルの伸びと分離",
      songs: [
        { videoId: "wTP2RUD_cL0", title: "Money For Nothing",
          artist: "Dire Straits", channel: "DireStraitsVEVO" },
        { videoId: "1w7OgIMMRc4", title: "Sweet Child O' Mine",
          artist: "Guns N' Roses", channel: "GunsNRosesVEVO" },
        { videoId: "hTWKbfoikeg", title: "Smells Like Teen Spirit",
          artist: "Nirvana", channel: "NirvanaVEVO" } ] },
    { id: "air", label: "超高域", range: "12kHz〜",
      point: "空気感・ハイハットの余韻",
      songs: [
        { videoId: "60ItHLz5WEA", title: "Faded",
          artist: "Alan Walker", channel: "Alan Walker" },
        { videoId: "4NRXx6U8ABQ", title: "Blinding Lights",
          artist: "The Weeknd", channel: "TheWeekndVEVO" },
        { videoId: "H5v3kku4y6Q", title: "As It Was",
          artist: "Harry Styles", channel: "HarryStylesVEVO" } ] }
  ];
  var api = { RATING_ITEMS: RATING_ITEMS, BANDS: BANDS,
    BAND_SONGS: BAND_SONGS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EarphoneData = api;
})(typeof window !== "undefined" ? window : globalThis);
