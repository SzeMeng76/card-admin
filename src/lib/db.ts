import Database from 'better-sqlite3'
import path from 'path'
import bcrypt from 'bcryptjs'

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'cards.db')

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH)
    _db.pragma('journal_mode = WAL')
    _db.pragma('foreign_keys = ON')
    initSchema(_db)
  }
  return _db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_number TEXT UNIQUE NOT NULL,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      balance REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_id INTEGER REFERENCES cards(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      note TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT 'all',
      sent_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT UNIQUE NOT NULL,
      event TEXT NOT NULL,
      payload TEXT NOT NULL,
      received_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `)
  // Migrate: add cvc and cardholder columns if missing
  const cardCols = db.prepare(`PRAGMA table_info(cards)`).all() as any[]
  const colNames = cardCols.map((c: any) => c.name)
  if (!colNames.includes('cvc')) {
    db.exec(`ALTER TABLE cards ADD COLUMN cvc TEXT`)
  }
  if (!colNames.includes('cardholder')) {
    db.exec(`ALTER TABLE cards ADD COLUMN cardholder TEXT`)
  }
  if (!colNames.includes('currency')) {
    db.exec(`ALTER TABLE cards ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'`)
  }
  if (!colNames.includes('billing_address')) {
    db.exec(`ALTER TABLE cards ADD COLUMN billing_address TEXT`)
  }
  if (!colNames.includes('provider')) {
    db.exec(`ALTER TABLE cards ADD COLUMN provider TEXT NOT NULL DEFAULT 'manual'`)
  }
  if (!colNames.includes('provider_card_id')) {
    db.exec(`ALTER TABLE cards ADD COLUMN provider_card_id TEXT`)
  }
  if (!colNames.includes('card_program')) {
    db.exec(`ALTER TABLE cards ADD COLUMN card_program TEXT`)
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_provider_card_id ON cards(provider_card_id) WHERE provider_card_id IS NOT NULL`)

  // Migrate: add telegram_id to users if missing
  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as any[]
  const userColNames = userCols.map((c: any) => c.name)
  if (!userColNames.includes('telegram_id')) {
    db.exec(`ALTER TABLE users ADD COLUMN telegram_id INTEGER`)
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id) WHERE telegram_id IS NOT NULL`)
  }
  if (!userColNames.includes('telegram_link_token')) {
    db.exec(`ALTER TABLE users ADD COLUMN telegram_link_token TEXT`)
  }
  if (!userColNames.includes('telegram_link_expires')) {
    db.exec(`ALTER TABLE users ADD COLUMN telegram_link_expires INTEGER`)
  }

  // Seed default admin if not exists
  const admin = db.prepare('SELECT id FROM users WHERE role = ?').get('admin')
  if (!admin) {
    const password = process.env.ADMIN_PASSWORD || Math.random().toString(36).slice(-10)
    const hash = bcrypt.hashSync(password, 10)
    db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)').run('admin', hash, 'admin')
    console.log(`[card-admin] Default admin created — username: admin  password: ${password}`)
  }
}

// Users
export const db = {
  users: {
    findByUsername: (username: string) =>
      getDb().prepare('SELECT * FROM users WHERE username = ?').get(username) as any,
    findById: (id: number) =>
      getDb().prepare('SELECT id, username, role, created_at FROM users WHERE id = ?').get(id) as any,
    list: () =>
      getDb().prepare('SELECT id, username, role, telegram_id, created_at FROM users ORDER BY created_at DESC').all() as any[],
    create: (username: string, passwordHash: string, role = 'user') =>
      getDb().prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)').run(username, passwordHash, role),
    updatePassword: (id: number, passwordHash: string) =>
      getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id),
    delete: (id: number) =>
      getDb().prepare('DELETE FROM users WHERE id = ?').run(id),
    findByTelegramId: (telegramId: number) =>
      getDb().prepare('SELECT id, username, role FROM users WHERE telegram_id = ?').get(telegramId) as any,
    setTelegramId: (userId: number, telegramId: number) =>
      getDb().prepare('UPDATE users SET telegram_id = ?, telegram_link_token = NULL, telegram_link_expires = NULL WHERE id = ?').run(telegramId, userId),
    setLinkToken: (userId: number, token: string, expires: number) =>
      getDb().prepare('UPDATE users SET telegram_link_token = ?, telegram_link_expires = ? WHERE id = ?').run(token, expires, userId),
    findByLinkToken: (token: string) =>
      getDb().prepare('SELECT id, username, role FROM users WHERE telegram_link_token = ? AND telegram_link_expires > ?').get(token, Date.now()) as any,
    getTelegramId: (userId: number) =>
      (getDb().prepare('SELECT telegram_id FROM users WHERE id = ?').get(userId) as any)?.telegram_id as number | null,
    listAdminTelegramIds: () =>
      (getDb().prepare('SELECT telegram_id FROM users WHERE role = ? AND telegram_id IS NOT NULL').all('admin') as any[]).map((r) => r.telegram_id as number),
    listAllTelegramIds: () =>
      (getDb().prepare('SELECT telegram_id FROM users WHERE telegram_id IS NOT NULL').all() as any[]).map((r) => r.telegram_id as number),
  },
  cards: {
    list: () =>
      getDb().prepare(`SELECT c.*, u.username as owner_name, u.telegram_id as owner_telegram_id FROM cards c LEFT JOIN users u ON c.owner_id = u.id ORDER BY c.created_at DESC`).all() as any[],
    listByOwner: (ownerId: number) =>
      getDb().prepare(`SELECT c.*, u.username as owner_name, u.telegram_id as owner_telegram_id FROM cards c LEFT JOIN users u ON c.owner_id = u.id WHERE c.owner_id = ? ORDER BY c.created_at DESC`).all(ownerId) as any[],
    findById: (id: number) =>
      getDb().prepare('SELECT c.*, u.username as owner_name FROM cards c LEFT JOIN users u ON c.owner_id = u.id WHERE c.id = ?').get(id) as any,
    create: (cardNumber: string, ownerId: number | null, balance: number, note: string, expiresAt: string | null, cvc: string | null, cardholder: string | null, currency: string, billingAddress: string | null = null, provider = 'manual', providerCardId: string | null = null, cardProgram: string | null = null) =>
      getDb().prepare('INSERT INTO cards (card_number, owner_id, balance, note, expires_at, cvc, cardholder, currency, billing_address, provider, provider_card_id, card_program) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(cardNumber, ownerId, balance, note, expiresAt, cvc, cardholder, currency, billingAddress, provider, providerCardId, cardProgram),
    updateStatus: (id: number, status: string) =>
      getDb().prepare('UPDATE cards SET status = ? WHERE id = ?').run(status, id),
    updateNote: (id: number, note: string) =>
      getDb().prepare('UPDATE cards SET note = ? WHERE id = ?').run(note, id),
    updateInfo: (id: number, cvc: string | null, cardholder: string | null, expiresAt: string | null, note: string, ownerId: number | null, currency: string, billingAddress: string | null = null) =>
      getDb().prepare('UPDATE cards SET cvc = ?, cardholder = ?, expires_at = ?, note = ?, owner_id = ?, currency = ?, billing_address = ? WHERE id = ?').run(cvc, cardholder, expiresAt, note, ownerId, currency, billingAddress, id),
    updateCardNumber: (id: number, cardNumber: string) =>
      getDb().prepare('UPDATE cards SET card_number = ? WHERE id = ?').run(cardNumber, id),
    findByCardNumber: (cardNumber: string) =>
      getDb().prepare('SELECT id FROM cards WHERE card_number = ?').get(cardNumber) as { id: number } | undefined,
    // Replace a card: create the new card, optionally move the balance over, freeze the old one.
    replace: (
      oldCard: any,
      next: { cardNumber: string; cvc: string | null; cardholder: string | null; expiresAt: string | null; billingAddress: string | null; transferBalance: boolean; note: string },
      createdBy: number,
    ) => {
      const d = getDb()
      return d.transaction(() => {
        const moved = next.transferBalance ? oldCard.balance : 0
        const oldNote = `Replaced by ${next.cardNumber}`
        const newNote = [next.note, `Replaces ${oldCard.card_number}`].filter(Boolean).join(' | ')
        const res = d.prepare('INSERT INTO cards (card_number, owner_id, balance, note, expires_at, cvc, cardholder, currency, billing_address, provider) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(next.cardNumber, oldCard.owner_id, moved, newNote, next.expiresAt, next.cvc, next.cardholder, oldCard.currency || 'USD', next.billingAddress, 'manual')
        const newId = Number(res.lastInsertRowid)
        d.prepare('UPDATE cards SET status = ?, note = ? WHERE id = ?')
          .run('frozen', [oldCard.note, oldNote].filter(Boolean).join(' | '), oldCard.id)
        if (moved !== 0) {
          d.prepare('UPDATE cards SET balance = 0 WHERE id = ?').run(oldCard.id)
          d.prepare('INSERT INTO transactions (card_id, type, amount, balance_after, note, created_by) VALUES (?, ?, ?, ?, ?, ?)')
            .run(oldCard.id, 'deduct', -moved, 0, oldNote, createdBy)
          d.prepare('INSERT INTO transactions (card_id, type, amount, balance_after, note, created_by) VALUES (?, ?, ?, ?, ?, ?)')
            .run(newId, 'topup', moved, moved, `Replaces ${oldCard.card_number}`, createdBy)
        }
        return newId
      })()
    },
    updateBalance: (id: number, balance: number) =>
      getDb().prepare('UPDATE cards SET balance = ? WHERE id = ?').run(balance, id),
    delete: (id: number) =>
      getDb().prepare('DELETE FROM cards WHERE id = ?').run(id),
    stats: () =>
      getDb().prepare('SELECT COUNT(*) as total, SUM(balance) as totalBalance, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as active FROM cards').get('active') as any,
    balanceByCurrency: () =>
      getDb().prepare('SELECT COALESCE(currency, \'USD\') as currency, SUM(balance) as total FROM cards WHERE status = \'active\' AND provider != \'bitnob\' GROUP BY currency').all() as { currency: string; total: number }[],
    maxBalanceByCurrency: () =>
      getDb().prepare('SELECT COALESCE(currency, \'USD\') as currency, MAX(balance) as max FROM cards WHERE status = \'active\' AND provider != \'bitnob\' GROUP BY currency').all() as { currency: string; max: number }[],
    findByProviderCardId: (providerCardId: string) =>
      getDb().prepare('SELECT c.*, u.username as owner_name FROM cards c LEFT JOIN users u ON c.owner_id = u.id WHERE c.provider_card_id = ?').get(providerCardId) as any,
    listByProvider: (provider: string) =>
      getDb().prepare('SELECT c.*, u.username as owner_name FROM cards c LEFT JOIN users u ON c.owner_id = u.id WHERE c.provider = ?').all(provider) as any[],
    setOwnerByProviderCardId: (providerCardId: string, ownerId: number | null, cardNumber: string, cardholder: string, currency: string) => {
      const existing = getDb().prepare('SELECT id FROM cards WHERE provider_card_id = ?').get(providerCardId) as any
      if (existing) {
        getDb().prepare('UPDATE cards SET owner_id = ? WHERE id = ?').run(ownerId, existing.id)
      } else {
        getDb().prepare('INSERT INTO cards (card_number, owner_id, balance, note, cardholder, currency, provider, provider_card_id) VALUES (?, ?, 0, ?, ?, ?, ?, ?)')
          .run(cardNumber, ownerId, `Issued via Bitnob`, cardholder, currency, 'bitnob', providerCardId)
      }
    },
  },
  transactions: {
    list: (limit = 100) =>
      getDb().prepare(`
        SELECT t.*, c.card_number, c.currency,
               u1.username as created_by_name,
               u2.username as owner_name,
               u2.telegram_id as owner_telegram_id
        FROM transactions t
        LEFT JOIN cards c ON t.card_id = c.id
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON c.owner_id = u2.id
        ORDER BY t.created_at DESC LIMIT ?
      `).all(limit) as any[],
    listByCard: (cardId: number) =>
      getDb().prepare(`
        SELECT t.*, c.card_number, c.currency,
               u1.username as created_by_name,
               u2.username as owner_name,
               u2.telegram_id as owner_telegram_id
        FROM transactions t
        LEFT JOIN cards c ON t.card_id = c.id
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON c.owner_id = u2.id
        WHERE t.card_id = ?
        ORDER BY t.created_at DESC
      `).all(cardId) as any[],
    listByOwner: (ownerId: number) =>
      getDb().prepare(`
        SELECT t.*, c.card_number, c.currency,
               u.username as owner_name,
               u.telegram_id as owner_telegram_id
        FROM transactions t
        JOIN cards c ON t.card_id = c.id
        JOIN users u ON c.owner_id = u.id
        WHERE c.owner_id = ?
        ORDER BY t.created_at DESC
      `).all(ownerId) as any[],
    create: (cardId: number, type: string, amount: number, balanceAfter: number, note: string, createdBy: number, createdAt?: string | null) =>
      getDb().prepare('INSERT INTO transactions (card_id, type, amount, balance_after, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))').run(cardId, type, amount, balanceAfter, note, createdBy, createdAt ?? null),
    update: (id: number, type: string, amount: number, balanceAfter: number, note: string) =>
      getDb().prepare('UPDATE transactions SET type = ?, amount = ?, balance_after = ?, note = ? WHERE id = ?').run(type, amount, balanceAfter, note, id),
    delete: (id: number) =>
      getDb().prepare('DELETE FROM transactions WHERE id = ?').run(id),
    findById: (id: number) =>
      getDb().prepare('SELECT * FROM transactions WHERE id = ?').get(id) as any,
    todayCount: () =>
      (getDb().prepare(`SELECT COUNT(*) as count FROM transactions WHERE date(created_at) = date('now')`).get() as any).count,
    todayCountByOwner: (ownerId: number) =>
      (getDb().prepare(`SELECT COUNT(*) as count FROM transactions t JOIN cards c ON t.card_id = c.id WHERE c.owner_id = ? AND date(t.created_at) = date('now')`).get(ownerId) as any).count as number,
    todayAmount: () =>
      (getDb().prepare(`SELECT COALESCE(SUM(ABS(amount)), 0) as total FROM transactions WHERE date(created_at) = date('now')`).get() as any).total as number,
    todayAmountByOwner: (ownerId: number) =>
      (getDb().prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions t JOIN cards c ON t.card_id = c.id WHERE c.owner_id = ? AND date(t.created_at) = date('now')`).get(ownerId) as any).total as number,
    todayAmountByCurrency: () =>
      getDb().prepare(`SELECT COALESCE(c.currency, 'USD') as currency, COALESCE(SUM(ABS(t.amount)), 0) as total FROM transactions t JOIN cards c ON t.card_id = c.id WHERE date(t.created_at) = date('now') GROUP BY c.currency`).all() as { currency: string; total: number }[],
    todayAmountByCurrencyByOwner: (ownerId: number) =>
      getDb().prepare(`SELECT COALESCE(c.currency, 'USD') as currency, COALESCE(SUM(ABS(t.amount)), 0) as total FROM transactions t JOIN cards c ON t.card_id = c.id WHERE c.owner_id = ? AND date(t.created_at) = date('now') GROUP BY c.currency`).all(ownerId) as { currency: string; total: number }[],
    // 近 30 天每日交易笔数与 USD 金额（金额只计 USD 卡，笔数计全部）；无数据日补 0，口径与 todayCount 的 UTC 日期一致。
    dailyLast30: (ownerId?: number) => {
      const ownerFilter = ownerId ? 'AND c.owner_id = ?' : ''
      const rows = getDb().prepare(`
        SELECT date(t.created_at) as day, COUNT(*) as count,
          COALESCE(SUM(CASE WHEN COALESCE(c.currency, 'USD') = 'USD' THEN ABS(t.amount) ELSE 0 END), 0) as amountUsd
        FROM transactions t JOIN cards c ON t.card_id = c.id
        WHERE date(t.created_at) >= date('now', '-29 days') ${ownerFilter}
        GROUP BY date(t.created_at)
      `).all(...(ownerId ? [ownerId] : [])) as { day: string; count: number; amountUsd: number }[]
      const byDay = new Map(rows.map((r) => [r.day, r]))
      const out: { day: string; count: number; amountUsd: number }[] = []
      for (let i = 29; i >= 0; i--) {
        const d = new Date()
        d.setUTCDate(d.getUTCDate() - i)
        const day = d.toISOString().slice(0, 10)
        const row = byDay.get(day)
        out.push({ day, count: row?.count ?? 0, amountUsd: row?.amountUsd ?? 0 })
      }
      return out
    },
  },
  announcements: {
    create: (message: string, target: string, sentCount: number, failCount: number, createdBy: number) =>
      getDb().prepare('INSERT INTO announcements (message, target, sent_count, fail_count, created_by) VALUES (?, ?, ?, ?, ?)').run(message, target, sentCount, failCount, createdBy),
    list: (limit = 30) =>
      getDb().prepare(`
        SELECT a.*, u.username as created_by_name
        FROM announcements a
        LEFT JOIN users u ON a.created_by = u.id
        ORDER BY a.created_at DESC LIMIT ?
      `).all(limit) as any[],
  },
  webhookEvents: {
    /**
     * Records a delivery. Returns false when the event_id was already seen, so
     * the caller can drop a retry instead of processing it twice.
     */
    record: (eventId: string, event: string, payload: string): boolean => {
      const res = getDb()
        .prepare('INSERT OR IGNORE INTO webhook_events (event_id, event, payload) VALUES (?, ?, ?)')
        .run(eventId, event, payload)
      return res.changes > 0
    },
    has: (eventId: string) =>
      Boolean(getDb().prepare('SELECT 1 FROM webhook_events WHERE event_id = ?').get(eventId)),
    list: (limit = 50) =>
      getDb().prepare('SELECT * FROM webhook_events ORDER BY received_at DESC LIMIT ?').all(limit) as any[],
    prune: (keep = 5000) =>
      getDb().prepare(
        'DELETE FROM webhook_events WHERE id NOT IN (SELECT id FROM webhook_events ORDER BY id DESC LIMIT ?)',
      ).run(keep),
  },
}

import { CURRENCY_SYMBOL } from './currency'

export { CURRENCY_SYMBOL }

export function fmtAmountByCurrency(rows: { currency: string; total: number }[]): string {
  if (!rows.length) return '0.00'
  return rows.map(r => `${CURRENCY_SYMBOL[r.currency] || r.currency}${Number(r.total).toFixed(2)}`).join(' / ')
}

// One line per currency, so multi-currency totals wrap onto separate rows instead of being truncated
export function balanceLines(rows: { currency: string; total: number }[]): string[] {
  return rows.map(r => `${CURRENCY_SYMBOL[r.currency] || r.currency}${Number(r.total).toFixed(2)}`)
}
