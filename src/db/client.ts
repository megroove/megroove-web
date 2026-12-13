import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Bean, Equipment, Recipe, Brew, CafeVisit, CaffeineIntake, SleepLog } from './types'

interface MetaEntry {
  key: string
  value: string
}

interface MegrooveDB extends DBSchema {
  beans:      { key: string; value: Bean }
  equipment:  { key: string; value: Equipment }
  recipes:    { key: string; value: Recipe }
  brews:      { key: string; value: Brew;      indexes: { byBrewedAt:  string } }
  cafeVisits: { key: string; value: CafeVisit; indexes: { byVisitedAt: string } }
  caffeineIntakes: { key: string; value: CaffeineIntake; indexes: { byConsumedAt: string } }
  sleepLogs:  { key: string; value: SleepLog }
  meta:       { key: string; value: MetaEntry }
}

const DB_NAME = 'megroove'
const DB_VERSION = 5

let dbPromise: Promise<IDBPDatabase<MegrooveDB>> | null = null

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<MegrooveDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('beans',     { keyPath: 'id' })
          db.createObjectStore('equipment', { keyPath: 'id' })
          db.createObjectStore('recipes',   { keyPath: 'id' })
          db.createObjectStore('brews',     { keyPath: 'id' })
            .createIndex('byBrewedAt', 'brewedAt')
        }
        if (oldVersion < 2) {
          db.createObjectStore('cafeVisits', { keyPath: 'id' })
            .createIndex('byVisitedAt', 'visitedAt')
        }
        if (oldVersion < 3) {
          // アプリ内部の設定値（userSecret 等）。ユーザーデータのストアとは分離する
          db.createObjectStore('meta', { keyPath: 'key' })
        }
        if (oldVersion < 4) {
          // コーヒー以外のカフェイン飲料の摂取ログ。コーヒー記録とは独立
          db.createObjectStore('caffeineIntakes', { keyPath: 'id' })
            .createIndex('byConsumedAt', 'consumedAt')
        }
        if (oldVersion < 5) {
          // 睡眠の主観評価（1日1件・date が keyPath）。カフェインとの傾向を見る補助機能
          db.createObjectStore('sleepLogs', { keyPath: 'date' })
        }
      },
      // 別タブ／別PWAが古いバージョンで接続していると、こちらのアップグレードが
      // 恒久的にブロックされ、以後すべての読み書きが無言で止まる。表面化させる。
      blocked() {
        console.error('[megroove] DBを開けません（他のMegrooveタブまたはPWAが開いています）。すべてのMegrooveのタブ／PWAを閉じて再読み込みしてください。')
      },
      // 逆に、この接続が別タブの新バージョンへのアップグレードを妨げている場合は、
      // 接続を手放して相手を通す（次回アクセス時に開き直す）。
      blocking() {
        console.warn('[megroove] 新しいバージョンのアップグレードを妨げているため、この接続を閉じます。')
        if (dbPromise) { dbPromise.then(db => db.close()).catch(() => {}); dbPromise = null }
      },
      // 接続が予期せず切れたら、次回 getDB で開き直せるようにキャッシュを捨てる。
      terminated() {
        console.warn('[megroove] DB接続が終了しました。次のアクセスで開き直します。')
        dbPromise = null
      },
    })
    // オープン自体が失敗（アップグレード例外など）したら、無言のハングにせず、
    // 次回リトライできるようにキャッシュを捨てて再送出する。
    dbPromise.catch(err => {
      console.error('[megroove] DBのオープンに失敗しました:', err)
      dbPromise = null
    })
  }
  return dbPromise
}

// ─── Bean ────────────────────────────────────────────────────────────────────

export async function getAllBeans(): Promise<Bean[]> {
  return (await getDB()).getAll('beans')
}
export async function getBean(id: string): Promise<Bean | undefined> {
  return (await getDB()).get('beans', id)
}
export async function putBean(bean: Bean): Promise<void> {
  await (await getDB()).put('beans', bean)
}
export async function deleteBean(id: string): Promise<void> {
  await (await getDB()).delete('beans', id)
}

// ─── Equipment ───────────────────────────────────────────────────────────────

export async function getAllEquipment(): Promise<Equipment[]> {
  return (await getDB()).getAll('equipment')
}
export async function getEquipment(id: string): Promise<Equipment | undefined> {
  return (await getDB()).get('equipment', id)
}
export async function putEquipment(item: Equipment): Promise<void> {
  await (await getDB()).put('equipment', item)
}
export async function deleteEquipment(id: string): Promise<void> {
  await (await getDB()).delete('equipment', id)
}

// ─── Recipe ──────────────────────────────────────────────────────────────────

export async function getAllRecipes(): Promise<Recipe[]> {
  return (await getDB()).getAll('recipes')
}
export async function getRecipe(id: string): Promise<Recipe | undefined> {
  return (await getDB()).get('recipes', id)
}
export async function putRecipe(recipe: Recipe): Promise<void> {
  await (await getDB()).put('recipes', recipe)
}
export async function deleteRecipe(id: string): Promise<void> {
  await (await getDB()).delete('recipes', id)
}

// ─── Brew ────────────────────────────────────────────────────────────────────

export async function getAllBrews(): Promise<Brew[]> {
  return (await getDB()).getAllFromIndex('brews', 'byBrewedAt')
}
export async function getBrew(id: string): Promise<Brew | undefined> {
  return (await getDB()).get('brews', id)
}
export async function putBrew(brew: Brew): Promise<void> {
  await (await getDB()).put('brews', brew)
}
export async function deleteBrew(id: string): Promise<void> {
  await (await getDB()).delete('brews', id)
}
export async function getBrewCount(): Promise<number> {
  return (await getDB()).count('brews')
}

// ─── CafeVisit ───────────────────────────────────────────────────────────────

export async function getAllCafeVisits(): Promise<CafeVisit[]> {
  return (await getDB()).getAllFromIndex('cafeVisits', 'byVisitedAt')
}
export async function getCafeVisitCount(): Promise<number> {
  return (await getDB()).count('cafeVisits')
}
export async function getCafeVisit(id: string): Promise<CafeVisit | undefined> {
  return (await getDB()).get('cafeVisits', id)
}
export async function putCafeVisit(visit: CafeVisit): Promise<void> {
  await (await getDB()).put('cafeVisits', visit)
}
export async function deleteCafeVisit(id: string): Promise<void> {
  await (await getDB()).delete('cafeVisits', id)
}

// ─── CaffeineIntake（コーヒー以外のカフェイン飲料） ────────────────────────────

export async function getAllCaffeineIntakes(): Promise<CaffeineIntake[]> {
  return (await getDB()).getAllFromIndex('caffeineIntakes', 'byConsumedAt')
}
export async function putCaffeineIntake(intake: CaffeineIntake): Promise<void> {
  await (await getDB()).put('caffeineIntakes', intake)
}
export async function deleteCaffeineIntake(id: string): Promise<void> {
  await (await getDB()).delete('caffeineIntakes', id)
}

// ─── SleepLog（睡眠の主観評価。1日1件・date が keyPath＝上書き保存） ────────────

export async function getAllSleepLogs(): Promise<SleepLog[]> {
  return (await getDB()).getAll('sleepLogs')
}
export async function getSleepLog(date: string): Promise<SleepLog | undefined> {
  return (await getDB()).get('sleepLogs', date)
}
export async function putSleepLog(log: SleepLog): Promise<void> {
  await (await getDB()).put('sleepLogs', log)
}
export async function deleteSleepLog(date: string): Promise<void> {
  await (await getDB()).delete('sleepLogs', date)
}

// ─── Meta（userSecret 等の内部値） ────────────────────────────────────────────

export async function getMeta(key: string): Promise<string | undefined> {
  return (await (await getDB()).get('meta', key))?.value
}

export async function setMeta(key: string, value: string): Promise<void> {
  await (await getDB()).put('meta', { key, value })
}

// データ提供の仮名ID導出に使う端末固有の秘密値（32バイト hex）。
// バックアップに含めて機種変更後もポイント継続できるようにする。
export async function getOrCreateUserSecret(): Promise<string> {
  const existing = await getMeta('userSecret')
  if (existing) return existing
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
  await setMeta('userSecret', hex)
  return hex
}

// AI 解析の回数制限に使う端末ID（UUID）。Worker 側で1日の回数を数えるためだけに送る。
// バックアップには含めない（機種変更で引き継ぐ必要がなく、含めると端末をまたいで回数を共有してしまう）
export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await getMeta('deviceId')
  if (existing) return existing
  const id = crypto.randomUUID()
  await setMeta('deviceId', id)
  return id
}

// ─── Clear all ───────────────────────────────────────────────────────────────

export async function clearAllData(): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(
    ['beans', 'equipment', 'recipes', 'brews', 'cafeVisits', 'caffeineIntakes', 'sleepLogs'],
    'readwrite',
  )
  await Promise.all([
    tx.objectStore('beans').clear(),
    tx.objectStore('equipment').clear(),
    tx.objectStore('recipes').clear(),
    tx.objectStore('brews').clear(),
    tx.objectStore('cafeVisits').clear(),
    tx.objectStore('caffeineIntakes').clear(),
    tx.objectStore('sleepLogs').clear(),
  ])
  await tx.done
}
