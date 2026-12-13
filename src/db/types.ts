// ─── Bean ───────────────────────────────────────────────────────────────────

export type RoastLevel =
  | 'light'
  | 'light-medium'
  | 'medium'
  | 'medium-dark'
  | 'dark'

export interface Bean {
  id: string
  name: string
  /**
   * 産地。ブレンドのときは**代表産地（先頭の1つ）**が入る。
   * 表示系（ジャケットの色・一覧の見出し）はこちらを見る＝ブレンド対応前のコードがそのまま動く。
   */
  origin?: string
  /**
   * ブレンドの構成産地（2件以上で「ブレンド」扱い）。シングルでは未設定。
   * 集計（産地パスポート・分析の産地数）はこちらを見る。比率は持たない
   * （袋に書いていないことが多く、入力の手数が増えるだけなので・§2）。
   * 読み書きは `beanOrigins()` / `isBlendBean()` を通すこと。
   */
  origins?: string[]
  farm?: string
  variety?: string
  process?: string
  roastLevel: RoastLevel
  roastedAt?: string   // ISO date string (YYYY-MM-DD)
  purchasedAt?: string // ISO date string
  initialAmountG?: number // 内容量 (g)。記録の粉量から残量を自動計算する
  priceYen?: number       // 袋の値段（円・税込）。内容量と粉量から1杯のコストを都度計算する（保存しない）
  finishedAt?: string     // 飲み切った日時 (ISO)。設定されるとアーカイブ扱い
  decaf?: boolean         // デカフェ豆。カフェイン推定を通常の10%にする
  stockNote?: string
  /**
   * 同じ商品の袋をまとめる印（リピート購入）。**未設定なら自分の id が系統ID** なので、
   * 既存データは何も書き換えずにそのまま1袋目として成立する。読み出しは `beanLineageId()` を通すこと。
   *
   * 袋ごとに Bean を作るのは意図的。1つの Bean を編集し回すと
   * ①過去の記録の「焙煎から◯日」が新しい袋の日付で表示される ②残量が前の袋の消費を含んで狂う
   * という2つの壊れ方をする（どちらも実際に起きる）。
   */
  lineageId?: string
  /** リスト画像（袋の表面など）。一覧のサムネイルに使う。base64（WebP、非対応環境は JPEG）、最大800px。無くても自然に表示する */
  photoDataUrl?: string
  roaster?: string        // ロースター（焙煎所）
  flavorNotes?: string[]  // 袋に書かれたフレーバーノート（記録の「フレーバー」とは別。豆の説明）
  /** 袋に書かれたおすすめの淹れ方。数値が読めたものはレシピを作るのに使う */
  brewGuide?: BrewGuide
  createdAt: string    // ISO datetime
}

export interface BrewGuide {
  text?: string    // 書いてあるまま（例: 「15g / 220ml / 90℃・中細挽き」）
  doseG?: number
  waterG?: number
  tempC?: number
}

// ─── Equipment ──────────────────────────────────────────────────────────────

export type EquipmentType =
  | 'dripper'
  | 'server'
  | 'grinder'
  | 'kettle'
  | 'scale'
  | 'other'

export interface Equipment {
  id: string
  name: string
  type: EquipmentType
  maker?: string
  sizeNote?: string
  photoDataUrl?: string   // 任意。器具の写真（base64 JPEG、最大800px）。無くても自然に表示する
  createdAt: string
}

// ─── Recipe ─────────────────────────────────────────────────────────────────

export interface Recipe {
  id: string
  name: string
  defaultDoseG?: number      // 粉量 (g)
  defaultWaterG?: number     // 湯量 (g)
  defaultGrindSize?: number  // 挽き目
  defaultTempC?: number      // 湯温 (°C)
  defaultEquipmentId?: string
  createdAt: string
}

// ─── SleepLog（睡眠の主観評価。カフェインとの傾向を見る補助機能） ───────────────
// その朝に記録＝前夜の睡眠。1日1件（date が keyPath）。コーヒー記録とは独立の補助機能。
export interface SleepLog {
  date: string    // 'YYYY-MM-DD'（ローカル日付・1日1件）
  rating: number  // 1..3（1=あまり眠れなかった / 2=ふつう / 3=よく眠れた）
  createdAt: string
  note?: string
}

// ─── CuppingScores（CafeVisit でも共用） ─────────────────────────────────────

export interface CuppingScores {
  acidity?: number    // 酸味 1–5 (0.5 刻み)
  sweetness?: number  // 甘み
  bitterness?: number // 苦味
  body?: number       // ボディ
  aftertaste?: number // 後味
}

// ─── CafeVisit ───────────────────────────────────────────────────────────────

export type CafeDrinkType =
  | 'espresso'
  | 'latte'
  | 'cappuccino'
  | 'flat_white'
  | 'americano'
  | 'filter'
  | 'cold_brew'
  | 'other'

export type CafeDrinkSize = 'S' | 'M' | 'L'

export interface CafeVisit {
  id: string
  visitedAt: string        // ISO datetime
  cafeName: string
  drinkName?: string
  drinkType?: CafeDrinkType
  size?: CafeDrinkSize
  beanOrigin?: string      // 豆の産地
  rating?: number          // 1–5
  flavors: string[]
  cupping?: CuppingScores  // 既存レコードとの後方互換のため optional
  cuppingAverage?: number
  caffeineAmount?: number  // ドリンク種別＋サイズから推定（デカフェは10%）
  decaf?: boolean          // デカフェドリンク
  scene?: string           // シーン（朝の一杯 / 仕事のおとも 等）
  drinkStyle?: string[]    // 飲み方（ブラック / ミルク 等、複数可）
  price?: number           // 円
  photoDataUrl?: string    // 写真（base64 JPEG）
  note?: string
  /**
   * 豆の推定（ホームの「飲んだ感想を残す」→「お店で飲んだ」で付く）。自分で入れた beanOrigin とは混ぜない。
   * beanOrigin があればそちらが優先で、推定は使わない。推定は「豆の好み」にだけ効き、パスポートには押さない
   */
  estimate?: CafeEstimate
  createdAt: string
}

/** お店の一杯の豆の推定（`src/components/cafe/drinkEstimate.ts`） */
export interface CafeEstimate {
  /** 産地（国の表記。ブレンドは複数） */
  origins: string[]
  roastLevel?: RoastLevel
  /** history＝同じ店×ドリンクの自分の過去記録から / chain＝同梱の定番一覧から */
  source: 'history' | 'chain'
}

// ─── CaffeineIntake（コーヒー以外のカフェイン飲料の摂取ログ） ─────────────────
// コーヒー記録（Brew/CafeVisit）とは独立。カフェイン管理の集計にのみ合流させ、
// ライブラリ・分析・ランキングには一切混ぜない（コーヒー記録の世界観を保つ）。

export type CaffeineCategory =
  | 'cafe_coffee' // お店のコーヒー（カフェ記録を使わない人の外の一杯。カフェ記録とは別物で、カフェインにだけ数える）
  | 'energy'      // エナジードリンク
  | 'black_tea'   // 紅茶
  | 'green_tea'   // 緑茶（せん茶）
  | 'oolong_tea'  // ウーロン茶
  | 'cola'        // コーラ
  | 'other'       // その他

export interface CaffeineIntake {
  id: string
  consumedAt: string       // ISO datetime（既定は現在時刻・編集可）
  category: CaffeineCategory
  quantity: number         // 本数/杯数（既定 1）
  caffeineAmount: number   // 推定カフェイン量 (mg) = 代表値 × quantity。参考値
  note?: string            // 任意メモ（銘柄など・自由入力）
  createdAt: string
}

// ─── Brew ───────────────────────────────────────────────────────────────────

// 抽出方法。未設定＝通常のドリップ（後方互換）。drip_bag はドリップバッグ（1杯分の粉が入ったパック）
export type BrewMethod = 'pour_over' | 'drip_bag'

export interface Brew {
  id: string
  brewedAt: string           // ISO datetime
  method?: BrewMethod        // 未設定＝pour_over（通常ドリップ）
  // 'tasting' ＝ ホームの「飲んだ感想を残す」で残した**条件を持たない**記録（星・味・何を飲んだかだけ）。
  // 豆が無ければ「不明」（何を飲んだか分からない）。判定は helpers の isTastingOnly / isUnknownCoffee を通すこと
  entry?: 'tasting'
  beanId?: string
  recipeId?: string
  doseG?: number
  waterG?: number
  grindSize?: number
  tempC?: number
  equipmentId?: string       // 旧: 単一器具。読み取り互換のため残置（新規保存は equipmentIds を使う）
  equipmentIds?: string[]    // 使用した器具（複数可）
  totalTimeSec?: number      // 総抽出時間 (秒)
  pourCount?: number         // 注湯回数
  water?: string             // 使った水（水道水 / 浄水 / 銘柄名など）。習慣なので前回値を引き継ぐ
  rating?: number            // 星評価 1–5
  flavors: string[]          // フレーバーチップ
  scene?: string             // シーン（朝の一杯 / 仕事のおとも 等）
  drinkStyle?: string[]      // 飲み方（ブラック / ミルク 等、複数可）
  cupping: CuppingScores
  cuppingAverage?: number    // カッピング5軸の平均（保存時に計算）
  caffeineAmount?: number    // カフェイン量 (mg)。粉量から自動推定
  photoDataUrl?: string      // 写真（base64 JPEG）
  // 聴いていた曲（任意）。レコード×コーヒーの世界観の記録で、分析には使わない。
  // 個人の嗜好情報のため、データ提供（匿名化）の対象には**しない**（allowlist 方式なので既定で除外）
  musicTitle?: string
  musicArtist?: string
  note?: string
  createdAt: string
}
