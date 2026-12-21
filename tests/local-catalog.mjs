import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

const sqlite = await sqlite3InitModule()

// Real SQLite bytes, made entirely in memory. Record numbers deliberately
// differ from the order of books in the XML. No real account or covers.
export function catalog(rows) {
  const db = new sqlite.oo1.DB()
  try {
    db.exec(`CREATE TABLE Records (RecordId integer primary key, ResourceId string);
      CREATE TABLE Images (RecordId integer primary key not null, ImageUri string, Image blob);`)
    for (const [i, [id, image]] of rows.entries()) {
      db.exec('INSERT INTO Records VALUES (?, ?)', { bind: [i + 10, id] })
      db.exec('INSERT INTO Images VALUES (?, ?, ?)', {
        bind: [i + 10, 'https://example.invalid/cover.jpg', image],
      })
    }
    const bytes = Buffer.from(sqlite.capi.sqlite3_js_db_export(db))
    // Exercise a checkpointed WAL-mode main file without journal sidecars.
    bytes[18] = bytes[19] = 2
    return bytes
  } finally {
    db.close()
  }
}
