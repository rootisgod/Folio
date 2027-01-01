# 1. Keep one Folio interface with a choice of library storage

Accepted for Folio 0.4.0

## Context

The public website and offline HTML are the main ways to use Folio. Some readers want a single personal library they can open from multiple computers. A plain web page cannot own a shared SQLite file on a remote machine. Maintaining two interfaces would also duplicate features and translations.

## Decision

Build the same React application with one storage implementation selected in [storage.js](../../prototype/storage.js). The build removes the other implementation. A browser library never looks for a server. If a server is unavailable, show the connection error and keep unsaved shelf edits in the tab for retry. Never switch the reader to a different library implicitly.

- [Browser storage](../../prototype/browser-storage.js) retains the original IndexedDB stores and localStorage keys. The public Pages build still ships only the browser app and offline ZIP.
- [Server storage](../../prototype/server-storage.js) talks to one same-origin Node.js process. [SQLite](../../server/database.js) holds the catalogue, workspace, spine colours and photographs. The server stores its own `folio.db`. Logos `catalog.db` is only an input for the browser’s local reader.
- [Workspace defaults](../../prototype/setup.js), [backup validation](../../prototype/backup.js), [Smart Shelf rules](../../prototype/smart.js) and the version in `package.json` are shared. Store stable identifiers and rule definitions. The browser reconstructs search indexes and matching books. Full backups can carry current Smart Shelf matches for older readers.
- Both implementations support `startup`, `commitLibrary`, `saveWorkspace`, `storeSpine`, `saveStrips`, `backup` and `restoreSetup`. The browser defers `readArtwork` so a blocked local photo store cannot hide the catalogue. Server startup includes the artwork manifest and `observe` handles revision checks. A changed photo gets a fresh opaque URL and loads only when displayed.

Front covers belong to the device. The [cover worker](../../prototype/cover-worker.js) caches recent Logos image responses under the application scope. It handles only cover images and local previews, leaving navigation and API requests alone. The website and offline HTML also keep explicitly selected thumbnails under `cover:` keys in the existing browser catalogue store. Neither cache enters the server database or a backup. Saved spine colours and personal spine photographs still travel with a full backup.

## Consistency and recovery

Every write carries the revision that the browser last read or committed. SQLite compares it after acquiring its write lock, then advances it in the same transaction. A mismatch rejects the write. Shelf edits queue in order. A visible tab checks the revision while idle and defers updates during edits. Separate catalogue and artwork revisions avoid sending the whole library for a shelf change. This is a single-reader system with no offline merge or separate user accounts.

The server builds a full `.folio` backup from one consistent read transaction. The client previews the file and verifies that spine photos decode before sending it on confirmation. The server validates the archive again and writes everything in one transaction. Keep file reads, image conversion and compression outside SQLite transactions. Empty or unsupported databases must never be silently reset. Use SQLite’s application ID and schema version to distinguish supported files.

## Changing the setup

1. Identify the scope of the new field. Shared preferences belong in `workspaceFrom`. Device-specific preferences, such as Quick open, need an explicit local default. Transient UI state stays out of backups.
2. Add validation, an older-backup fixture and a round trip. Preserve older data keys. Never persist translated labels as identifiers. Update all interface languages.
3. For changes to the database structure, migrate from the previous schema inside a transaction. Open an existing database in tests and verify both success and rollback.
4. Run the unit and browser suites. Check that the website and offline ZIP start empty and never call the server, and that the extracted server ZIP starts with Node LTS alone. Test moving a backup in both directions. Keep release packaging allowlisted so a local database, secrets or an embedded XML cannot enter an archive.
