export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_fails(ip TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE,
     phone TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1)`,
  // status: 'ok' = in the shop's list, 'new' = typed by a supplier and not checked yet
  `CREATE TABLE IF NOT EXISTS medicines(id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE,
     status TEXT NOT NULL DEFAULT 'ok', active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS aliases(key TEXT PRIMARY KEY, name TEXT NOT NULL, medicine_id INTEGER NOT NULL)`,
  // A "round" is one order list sent to all suppliers, with its own link.
  `CREATE TABLE IF NOT EXISTS rounds(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
     created INTEGER NOT NULL, closed INTEGER)`,
  `CREATE TABLE IF NOT EXISTS replies(id INTEGER PRIMARY KEY, round_id INTEGER NOT NULL, supplier_id INTEGER NOT NULL,
     at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS replies_round ON replies(round_id)`,
  `CREATE TABLE IF NOT EXISTS offers(round_id INTEGER NOT NULL, supplier_id INTEGER NOT NULL, medicine_id INTEGER NOT NULL,
     percent REAL NOT NULL, at INTEGER NOT NULL,
     price_cents INTEGER, unit TEXT, PRIMARY KEY(round_id, supplier_id, medicine_id))`,
  `CREATE INDEX IF NOT EXISTS offers_medicine ON offers(medicine_id)`,
  // An offer is a discount (percent) or, when price_cents is set, a fixed price for one unit (percent is then 0).
  // What the boss has filled in but not ordered yet.
  `CREATE TABLE IF NOT EXISTS picks(round_id INTEGER NOT NULL, medicine_id INTEGER NOT NULL, supplier_id INTEGER,
     qty INTEGER NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT '', price_cents INTEGER, PRIMARY KEY(round_id, medicine_id))`,
  `CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, round_id INTEGER NOT NULL,
     supplier_id INTEGER NOT NULL, at INTEGER NOT NULL, cancelled INTEGER)`,
  `CREATE INDEX IF NOT EXISTS orders_round ON orders(round_id)`,
  `CREATE TABLE IF NOT EXISTS order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, medicine_id INTEGER NOT NULL,
     percent REAL NOT NULL, qty INTEGER NOT NULL, unit TEXT NOT NULL, price_cents INTEGER,
     net INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS lines_order ON order_lines(order_id)`,
  `CREATE INDEX IF NOT EXISTS lines_medicine ON order_lines(medicine_id)`,
];

// For databases made before suppliers could give a price. (Whole-number columns also hold 12.5 in SQLite.)
export const UPGRADES = [
  `ALTER TABLE offers ADD COLUMN price_cents INTEGER`,
  `ALTER TABLE offers ADD COLUMN unit TEXT`,
  `ALTER TABLE order_lines ADD COLUMN net INTEGER NOT NULL DEFAULT 0`,
];
