'use strict';
/* =========================================================
   旅のしおりアプリ — データ定義
   テーマ・対象・移動手段・持ち物・サンプル旅行
   ========================================================= */

const CONFIG = {
  appName: '旅のしおりアプリ',
  version: '1.0.0',
  // false にすると tier:'pro' のテーマがロックされます（有料化するとき用）
  unlockAll: true,
};

/* ---------- 移動手段（行程表の矢印・地図の線の色） ---------- */
const MOVES = {
  '':         { label: 'なし',   icon: '',   color: '#adb5bd', speed: 0,   base: 0,  road: 1 },
  walk:       { label: '徒歩',   icon: '🚶', color: '#e8590c', speed: 4.5, base: 0,  road: 1.25 },
  car:        { label: '車',     icon: '🚗', color: '#f08c00', speed: 35,  base: 5,  road: 1.35 },
  bus:        { label: 'バス',   icon: '🚌', color: '#2f9e44', speed: 20,  base: 8,  road: 1.35 },
  train:      { label: '電車',   icon: '🚃', color: '#1c7ed6', speed: 40,  base: 10, road: 1.2 },
  shinkansen: { label: '新幹線', icon: '🚄', color: '#1864ab', speed: 170, base: 15, road: 1.15 },
  ship:       { label: '船',     icon: '⛴️', color: '#e6b800', speed: 22,  base: 10, road: 1.1 },
  plane:      { label: '飛行機', icon: '✈️', color: '#7048e8', speed: 600, base: 90, road: 1 },
  bike:       { label: '自転車', icon: '🚲', color: '#0ca678', speed: 12,  base: 0,  road: 1.3 },
  ropeway:    { label: 'ロープウェイ', icon: '🚡', color: '#c2255c', speed: 15, base: 5, road: 1 },
};

/* ---------- 予定の種類 ---------- */
const KINDS = {
  start: { label: '出発',     icon: '🚩' },
  spot:  { label: '観光',     icon: '📍' },
  play:  { label: '遊び',     icon: '🎡' },
  meal:  { label: '食事',     icon: '🍴' },
  shop:  { label: '買い物',   icon: '🛍️' },
  onsen: { label: '温泉',     icon: '♨️' },
  hotel: { label: '宿泊',     icon: '🏨' },
  event: { label: 'イベント', icon: '⭐' },
  rest:  { label: 'その他',   icon: '☕' },
  goal:  { label: '到着',     icon: '🏁' },
};
// 自動検索しない（一般的すぎる）予定名
const GENERIC_TITLES = /^(起床|朝食|昼食|夕食|夕飯|晩ご?飯|朝ご?飯|昼ご?飯|就寝|休憩|出発|到着|帰宅|自由行動|集合|解散|チェックイン|チェックアウト|移動|おやつ|自宅|家|ホテル|ビジネスホテル|宿|宿泊先|旅館|民宿|駐車場|トイレ休憩|お土産|買い物)$/;

const DAY_COLORS = ['#e8590c', '#1c7ed6', '#2f9e44', '#ae3ec9', '#f08c00', '#0c8599', '#c2255c'];

/* ---------- だれと行く？（内容が変わる） ---------- */
const AUDIENCES = {
  adult: {
    label: '大人向け', icon: '🍷', scale: 1,
    desc: '落ち着いた文章。予算メモ・グルメ重視',
    words: { itinerary: '行程表', spots: '見どころ', map: 'MAP', food: '名物・グルメ', packing: '持ち物', extra: '予算とメモ', rules: '旅のこころえ', end: 'よい旅を。', next: '次の予定', back: '旅の記録' },
    extras: ['budget', 'rules', 'memo'],
    recommend: ['hokuo', 'cafe', 'wafu', 'modern', 'luxury', 'tabiban'],
  },
  kids: {
    label: '子ども向け', icon: '🎒', scale: 1.12,
    desc: 'ひらがな多め・大きな文字・チェック欄やスタンプ欄つき',
    words: { itinerary: 'たびの よてい', spots: 'みどころ たんけん', map: 'ちず', food: 'おいしいもの', packing: 'もちもの チェック', extra: 'たびの にっき', rules: 'たびの やくそく', end: 'たのしい たびに なりますように！', next: 'つぎは', back: 'おもいでの しゃしん' },
    extras: ['rules', 'stamps', 'diary'],
    recommend: ['animal', 'dino', 'sea', 'themepark', 'fantasy', 'kidspop'],
  },
  friends: {
    label: '友達と', icon: '🙌', scale: 1,
    desc: '役割分担・割り勘メモ・行きたい所リスト',
    words: { itinerary: '行程表', spots: '行きたいとこ', map: 'MAP', food: '食べたいもの', packing: '持ち物', extra: '役割分担・割り勘', rules: '旅のルール', end: '最高の思い出つくろう！', next: '次はここ', back: 'みんなの写真' },
    extras: ['roles', 'split', 'rules'],
    recommend: ['oshikatsu', 'yumekawa', 'themepark', 'tabiban', 'girly', 'city'],
  },
  family: {
    label: 'ファミリー', icon: '👨‍👩‍👧', scale: 1.05,
    desc: '家族のやくそく・連絡先・子どもの日記欄',
    words: { itinerary: '行程表', spots: 'みどころ', map: '地図', food: '名物グルメ', packing: '持ち物チェック', extra: '家族のやくそく', rules: '家族のやくそく', end: 'みんなで楽しい旅を！', next: '次の予定', back: '思い出の写真' },
    extras: ['rules', 'contacts', 'diary'],
    recommend: ['shugaku', 'animal', 'themepark', 'sea', 'kidspop', 'tabiban'],
  },
};

/* ---------- 雰囲気テーマ ----------
   tier: 'free' 無料 / 'pro' 有料候補
   head: 見出しスタイル / cover: 表紙レイアウト
   fonts: [見出しフォント, 本文フォント]（Google Fonts） */
const THEMES = [
  { id: 'tabiban', name: '旅番組風', tier: 'free', head: 'telop', cover: 'hero', tagline: 'ぶらり ふらり 寄り道旅',
    fonts: ['Dela Gothic One', 'M PLUS Rounded 1c:wght@400;700'],
    vars: { paper: '#fffdf5', ink: '#1a1a1a', accent: '#e03131', accent2: '#ffd43b', soft: '#fff3bf' } },
  { id: 'anime', name: 'アニメ風', tier: 'pro', head: 'bubble', cover: 'tilt', tagline: '冒険のはじまり！',
    fonts: ['Mochiy Pop One', 'M PLUS Rounded 1c:wght@400;700'],
    vars: { paper: '#ffffff', ink: '#2b2140', accent: '#ff4d9d', accent2: '#4dabf7', soft: '#fff0f6' } },
  { id: 'modern', name: 'モダン', tier: 'free', head: 'line', cover: 'grid', tagline: 'TRAVEL GUIDE',
    fonts: ['Zen Kaku Gothic New:wght@500;900', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#ffffff', ink: '#222222', accent: '#2b6cb0', accent2: '#90cdf4', soft: '#f1f5f9' } },
  { id: 'shugaku', name: '修学旅行風', tier: 'free', head: 'school', cover: 'school', tagline: '思い出いっぱいの旅にしよう',
    fonts: ['Zen Kaku Gothic New:wght@700;900', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#ffffff', ink: '#1d2b53', accent: '#1c4fa1', accent2: '#e03131', soft: '#eaf1fb' },
    deco: ['✏️', '🚌', '🏫', '📷', '🍙', '📏'] },
  { id: 'animal', name: 'どうぶつ', tier: 'free', head: 'paw', cover: 'polaroid', tagline: 'どうぶつたちと いっしょに おでかけ',
    fonts: ['Mochiy Pop P One', 'Kiwi Maru:wght@400;500'],
    vars: { paper: '#fffdf3', ink: '#3b3226', accent: '#ff8a3d', accent2: '#7ccf6b', soft: '#fff0d4' },
    deco: ['🐻', '🐰', '🐼', '🦊', '🐥', '🐨', '🐾'] },
  { id: 'sea', name: '海のいきもの', tier: 'free', head: 'wave', cover: 'collage', tagline: 'うみの なかまに あいにいこう',
    fonts: ['M PLUS Rounded 1c:wght@800', 'M PLUS Rounded 1c:wght@400;700'],
    vars: { paper: '#f3fbff', ink: '#0b3954', accent: '#0091d5', accent2: '#ff7a59', soft: '#dcf3fd' },
    deco: ['🐳', '🐠', '🐬', '🐙', '🦀', '🫧', '🐧'] },
  { id: 'themepark', name: 'テーマパーク', tier: 'free', head: 'bubble', cover: 'grid', tagline: 'きょうは 1日 あそびつくそう！',
    fonts: ['Potta One', 'M PLUS Rounded 1c:wght@400;700'],
    vars: { paper: '#ffffff', ink: '#222222', accent: '#ff3d5a', accent2: '#1e90ff', soft: '#fff4c7' },
    deco: ['🎢', '🎡', '🎠', '🎈', '🍿', '🎆'] },
  { id: 'hokuo', name: '北欧ナチュラル', tier: 'free', head: 'thin', cover: 'grid', tagline: 'simple & happy trip',
    fonts: ['Zen Maru Gothic:wght@700', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#ffffff', ink: '#2f3b40', accent: '#2a9d8f', accent2: '#f4b942', soft: '#eaf6f3' },
    deco: ['🌿', '🌼', '☕', '🍃'] },
  { id: 'fantasy', name: 'ファンタジー', tier: 'pro', head: 'fantasy', cover: 'circle', tagline: '魔法の国への冒険',
    fonts: ['Kaisei Decol:wght@700', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#fbf8ff', ink: '#2e2350', accent: '#7b4dff', accent2: '#f5b700', soft: '#efe8ff' },
    deco: ['🏰', '✨', '🦄', '🐉', '🔮', '⭐', '🗝️'] },
  { id: 'yumekawa', name: 'ゆめかわ', tier: 'pro', head: 'cloud', cover: 'tilt', tagline: 'ゆめみる おでかけ',
    fonts: ['Hachi Maru Pop', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#fff8fd', ink: '#5b4a7a', accent: '#c065f0', accent2: '#5fd8f0', soft: '#ffe3f6' },
    deco: ['🦄', '🌈', '⭐', '☁️', '💖', '🫧'] },
  { id: 'dino', name: 'きょうりゅう探検', tier: 'pro', head: 'stamp', cover: 'tilt', tagline: 'きょうりゅう たんけんたい しゅつどう！',
    fonts: ['Dela Gothic One', 'Kiwi Maru:wght@400;500'],
    vars: { paper: '#fbfff2', ink: '#24361b', accent: '#3f9e45', accent2: '#ff9f1c', soft: '#e7f6d2' },
    deco: ['🦖', '🦕', '🌋', '🦴', '🌿', '🥚'] },
  { id: 'oshikatsu', name: '推し活・遠征', tier: 'pro', head: 'ticket', cover: 'film', tagline: '推しに会いにいく旅',
    fonts: ['RocknRoll One', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#fff7fb', ink: '#2b1d3a', accent: '#ff2e93', accent2: '#8a5cff', soft: '#ffe4f2' },
    deco: ['💜', '✨', '🎤', '🎫', '💖', '🌟'] },  { id: 'girly', name: '女子旅', tier: 'pro', head: 'ribbon', cover: 'polaroid', tagline: 'わたしたちの ときめき旅♡',
    fonts: ['Hachi Maru Pop', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#fff7fa', ink: '#5a3d4a', accent: '#f06595', accent2: '#fcc2d7', soft: '#fff0f6' } },
  { id: 'cafe', name: 'おしゃれカフェ', tier: 'pro', head: 'thin', cover: 'hero', tagline: 'slow trip journal',
    fonts: ['Shippori Mincho:wght@500;700', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#fcfaf6', ink: '#4a3b2f', accent: '#b0784a', accent2: '#e3cfae', soft: '#f3ece1' } },
  { id: 'inaka', name: '田舎町ノスタルジー', tier: 'pro', head: 'stamp', cover: 'polaroid', tagline: 'のんびり ゆるり 寄り道の旅',
    fonts: ['Yusei Magic', 'Klee One:wght@400;600'],
    vars: { paper: '#fbf8ee', ink: '#4b3a2a', accent: '#5f9a2e', accent2: '#f08c2b', soft: '#eef3dc' } },
  { id: 'city', name: '都会ナイト', tier: 'pro', head: 'neon', cover: 'film', tagline: 'CITY NIGHT TRIP',
    fonts: ['RocknRoll One', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#14162b', ink: '#f1f3ff', accent: '#ff3cac', accent2: '#2bd2ff', soft: '#23264a' } },
  { id: 'wafu', name: '和風・古都', tier: 'pro', head: 'brush', cover: 'tategaki', tagline: '旅情',
    fonts: ['Shippori Mincho B1:wght@500;800', 'Zen Old Mincho:wght@400;700'],
    vars: { paper: '#faf6ee', ink: '#2b2b2b', accent: '#b0302b', accent2: '#c9a14a', soft: '#f1e9da' } },
  { id: 'showa', name: 'レトロ昭和', tier: 'pro', head: 'retro', cover: 'grid', tagline: 'なつかし紀行',
    fonts: ['Rampart One', 'Kaisei Decol:wght@400;700'],
    vars: { paper: '#fbf1dc', ink: '#4a2c17', accent: '#d9480f', accent2: '#f59f00', soft: '#f6e2bd' } },
  { id: 'spring', name: '春・さくら', tier: 'free', head: 'ribbon', cover: 'collage', tagline: '春のおでかけ',
    fonts: ['Kiwi Maru:wght@500', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#fffafb', ink: '#4a3a40', accent: '#e64980', accent2: '#8ce99a', soft: '#fff0f6' } },
  { id: 'summer', name: '夏・海', tier: 'free', head: 'wave', cover: 'collage', tagline: '夏休みの旅',
    fonts: ['M PLUS Rounded 1c:wght@800', 'M PLUS Rounded 1c:wght@400;700'],
    vars: { paper: '#f4fbff', ink: '#12354a', accent: '#1098ad', accent2: '#ffd43b', soft: '#e3fafc' } },
  { id: 'autumn', name: '秋・紅葉', tier: 'free', head: 'stamp', cover: 'collage', tagline: '秋の味覚と紅葉めぐり',
    fonts: ['Kaisei Tokumin:wght@700', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#fdf6ec', ink: '#4a2e1c', accent: '#d9480f', accent2: '#e8a317', soft: '#fbe9d4' } },
  { id: 'winter', name: '冬・雪', tier: 'free', head: 'line', cover: 'circle', tagline: 'あったか冬旅',
    fonts: ['Zen Maru Gothic:wght@700', 'Zen Maru Gothic:wght@400;700'],
    vars: { paper: '#f5f9ff', ink: '#1e3250', accent: '#4c6ef5', accent2: '#a5d8ff', soft: '#e7f5ff' } },
  { id: 'kidspop', name: 'キッズポップ', tier: 'free', head: 'bubble', cover: 'tilt', tagline: 'わくわく たんけん りょこう！',
    fonts: ['Potta One', 'Kiwi Maru:wght@400;500'],
    vars: { paper: '#fffdf0', ink: '#222222', accent: '#ff6b6b', accent2: '#4dabf7', soft: '#fff3bf' } },
  { id: 'outdoor', name: 'ナチュラル・アウトドア', tier: 'pro', head: 'stamp', cover: 'hero', tagline: 'into the nature',
    fonts: ['Zen Kurenaido', 'Kiwi Maru:wght@400;500'],
    vars: { paper: '#f8fbf3', ink: '#2f3a2a', accent: '#4f8a2e', accent2: '#e0962f', soft: '#e6f0da' } },
  { id: 'luxury', name: 'ラグジュアリー', tier: 'pro', head: 'thin', cover: 'hero', tagline: 'Premium Journey',
    fonts: ['Shippori Mincho B1:wght@500;800', 'Zen Old Mincho:wght@400;700'],
    vars: { paper: '#141414', ink: '#f1e6c8', accent: '#c9a646', accent2: '#8a7440', soft: '#1f1f1f' } },
  { id: 'train', name: '鉄道旅', tier: 'pro', head: 'ticket', cover: 'grid', tagline: '各駅停車の旅',
    fonts: ['Train One', 'Zen Kaku Gothic New:wght@400;700'],
    vars: { paper: '#f7f7f2', ink: '#1f2a44', accent: '#1c5aa8', accent2: '#e8a317', soft: '#e6eef8' } },
  { id: 'note', name: '手書きノート', tier: 'free', head: 'marker', cover: 'polaroid', tagline: 'たびのノート',
    fonts: ['Yomogi', 'Klee One:wght@400;600'],
    vars: { paper: '#fffef8', ink: '#333333', accent: '#4c6ef5', accent2: '#ffe066', soft: '#f8f9fa' } },
  { id: 'pixel', name: 'レトロゲーム', tier: 'pro', head: 'pixel', cover: 'grid', tagline: 'QUEST START!',
    fonts: ['DotGothic16', 'DotGothic16'],
    vars: { paper: '#1b1b3a', ink: '#f8f8f2', accent: '#ffd23f', accent2: '#3bceac', soft: '#2b2b55' } },
];

// 既存テーマの飾り（ステッカー）
const THEME_DECO = {
  tabiban: ['📺', '🎬', '🍡'], anime: ['💥', '⭐', '✨'], girly: ['💗', '🎀', '✨', '🍰'], inaka: ['🌾', '🐸', '🍙', '🌻'],
  spring: ['🌸', '🌷', '🦋', '🍡'], summer: ['🐚', '🌻', '🍉', '🎐'], autumn: ['🍁', '🍂', '🌰', '🍠'], winter: ['❄️', '⛄', '🧣', '♨️'],
  kidspop: ['⭐', '🎈', '🍭', '🌈'], outdoor: ['⛺', '🌲', '🔥', '🏕️'], train: ['🚃', '🚉', '🎫'], note: ['📎', '✏️', '⭐'],
  showa: ['📻', '🍮'], cafe: ['☕', '🍰'], wafu: ['🏮', '🍵'],
};
THEMES.forEach((th) => { if (!th.deco && THEME_DECO[th.id]) th.deco = THEME_DECO[th.id]; });

/* ---------- 持ち物リスト ---------- */const PACKING = {
  base: {
    '貴重品': ['財布・現金', 'スマートフォン', '充電器・モバイルバッテリー', '保険証', 'チケット・予約確認'],
    '身のまわり': ['ハンカチ・ティッシュ', '常備薬', 'マスク', 'エコバッグ'],
    '洗面・衛生': ['歯ブラシセット', 'タオル', 'スキンケア・化粧品'],
    '衣類': ['着替え（{n}泊分）', '下着・靴下', 'パジャマ', '羽織るもの'],
  },
  // 子ども向けは、子どもが自分でチェックできる言葉で（大人の持ち物は入れない）
  kidsBase: {
    'みにつけるもの': ['ハンカチ', 'ティッシュ', 'ぼうし', 'うわぎ'],
    'かばんに いれるもの': ['しおり', 'すいとう', 'おやつ', 'ふでばこ・えんぴつ', 'すきな本・おもちゃ（1つ）'],
    'おとまりセット': ['きがえ（{n}にちぶん）', 'したぎ・くつした', 'パジャマ', 'はブラシ', 'タオル'],
  },
  overnightOnly: ['歯ブラシセット', 'スキンケア・化粧品', '着替え（{n}泊分）', '下着・靴下', 'パジャマ', 'きがえ（{n}にちぶん）', 'したぎ・くつした', 'はブラシ'],
  audience: {
    adult:   { '大人の旅': ['身分証明書', 'しおり・ガイドブック', 'イヤホン', 'アイマスク・耳栓'] },
    kids:    { 'おうちの人と かくにん': ['よいどめ', 'ほけんしょう（コピー）', 'まいごカード（れんらくさき）'] },
    friends: { 'みんなで': ['カメラ・自撮り棒', 'トランプ・ゲーム', 'おそろいアイテム', '小銭（割り勘用）'] },
    family:  { '子どもまわり': ['子どもの保険証・医療証', '子どもの着替え（多め）', 'ウェットティッシュ', 'ビニール袋', 'おやつ・飲み物', '酔い止め', 'お気に入りのおもちゃ'] },
  },
  season: {
    spring: ['花粉症対策', '薄手の上着'],
    summer: ['日焼け止め', '帽子', '虫よけ', '汗ふきシート', '携帯扇風機'],
    autumn: ['重ね着できる服', 'カイロ（朝晩用）'],
    winter: ['手袋・マフラー', 'カイロ', '厚手の上着', 'リップクリーム'],
  },
  tags: {
    onsen:    { label: '♨️ 温泉',     items: ['温泉用タオル', 'ヘアゴム', '湯上りの着替え'] },
    sea:      { label: '🏖️ 海・プール', items: ['水着', 'ラッシュガード', 'ビーチサンダル', 'スマホ防水ケース'] },
    mountain: { label: '⛰️ 山・ハイキング', items: ['歩きやすい靴', 'レインウェア', '行動食', '救急セット'] },
    rain:     { label: '☔ 雨かも',   items: ['折りたたみ傘', '予備のタオル', '替えの靴下'] },
    car:      { label: '🚗 車で行く', items: ['運転免許証', 'ETCカード', 'スマホホルダー', '車内のゴミ袋'] },
    plane:    { label: '✈️ 飛行機',   items: ['搭乗券・eチケット', '液体は100ml以下に'] },
    abroad:   { label: '🌏 海外',     items: ['パスポート', '変換プラグ', '外貨・クレジットカード', '海外旅行保険証'] },
    camera:   { label: '📷 写真をたくさん撮る', items: ['カメラ', '予備バッテリー', 'SDカード'] },
    baby:     { label: '👶 赤ちゃん連れ', items: ['おむつ', 'おしりふき', 'ミルク・離乳食', '抱っこひも'] },
  },
};

// やくそく・ルール（「だれと行く？」に合わせて入れ替わる）
const RULES = {
  adult:   ['集合時間の5分前には集合', '貴重品は各自でしっかり管理', 'お酒はほどほどに', '写真は人やお店に配慮して撮る', '予定はゆるく、気分で寄り道もOK'],
  kids:    ['しゅうごう じかんを まもる', 'まいごに なったら うごかないで まつ', 'しらない ひとに ついて いかない', 'のりものや おみせでは しずかに', 'ゴミは もちかえる', 'いっぱい たのしむ！'],
  friends: ['時間は守る！遅れるときはすぐ連絡', 'お金は割り勘アプリかメモに記録', '別行動するときは声をかけてから', '撮った写真はアルバムで共有', '全力で楽しむ！'],
  family:  ['集合時間をまもる', 'まいごになったら その場で待つ', 'お店や乗り物では しずかに', 'ゴミは持ちかえる', 'たくさん楽しむ！'],
};
const rulesFor = (aud) => (RULES[aud] || RULES.family).join('\n');
const DEFAULT_RULES = RULES.family;

/* ---------- サンプル：下関・門司 旅行のしおり ----------
   （写真をもとに作ったサンプル。座標はおおよその位置です） */
function makeSampleTrip() {
  let n = 0;
  const it = (time, kind, title, o = {}) => Object.assign({
    id: 's' + (++n), time, kind, title, note: '', stay: 30, move: '', moveNote: '',
    lock: true, hl: false, query: '', lat: null, lng: null, geoSrc: '', desc: '', photo: null,
  }, o);
  return {
    id: 'sample-' + Date.now().toString(36),
    title: '下関・門司旅行のしおり',
    subtitle: '関門海峡をわたる 2日間',
    area: '下関',
    startDate: '2025-04-05',
    era: 'wareki',
    audience: 'family',
    theme: 'spring',
    message: 'トンネルを歩いて本州へ！船で巌流島へ！トロッコ列車にも乗るよ。',
    members: 'パパ：運転・カメラ係\nママ：会計係\n子ども：しおり係',
    rules: DEFAULT_RULES.join('\n'),
    notes: '',
    days: [
      { items: [
        it('06:00', 'start', '自宅 出発', { move: 'car', stay: 0 }),
        it('09:00', 'spot', '{門司|もじ}{城址|じょうあと}・めかり公園', { note: '（車をとめる）', query: '和布刈公園', move: 'walk', stay: 20, lat: 33.9606, lng: 130.9705 }),
        it('09:30', 'spot', '関門トンネル{人道|じんどう}', { note: '…歩きで本州へ！', move: 'walk', stay: 25, lat: 33.9636, lng: 130.9620, hl: true,
          desc: '関門海峡の海の下を歩いて渡れるトンネル。全長780mで、途中に福岡県と山口県の県境があります。両側の記念スタンプを集めると記念証がもらえます。' }),
        it('10:00', 'spot', '下関砲台・{壇ノ浦|だんのうら}古戦場跡', { query: 'みもすそ川公園', move: 'bus', moveNote: 'バスで移動（御裳川→唐戸）', stay: 40, lat: 33.9663, lng: 130.9580,
          desc: '壇ノ浦の戦い（1185年）：源氏が平家を破り、平家は滅亡。幼い安徳天皇も入水し、源氏の天下が確立した戦い。\n四国艦隊下関砲撃事件（1864年）：長州藩が外国船を攻撃し、報復として英・仏・蘭・米の艦隊が下関を砲撃した事件。' }),
        it('11:05', 'spot', '関門汽船 発着所（唐戸）', { query: '唐戸桟橋', move: 'ship', moveNote: '船で移動します', stay: 0, lat: 33.9566, lng: 130.9418 }),
        it('11:15', 'spot', '{巌流島|がんりゅうじま}', { note: '〜宮本武蔵・佐々木小次郎像\n散策後、12:15 門司港行に乗船', move: 'ship', stay: 60, lat: 33.9363, lng: 130.9254, hl: true,
          desc: '巌流島の戦い（1612年）：宮本武蔵と佐々木小次郎が決闘したとされる島。武蔵は木刀で小次郎を討ち取ったとされる、剣豪同士の伝説の戦い。' }),
        it('12:30', 'meal', '{門司港|もじこう}着　昼食', { query: '門司港レトロ', note: '〜門司港レトロ散策\n・門司港駅　・タワー　・ブルーウィングもじ\n・オルゴール館　・バナナマン像', move: 'walk', stay: 110, lat: 33.9465, lng: 130.9625 }),
        it('14:30', 'spot', '九州鉄道記念館', { move: 'train', moveNote: '潮風号（トロッコ列車）で移動（16:40最終便）', stay: 80, lat: 33.9437, lng: 130.9595, hl: true }),
        it('16:15', 'spot', '関門海峡めかり駅 着', { query: '関門海峡めかり駅', note: '→ めかり公園に戻る', move: 'car', stay: 15, lat: 33.9567, lng: 130.9682 }),
        it('17:30', 'hotel', 'ビジネスホテル 着', { move: '', stay: 30 }),
        it('18:00', 'meal', '夕食', { stay: 60 }),
        it('19:30', 'event', '下関ゆめタワー', { query: '海峡ゆめタワー', note: 'まだ終わりじゃない！！夕食後、ふたたび外出！！', move: 'car', stay: 60, lat: 33.9512, lng: 130.9262, hl: true }),
        it('20:40', 'onsen', '天然温泉 和楽の湯', { note: '20:50 予約', move: 'car', stay: 80 }),
        it('22:10', 'hotel', 'ホテル着', { note: '…おつかれさま、就寝', stay: 0 }),
      ] },
      { items: [
        it('07:00', 'rest', '起床', { stay: 30 }),
        it('07:30', 'meal', '朝食', { stay: 60 }),
        it('08:30', 'hotel', 'ホテル 発', { move: 'car', stay: 0 }),
        it('08:50', 'spot', '{赤間神宮|あかまじんぐう}', { move: 'walk', stay: 30, lat: 33.9605, lng: 130.9475,
          desc: '壇ノ浦の戦いで亡くなった安徳天皇を祀る神社。竜宮城のような朱色の水天門が目印。平家一門の供養や歴史的遺構があります。' }),
        it('09:20', 'spot', '日清講和記念館', { move: 'walk', stay: 30, lat: 33.9608, lng: 130.9466,
          desc: '下関条約（1895年）：日清戦争の講和条約。清は日本に台湾・遼東半島を割譲し、賠償金を支払うことを約束。日本の国際的地位が向上した重要な条約。' }),
        it('10:00', 'play', 'はい！からっと横丁', { note: '（〜12:30）観覧車やアトラクションで遊ぶ', move: 'walk', stay: 150, lat: 33.9566, lng: 130.9433, hl: true }),
        it('13:00', 'meal', '昼食', { note: '下関名物の瓦そばを食べたい！', move: 'car', stay: 60 }),
        it('14:30', 'start', '{下関|しものせき} 発', { move: 'car', stay: 0 }),
        it('18:00', 'goal', '自宅 到着', { note: 'おつかれさまでした！', stay: 0 }),
      ] },
    ],
    gourmet: [
      { id: 'g1', name: '瓦そば', desc: '熱した瓦の上に茶そば・牛肉・錦糸卵をのせた下関名物。温かい甘めのつゆにつけて食べます。瓦に触れてパリパリになったそばもおいしい！', photo: null },
      { id: 'g2', name: 'ふく料理', desc: '下関では「ふぐ」を「ふく（福）」と呼びます。唐戸市場ではお寿司や揚げ物も楽しめます。', photo: null },
    ],
    packing: [],
    packOpts: { tags: ['car', 'onsen', 'camera'] },
    checks: {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
