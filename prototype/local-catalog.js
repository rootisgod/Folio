import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import binary from '@sqlite.org/sqlite-wasm/sqlite3.wasm'

// One worker owns one immutable File. Give SQLite a window into that file
// instead of copying a reader's entire database into WebAssembly memory.
function registerFile({ capi, wasm, vfs }, file) {
  // Standalone WebKit cannot read File objects inside a blob worker. In
  // that case the main thread transfers its buffer without making a copy.
  const reader = file instanceof Uint8Array ? null : new FileReaderSync()
  const block = 256 * 1024
  let start = 0
  let bytes = reader ? null : file
  const io = new capi.sqlite3_io_methods()
  io.$iVersion = 1
  const fs = new capi.sqlite3_vfs()
  fs.$iVersion = 1
  fs.$szOsFile = capi.sqlite3_file.structInfo.sizeof
  fs.$mxPathname = 128
  const fallback = new capi.sqlite3_vfs(capi.sqlite3_vfs_find(null))
  for (const method of ['$xRandomness', '$xSleep', '$xCurrentTime']) fs[method] = fallback[method]
  fallback.dispose()
  vfs.installVfs({
    vfs: {
      struct: fs,
      name: 'folio-input',
      methods: {
        xOpen(_, name, handle, flags, out) {
          if (!(flags & capi.SQLITE_OPEN_MAIN_DB) || !(flags & capi.SQLITE_OPEN_READONLY))
            return capi.SQLITE_CANTOPEN
          const db = new capi.sqlite3_file(handle)
          db.$pMethods = io.pointer
          db.dispose()
          if (out) wasm.poke32(out, capi.SQLITE_OPEN_READONLY)
          return 0
        },
        xFullPathname: (_, name, size, out) =>
          wasm.cstrncpy(out, name, size) < size ? 0 : capi.SQLITE_CANTOPEN,
        xAccess(_, name, flags, out) {
          wasm.poke32(out, 0)
          return 0
        },
        xDelete: () => capi.SQLITE_READONLY,
      },
    },
    io: {
      struct: io,
      methods: {
        xDeviceCharacteristics: () => capi.SQLITE_IOCAP_IMMUTABLE,
        xSectorSize: () => 4096,
        xFileSize(_, out) {
          wasm.poke64(out, BigInt(file.size ?? file.byteLength))
          return 0
        },
        xRead(_, out, size, offset) {
          const pos = Number(offset)
          try {
            if (reader && (!bytes || pos < start || pos + size > start + bytes.length)) {
              start = Math.floor(pos / block) * block
              bytes = new Uint8Array(
                reader.readAsArrayBuffer(file.slice(start, Math.max(start + block, pos + size)))
              )
            }
            const target = wasm.heap8u().subarray(out, out + size)
            const part = bytes.subarray(pos - start, pos - start + size)
            target.set(part)
            if (part.length === size) return 0
            target.fill(0, part.length)
            return capi.SQLITE_IOERR_SHORT_READ
          } catch {
            return capi.SQLITE_IOERR_READ
          }
        },
        xCheckReservedLock(_, out) {
          wasm.poke32(out, 0)
          return 0
        },
        xFileControl: () => capi.SQLITE_NOTFOUND,
        xWrite: () => capi.SQLITE_READONLY,
        xTruncate: () => capi.SQLITE_READONLY,
        xSync: () => 0,
        xClose: () => 0,
        xLock: () => 0,
        xUnlock: () => 0,
      },
    },
  })
}

export async function openCatalog(file, wanted) {
  globalThis.sqlite3ApiConfig = {
    disable: { vfs: { opfs: true, 'opfs-vfs': true, 'opfs-sahpool': true, kvvfs: true } },
  }
  const module = await WebAssembly.compile(binary)
  const sqlite = await sqlite3InitModule({
    instantiateWasm(imports, done) {
      done(new WebAssembly.Instance(module, imports))
    },
  })
  registerFile(sqlite, file)
  const db = new sqlite.oo1.DB('catalog.db', 'r', 'folio-input')
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;')
    const tables = db.selectValue(
      "SELECT count(*) FROM sqlite_schema WHERE type='table' AND rootpage>0 AND lower(name) IN ('images','records')"
    )
    if (tables !== 2) throw Error('Not a Logos library catalogue')
    const index = new Map()
    // Never dereference an ImageUri or transfer unrelated blobs to JS.
    db.exec({
      sql: `SELECT r.ResourceId, i.RecordId, length(i.Image)
            FROM Images i JOIN Records r ON r.RecordId = i.RecordId
            WHERE typeof(i.Image) = 'blob' AND length(i.Image) > 0`,
      rowMode: 'array',
      callback([resource, key, size]) {
        if (typeof resource !== 'string') return
        const id = resource.trim().toUpperCase()
        if (wanted.has(id) && (!index.has(id) || index.get(id).key < key)) index.set(id, { key, size })
      },
    })
    const image = db.prepare('SELECT Image FROM Images WHERE RecordId=?')
    return {
      index,
      read({ key }) {
        image.reset().bind([key])
        if (image.step()) return image.getBlob(0)
      },
      close() {
        image.finalize()
        db.close()
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}
