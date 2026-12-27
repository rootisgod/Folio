import { browserStorage } from './browser-storage.js'
import { createServerStorage } from './server-storage.js'

// Selected at build time. Opening the file or the public website never probes
// a local port. A disconnected server must never fork a second browser library.
export const serverMode = FOLIO_SERVER
export const storage = FOLIO_SERVER ? createServerStorage() : browserStorage
