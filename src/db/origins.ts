// コーヒー産地のマスター候補（国名＋代表的な地域名）。
// 産地入力のオートコンプリートに使用する。ユーザーの過去入力を優先し、その後にこのリストを提示する。

export const COFFEE_ORIGINS: string[] = [
  // アフリカ
  'エチオピア',
  'エチオピア イルガチェフェ',
  'エチオピア シダモ',
  'エチオピア グジ',
  'エチオピア ハラー',
  'エチオピア リム',
  'ケニア',
  'ケニア ニエリ',
  'ケニア キリニャガ',
  'タンザニア',
  'タンザニア キリマンジャロ',
  'ルワンダ',
  'ブルンジ',
  'ウガンダ',
  'コンゴ民主共和国',
  'マラウイ',
  'ザンビア',
  'カメルーン',
  // 中東
  'イエメン',
  'イエメン モカマタリ',
  // 中南米
  'コロンビア',
  'コロンビア ウイラ',
  'コロンビア ナリーニョ',
  'コロンビア カウカ',
  'コロンビア トリマ',
  'ブラジル',
  'ブラジル セラード',
  'ブラジル ミナスジェライス',
  'ブラジル モジアナ',
  'ブラジル スルデミナス',
  'グアテマラ',
  'グアテマラ アンティグア',
  'グアテマラ ウエウエテナンゴ',
  'グアテマラ アティトラン',
  'コスタリカ',
  'コスタリカ タラス',
  'パナマ',
  'パナマ ボケテ',
  'ホンジュラス',
  'エルサルバドル',
  'ニカラグア',
  'メキシコ',
  'メキシコ オアハカ',
  'メキシコ チアパス',
  'ペルー',
  'ボリビア',
  'エクアドル',
  'ベネズエラ',
  // カリブ
  'ジャマイカ',
  'ジャマイカ ブルーマウンテン',
  'キューバ',
  'ドミニカ共和国',
  'ハイチ',
  'プエルトリコ',
  // 北米・オセアニア
  'ハワイ',
  'ハワイ コナ',
  'パプアニューギニア',
  'オーストラリア',
  // アジア
  'インドネシア',
  'インドネシア スマトラ',
  'インドネシア マンデリン',
  'インドネシア ジャワ',
  'インドネシア トラジャ',
  'インドネシア バリ',
  'ベトナム',
  'タイ',
  'ミャンマー',
  'ラオス',
  'フィリピン',
  '中国 雲南',
  '台湾',
  '台湾 阿里山',
  'インド',
  'インド モンスーン',
  '東ティモール',
  'ネパール',
]

// ─── 産地パスポート用の国マスター ─────────────────────────────────────────
// 上の COFFEE_ORIGINS は「国＋地域」の入力候補。パスポートでは**国の単位**で集める
// （「エチオピア イルガチェフェ」も「エチオピア シダモ」も、同じ国のスタンプにまとめたい）。

export const CONTINENTS = ['アフリカ', '中東', '中南米', 'カリブ', '北米・オセアニア', 'アジア'] as const
export type Continent = typeof CONTINENTS[number]

/**
 * 産地の稀少度。**日本で豆を入手できる難しさ**の目安で、生産量の多寡そのものではない。
 * bronze = 量販店でも見かける … platinum = 日本の店頭ではめったに出会えない。
 * 市場は動くので、流通が変わったら見直してよい（表示も集計も全てこの値から導く）。
 */
export const RARITIES = ['bronze', 'silver', 'gold', 'platinum'] as const
export type Rarity = typeof RARITIES[number]

export interface CoffeeCountry {
  name: string
  continent: Continent
  /**
   * ISO 3166-1 alpha-2 の国コード。国旗絵文字の生成に使う。
   * ハワイは国ではないため国旗が存在せず、ここだけ未設定（頭文字表示に戻る）。
   */
  code?: string
  /** 入手のしやすさ（日本の市場基準）。パスポートの稀少度表示に使う */
  rarity: Rarity
  /** 英字の国名（パスポートのジャケットに刷る）。必須＝国を足したら型エラーで付け忘れに気づく */
  en: string
  /**
   * 世界地図でピンを立てる位置 [緯度, 経度]。国の中心ではなく**主な産地のあたり**
   * （中国＝雲南、ブラジル＝ミナスジェライス、インド＝カルナータカ、ハワイ＝ハワイ島）。
   * 国の形の内側にあることをテストで確かめている（passport/mapGeometry.test.ts）
   */
  pin: [number, number]
}

export const COFFEE_COUNTRIES: CoffeeCountry[] = [
  { name: 'エチオピア',       continent: 'アフリカ', code: 'ET', rarity: 'bronze', en: 'ETHIOPIA', pin: [7.8, 38.6] },
  { name: 'ケニア',           continent: 'アフリカ', code: 'KE', rarity: 'bronze', en: 'KENYA', pin: [0.2, 37.6] },
  { name: 'タンザニア',       continent: 'アフリカ', code: 'TZ', rarity: 'bronze', en: 'TANZANIA', pin: [-6.5, 35.0] },
  { name: 'ルワンダ',         continent: 'アフリカ', code: 'RW', rarity: 'silver', en: 'RWANDA', pin: [-2.0, 29.9] },
  { name: 'ブルンジ',         continent: 'アフリカ', code: 'BI', rarity: 'silver', en: 'BURUNDI', pin: [-3.4, 29.9] },
  { name: 'ウガンダ',         continent: 'アフリカ', code: 'UG', rarity: 'gold', en: 'UGANDA', pin: [1.4, 32.5] },
  { name: 'コンゴ民主共和国', continent: 'アフリカ', code: 'CD', rarity: 'gold', en: 'DR CONGO', pin: [-3.5, 23.5] },
  { name: 'マラウイ',         continent: 'アフリカ', code: 'MW', rarity: 'platinum', en: 'MALAWI', pin: [-13.3, 34.0] },
  { name: 'ザンビア',         continent: 'アフリカ', code: 'ZM', rarity: 'platinum', en: 'ZAMBIA', pin: [-14.0, 27.5] },
  { name: 'カメルーン',       continent: 'アフリカ', code: 'CM', rarity: 'platinum', en: 'CAMEROON', pin: [5.5, 12.0] },
  { name: 'イエメン',         continent: '中東', code: 'YE', rarity: 'silver', en: 'YEMEN', pin: [15.4, 44.5] },
  { name: 'コロンビア',       continent: '中南米', code: 'CO', rarity: 'bronze', en: 'COLOMBIA', pin: [4.5, -74.5] },
  { name: 'ブラジル',         continent: '中南米', code: 'BR', rarity: 'bronze', en: 'BRAZIL', pin: [-19.5, -45.0] },
  { name: 'グアテマラ',       continent: '中南米', code: 'GT', rarity: 'bronze', en: 'GUATEMALA', pin: [15.5, -90.4] },
  { name: 'コスタリカ',       continent: '中南米', code: 'CR', rarity: 'bronze', en: 'COSTA RICA', pin: [10.0, -84.1] },
  { name: 'パナマ',           continent: '中南米', code: 'PA', rarity: 'silver', en: 'PANAMA', pin: [8.5, -80.6] },
  { name: 'ホンジュラス',     continent: '中南米', code: 'HN', rarity: 'silver', en: 'HONDURAS', pin: [14.8, -87.2] },
  { name: 'エルサルバドル',   continent: '中南米', code: 'SV', rarity: 'silver', en: 'EL SALVADOR', pin: [13.75, -88.9] },
  { name: 'ニカラグア',       continent: '中南米', code: 'NI', rarity: 'silver', en: 'NICARAGUA', pin: [12.9, -85.4] },
  { name: 'メキシコ',         continent: '中南米', code: 'MX', rarity: 'silver', en: 'MEXICO', pin: [19.5, -97.5] },
  { name: 'ペルー',           continent: '中南米', code: 'PE', rarity: 'silver', en: 'PERU', pin: [-9.0, -75.5] },
  { name: 'ボリビア',         continent: '中南米', code: 'BO', rarity: 'gold', en: 'BOLIVIA', pin: [-16.5, -65.0] },
  { name: 'エクアドル',       continent: '中南米', code: 'EC', rarity: 'gold', en: 'ECUADOR', pin: [-1.5, -78.5] },
  { name: 'ベネズエラ',       continent: '中南米', code: 'VE', rarity: 'platinum', en: 'VENEZUELA', pin: [8.0, -66.0] },
  { name: 'ジャマイカ',       continent: 'カリブ', code: 'JM', rarity: 'silver', en: 'JAMAICA', pin: [18.1, -77.3] },
  { name: 'キューバ',         continent: 'カリブ', code: 'CU', rarity: 'gold', en: 'CUBA', pin: [21.8, -78.5] },
  { name: 'ドミニカ共和国',   continent: 'カリブ', code: 'DO', rarity: 'gold', en: 'DOMINICAN REP.', pin: [18.9, -70.5] },
  { name: 'ハイチ',           continent: 'カリブ', code: 'HT', rarity: 'platinum', en: 'HAITI', pin: [19.0, -72.5] },
  { name: 'プエルトリコ',     continent: 'カリブ', code: 'PR', rarity: 'platinum', en: 'PUERTO RICO', pin: [18.2, -66.5] },
  { name: 'ハワイ',           continent: '北米・オセアニア', rarity: 'silver', en: 'HAWAII', pin: [19.6, -155.5] },
  { name: 'パプアニューギニア', continent: '北米・オセアニア', code: 'PG', rarity: 'silver', en: 'PAPUA NEW GUINEA', pin: [-6.2, 145.5] },
  { name: 'オーストラリア',   continent: '北米・オセアニア', code: 'AU', rarity: 'platinum', en: 'AUSTRALIA', pin: [-27.0, 151.0] },
  { name: 'インドネシア',     continent: 'アジア', code: 'ID', rarity: 'bronze', en: 'INDONESIA', pin: [0.0, 101.5] },
  { name: 'ベトナム',         continent: 'アジア', code: 'VN', rarity: 'bronze', en: 'VIETNAM', pin: [12.7, 108.0] },
  { name: 'タイ',             continent: 'アジア', code: 'TH', rarity: 'gold', en: 'THAILAND', pin: [18.8, 99.0] },
  { name: 'ミャンマー',       continent: 'アジア', code: 'MM', rarity: 'gold', en: 'MYANMAR', pin: [21.0, 97.0] },
  { name: 'ラオス',           continent: 'アジア', code: 'LA', rarity: 'gold', en: 'LAOS', pin: [15.2, 106.2] },
  { name: 'フィリピン',       continent: 'アジア', code: 'PH', rarity: 'gold', en: 'PHILIPPINES', pin: [15.5, 121.0] },
  { name: '中国',             continent: 'アジア', code: 'CN', rarity: 'silver', en: 'CHINA', pin: [23.0, 101.0] },
  { name: '台湾',             continent: 'アジア', code: 'TW', rarity: 'gold', en: 'TAIWAN', pin: [23.7, 120.95] },
  { name: 'インド',           continent: 'アジア', code: 'IN', rarity: 'silver', en: 'INDIA', pin: [13.0, 76.0] },
  { name: '東ティモール',     continent: 'アジア', code: 'TL', rarity: 'silver', en: 'TIMOR-LESTE', pin: [-8.8, 125.8] },
  { name: 'ネパール',         continent: 'アジア', code: 'NP', rarity: 'gold', en: 'NEPAL', pin: [28.0, 84.0] },
]
