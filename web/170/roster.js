// Roster snapshot from the official hololive / HOLOSTARS talent pages
// (checked 2026-12-15). Names and groupings only; no official artwork is
// bundled. YouTube / X links are resolved at runtime from each talent's
// official profile page so they stay accurate.
// slug: official profile slug (hololive.hololivepro.com/talents/<slug>/,
// HOLOSTARS: holostars.hololivepro.com/talent/<slug>/ — note singular
// "talent" and short slugs, e.g. bettel/flayon/hakka/shinri; hololive
// uses roboco-san / sakuramiko. Verified against the live official
// list pages 2026-12-16). May be null when
// the slug could not be confirmed; the UI then links to the talent list.
window.ROSTER_DATE = "2026-12-15";
window.ROSTER = [
 // hololive JP
 ["JP","Gen 0","ときのそら","Tokino Sora","tokino-sora"],["JP","Gen 0","ロボ子さん","Robocosan","roboco-san"],
 ["JP","Gen 0","さくらみこ","Sakura Miko","sakuramiko"],["JP","Gen 0","星街すいせい","Hoshimachi Suisei","hoshimachi-suisei"],
 ["JP","Gen 0","AZKi","AZKi","azki"],
 ["JP","Gen 1","アキ・ローゼンタール","Aki Rosenthal","aki-rosenthal"],["JP","Gen 1","赤井はあと","Akai Haato","akai-haato"],
 ["JP","Gen 1","白上フブキ","Shirakami Fubuki","shirakami-fubuki"],["JP","Gen 1","夏色まつり","Natsuiro Matsuri","natsuiro-matsuri"],
 ["JP","Gen 2","百鬼あやめ","Nakiri Ayame","nakiri-ayame"],["JP","Gen 2","癒月ちょこ","Yuzuki Choco","yuzuki-choco"],
 ["JP","Gen 2","大空スバル","Oozora Subaru","oozora-subaru"],
 ["JP","GAMERS","大神ミオ","Ookami Mio","ookami-mio"],["JP","GAMERS","猫又おかゆ","Nekomata Okayu","nekomata-okayu"],
 ["JP","GAMERS","戌神ころね","Inugami Korone","inugami-korone"],
 ["JP","Gen 3","兎田ぺこら","Usada Pekora","usada-pekora"],["JP","Gen 3","不知火フレア","Shiranui Flare","shiranui-flare"],
 ["JP","Gen 3","白銀ノエル","Shirogane Noel","shirogane-noel"],["JP","Gen 3","宝鐘マリン","Houshou Marine","houshou-marine"],
 ["JP","Gen 4","角巻わため","Tsunomaki Watame","tsunomaki-watame"],["JP","Gen 4","常闇トワ","Tokoyami Towa","tokoyami-towa"],
 ["JP","Gen 4","姫森ルーナ","Himemori Luna","himemori-luna"],
 ["JP","Gen 5","雪花ラミィ","Yukihana Lamy","yukihana-lamy"],["JP","Gen 5","桃鈴ねね","Momosuzu Nene","momosuzu-nene"],
 ["JP","Gen 5","獅白ぼたん","Shishiro Botan","shishiro-botan"],["JP","Gen 5","尾丸ポルカ","Omaru Polka","omaru-polka"],
 ["JP","holoX","ラプラス・ダークネス","La+ Darknesss","la-darknesss"],["JP","holoX","鷹嶺ルイ","Takane Lui","takane-lui"],
 ["JP","holoX","博衣こより","Hakui Koyori","hakui-koyori"],["JP","holoX","風真いろは","Kazama Iroha","kazama-iroha"],
 ["JP","Affiliate","沙花叉クロヱ","Sakamata Chloe","sakamata-chloe"],
 // hololive ID
 ["ID","AREA15","アユンダ・リス","Ayunda Risu","ayunda-risu"],["ID","AREA15","ムーナ・ホシノヴァ","Moona Hoshinova","moona-hoshinova"],
 ["ID","AREA15","アイラニ・イオフィフティーン","Airani Iofifteen","airani-iofifteen"],
 ["ID","holoro","クレイジー・オリー","Kureiji Ollie","kureiji-ollie"],["ID","holoro","アーニャ・メルフィッサ","Anya Melfissa","anya-melfissa"],
 ["ID","holoro","パヴォリア・レイネ","Pavolia Reine","pavolia-reine"],
 ["ID","holoh3ro","ベスティア・ゼータ","Vestia Zeta","vestia-zeta"],["ID","holoh3ro","カエラ・コヴァルスキア","Kaela Kovalskia","kaela-kovalskia"],
 ["ID","holoh3ro","こぼ・かなえる","Kobo Kanaeru","kobo-kanaeru"],
 // hololive EN
 ["EN","Myth","森カリオペ","Mori Calliope","mori-calliope"],["EN","Myth","小鳥遊キアラ","Takanashi Kiara","takanashi-kiara"],
 ["EN","Myth","一伊那尓栖","Ninomae Ina'nis","ninomae-inanis"],["EN","Affiliate","ワトソン・アメリア","Watson Amelia","watson-amelia"],
 ["EN","Promise","IRyS","IRyS","irys"],["EN","Promise","オーロ・クロニー","Ouro Kronii","ouro-kronii"],
 ["EN","Promise","ハコス・ベールズ","Hakos Baelz","hakos-baelz"],
 ["EN","Advent","シオリ・ノヴェラ","Shiori Novella","shiori-novella"],["EN","Advent","古石ビジュー","Koseki Bijou","koseki-bijou"],
 ["EN","Advent","ネリッサ・レイヴンクロフト","Nerissa Ravencroft","nerissa-ravencroft"],
 ["EN","Advent","フワワ・アビスガード","Fuwawa Abyssgard","fuwawa-abyssgard"],["EN","Advent","モココ・アビスガード","Mococo Abyssgard","mococo-abyssgard"],
 ["EN","Justice","エリザベス・ローズ・ブラッドフレイム","Elizabeth Rose Bloodflame","elizabeth-rose-bloodflame"],
 ["EN","Justice","ジジ・ムリン","Gigi Murin","gigi-murin"],["EN","Justice","セシリア・イマーグリーン","Cecilia Immergreen","cecilia-immergreen"],
 ["EN","Justice","ラオーラ・パンテーラ","Raora Panthera","raora-panthera"],
 // DEV_IS
 ["DEV_IS","ReGLOSS","音乃瀬奏","Otonose Kanade","otonose-kanade"],["DEV_IS","ReGLOSS","一条莉々華","Ichijou Ririka","ichijou-ririka"],
 ["DEV_IS","ReGLOSS","儒烏風亭らでん","Juufuutei Raden","juufuutei-raden"],["DEV_IS","ReGLOSS","轟はじめ","Todoroki Hajime","todoroki-hajime"],
 ["DEV_IS","FLOW GLOW","響咲リオナ","Isaki Riona","isaki-riona"],["DEV_IS","FLOW GLOW","虎金妃笑虎","Koganei Niko","koganei-niko"],
 ["DEV_IS","FLOW GLOW","水宮枢","Mizumiya Su","mizumiya-su"],["DEV_IS","FLOW GLOW","輪堂千速","Rindo Chihaya","rindo-chihaya"],
 ["DEV_IS","FLOW GLOW","綺々羅々ヴィヴィ","Kikirara Vivi","kikirara-vivi"],
 // ASOBI / holoAN
 ["ASOBI","アソビ★まわり隊！","熱千めら","Achichi Mela","achichi-mela"],["ASOBI","アソビ★まわり隊！","宙科そぴあ","Sorashina Sopia","sorashina-sopia"],
 ["ASOBI","アソビ★まわり隊！","鈴鳴つづり","Suzuna Tsuzuri","suzuna-tsuzuri"],["ASOBI","アソビ★まわり隊！","百灯キョーコ","Hyakuto Kyoko","hyakuto-kyoko"],
 ["holoAN","holoAN","井月みちる","Izuki Michiru","izuki-michiru"],["holoAN","holoAN","花園さやか","Hanazono Sayaka","hanazono-sayaka"],
 ["holoAN","holoAN","風白ゆき","Kazeshiro Yuki","kazeshiro-yuki"],
 // HOLOSTARS JP
 ["HOLOSTARS","1st Gen","奏手イヅル","Kanade Izuru","kanade-izuru"],
 ["HOLOSTARS","2nd Gen","アステル・レダ","Astel Leda","astel-leda"],["HOLOSTARS","2nd Gen","夕刻ロベル","Yukoku Roberu","yukoku-roberu"],
 ["HOLOSTARS","3rd Gen","荒咬オウガ","Aragami Oga","aragami-oga"],
 ["HOLOSTARS","UPROAR!!","夜十神封魔","Yatogami Fuma","yatogami-fuma"],["HOLOSTARS","UPROAR!!","羽継烏有","Utsugi Uyu","utsugi-uyu"],
 ["HOLOSTARS","Affiliate","花咲みやび","Hanasaki Miyabi","hanasaki-miyabi"],["HOLOSTARS","Affiliate","アルランディス","Arurandeisu","arurandeisu"],
 ["HOLOSTARS","Affiliate","律可","Rikka","rikka"],["HOLOSTARS","Affiliate","岸堂天真","Kishido Temma","kishido-temma"],
 ["HOLOSTARS","Affiliate","影山シエン","Kageyama Shien","kageyama-shien"],["HOLOSTARS","Affiliate","水無世燐央","Minase Rio","minase-rio"],
 // HOLOSTARS EN
 ["HOLOSTARS EN","TEMPUS","リージス・アルテア","Regis Altare","regis-altare"],["HOLOSTARS EN","TEMPUS","アクセル・シリオス","Axel Syrios","axel-syrios"],
 ["HOLOSTARS EN","TEMPUS","ガビス・ベッテル","Gavis Bettel","bettel"],["HOLOSTARS EN","TEMPUS","マキナ・X・フレオン","Machina X Flayon","flayon"],
 ["HOLOSTARS EN","TEMPUS","万象院ハッカ","Banzoin Hakka","hakka"],["HOLOSTARS EN","TEMPUS","定水寺シンリ","Josuiji Shinri","shinri"],
 ["HOLOSTARS EN","ARMIS","ジュラルド・ティー・レクスフォード","Jurard T Rexford","jurard-t-rexford"],
 ["HOLOSTARS EN","ARMIS","ゴールドブレット","Goldbullet","goldbullet"],["HOLOSTARS EN","ARMIS","オクタビオ","Octavio","octavio"],
 ["HOLOSTARS EN","ARMIS","クリムゾン・ルーズ","Crimson Ruze","crimzon-ruze"],
 // Alum (official list)
 ["Alum","卒業生","湊あくあ","Minato Aqua","minato-aqua"],["Alum","卒業生","紫咲シオン","Murasaki Shion","murasaki-shion"],
 ["Alum","卒業生","天音かなた","Amane Kanata","amane-kanata"],["Alum","卒業生","桐生ココ","Kiryu Coco","kiryu-coco"],
 ["Alum","卒業生","がうる・ぐら","Gawr Gura","gawr-gura"],["Alum","卒業生","九十九佐命","Tsukumo Sana","tsukumo-sana"],
 ["Alum","卒業生","セレス・ファウナ","Ceres Fauna","ceres-fauna"],["Alum","卒業生","七詩ムメイ","Nanashi Mumei","nanashi-mumei"],
 ["Alum","卒業生","火威青","Hiodoshi Ao","hiodoshi-ao"],
 // Office staff shown at the end of the official talent list.
 ["事務所スタッフ","事務所スタッフ","春先のどか","Harusaki Nodoka","harusaki-nodoka"],
 ["事務所スタッフ","事務所スタッフ","友人A（えーちゃん）","Friend-A","friend-a"]
].map(function(r){return {branch:r[0],group:r[1],nameJa:r[2],nameEn:r[3],slug:r[4]};});

// --- Official talent-list presentation (checked 2026-12-15) ---
// The talent tab shows the official page itself, unmodified. The data
// below only drives the in-app fallback list (search / favourites /
// offline), mirroring the official page's order, filter labels and
// status prefixes as closely as possible.
window.OFFICIAL_TALENT_GROUPS = ["ALL","0期生","1期生","2期生","ホロライブゲーマーズ",
 "3期生","4期生","5期生","秘密結社holoX","AREA15","holoro","holoh3ro","Myth",
 "Project: HOPE","Council","Promise","Advent","Justice","ReGLOSS","FLOW GLOW",
 "アソビ★まわり隊！","卒業生","holoAN","事務所スタッフ"];
// ALL order on https://hololive.hololivepro.com/talents (slugs).
window.OFFICIAL_TALENT_ORDER = ["tokino-sora","roboco-san","aki-rosenthal","akai-haato",
 "shirakami-fubuki","natsuiro-matsuri","nakiri-ayame","yuzuki-choco","oozora-subaru",
 "azki","ookami-mio","sakuramiko","nekomata-okayu","inugami-korone","hoshimachi-suisei",
 "usada-pekora","shiranui-flare","shirogane-noel","houshou-marine","tsunomaki-watame",
 "tokoyami-towa","himemori-luna","yukihana-lamy","momosuzu-nene","shishiro-botan",
 "omaru-polka","la-darknesss","takane-lui","hakui-koyori","kazama-iroha","sakamata-chloe",
 "ayunda-risu","moona-hoshinova","airani-iofifteen","kureiji-ollie","anya-melfissa",
 "pavolia-reine","vestia-zeta","kaela-kovalskia","kobo-kanaeru","mori-calliope",
 "takanashi-kiara","ninomae-inanis","watson-amelia","irys","ouro-kronii","hakos-baelz",
 "shiori-novella","koseki-bijou","nerissa-ravencroft","fuwawa-abyssgard",
 "mococo-abyssgard","elizabeth-rose-bloodflame","gigi-murin","cecilia-immergreen",
 "raora-panthera","otonose-kanade","ichijou-ririka","juufuutei-raden","todoroki-hajime",
 "isaki-riona","koganei-niko","mizumiya-su","rindo-chihaya","kikirara-vivi",
 "achichi-mela","sorashina-sopia","suzuna-tsuzuri","hyakuto-kyoko","izuki-michiru",
 "hanazono-sayaka","kazeshiro-yuki","minato-aqua","murasaki-shion","amane-kanata",
 "kiryu-coco","gawr-gura","tsukumo-sana","ceres-fauna","nanashi-mumei","hiodoshi-ao","harusaki-nodoka","friend-a"];
window.OFFICIAL_STATUS_PREFIX = {
 "sakamata-chloe":"【配信活動終了】","watson-amelia":"【配信活動終了】",
 "minato-aqua":"【卒業生】","murasaki-shion":"【卒業生】","amane-kanata":"【卒業生】",
 "kiryu-coco":"【卒業生】","gawr-gura":"【卒業生】","tsukumo-sana":"【卒業生】",
 "ceres-fauna":"【卒業生】","nanashi-mumei":"【卒業生】","hiodoshi-ao":"【卒業生】",
 "春先のどか":"【退職】","友人A（えーちゃん）":"【退職】"
};
// Extra official filter memberships (a talent can appear under more
// than one official filter, e.g. GAMERS members under their generation).
window.OFFICIAL_EXTRA_GROUPS = {
 "shirakami-fubuki":["1期生","ホロライブゲーマーズ"],
 "ookami-mio":["ホロライブゲーマーズ"],"nekomata-okayu":["ホロライブゲーマーズ"],
 "inugami-korone":["ホロライブゲーマーズ"],
 "sakamata-chloe":["秘密結社holoX"],"watson-amelia":["Myth"],
 "irys":["Project: HOPE","Promise"],
 "ouro-kronii":["Council","Promise"],"hakos-baelz":["Council","Promise"],
 "minato-aqua":["2期生","卒業生"],"murasaki-shion":["2期生","卒業生"],
 "amane-kanata":["4期生","卒業生"],"kiryu-coco":["4期生","卒業生"],
 "gawr-gura":["Myth","卒業生"],"tsukumo-sana":["Council","卒業生"],
 "ceres-fauna":["Council","卒業生"],"nanashi-mumei":["Council","卒業生"],
 "hiodoshi-ao":["ReGLOSS","卒業生"]
};
window.ROSTER.forEach(function(t){
  var i = t.slug ? window.OFFICIAL_TALENT_ORDER.indexOf(t.slug) : -1;
  t.officialOrder = i >= 0 ? i : 10000;
  t.statusPrefix = window.OFFICIAL_STATUS_PREFIX[t.slug]
    || window.OFFICIAL_STATUS_PREFIX[t.nameJa] || "";
});

// Official / group channels (banner tap opens the channel page).
window.OFFICIAL_CHANNELS = [
 {name:"hololive ホロライブ 公式",branch:"公式",url:"https://www.youtube.com/@hololive",x:"https://x.com/hololivetv"},
 {name:"hololive English 公式",branch:"EN",url:"https://www.youtube.com/@hololiveEnglish",x:"https://x.com/hololive_En"},
 {name:"hololive Indonesia 公式",branch:"ID",url:"https://www.youtube.com/@hololiveIndonesia",x:"https://x.com/hololive_Id"},
 {name:"hololive DEV_IS ReGLOSS",branch:"DEV_IS",url:"https://www.youtube.com/@hololiveDEV_IS",x:"https://x.com/hololive_DEV_IS"},
 {name:"HOLOSTARS 公式",branch:"HOLOSTARS",url:"https://www.youtube.com/@holostarstv",x:"https://x.com/holostarstv"},
 {name:"HOLOSTARS English 公式",branch:"HOLOSTARS EN",url:"https://www.youtube.com/@HOLOSTARSEnglish",x:"https://x.com/holostarsen"},
 {name:"ホロジュール（公式スケジュール）",branch:"公式",url:"https://schedule.hololive.tv/",x:null},
 {name:"hololive 公式サイト",branch:"公式",url:"https://hololive.hololivepro.com/",x:"https://x.com/hololivetv"}
];
