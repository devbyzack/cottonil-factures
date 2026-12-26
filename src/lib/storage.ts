export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export interface Storage {
  readDb(): Promise<Uint8Array | null>
  writeDb(bytes: Uint8Array): Promise<void>
  putFile(id: string, bytes: Uint8Array): Promise<void>
  getFile(id: string): Promise<Uint8Array | null>
  delFile(id: string): Promise<void>
  saveAs(name: string, bytes: Uint8Array, ext: string): Promise<boolean>
  pickFile(ext: string[]): Promise<{ name: string; bytes: Uint8Array; path?: string } | null>
  restoreFiles(fromDbPath: string): Promise<void>
  pickDir(): Promise<string | null>
  backupTo(dir: string, name: string, bytes: Uint8Array, files: { id: string; name: string }[]): Promise<void>
  where(): Promise<string>
}

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('cottonil-factures', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
let dbp: Promise<IDBDatabase> | null = null
function kv<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  dbp ??= idb()
  return dbp.then(db => new Promise<T>((res, rej) => {
    const q = f(db.transaction('kv', mode).objectStore('kv'))
    q.onsuccess = () => res(q.result as T)
    q.onerror = () => rej(q.error)
  }))
}

function download(name: string, bytes: Uint8Array) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart]))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

const browser: Storage = {
  readDb: () => kv<Uint8Array | undefined>('readonly', s => s.get('db')).then(v => v ?? null),
  writeDb: b => kv('readwrite', s => s.put(b, 'db')).then(() => undefined),
  putFile: (id, b) => kv('readwrite', s => s.put(b, 'file:' + id)).then(() => undefined),
  getFile: id => kv<Uint8Array | undefined>('readonly', s => s.get('file:' + id)).then(v => v ?? null),
  delFile: id => kv('readwrite', s => s.delete('file:' + id)).then(() => undefined),
  saveAs: async (name, b) => { download(name, b); return true },
  pickFile: ext => new Promise(res => {
    const i = document.createElement('input')
    i.type = 'file'
    i.accept = ext.map(e => '.' + e).join(',')
    i.onchange = async () => {
      const f = i.files?.[0]
      res(f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null)
    }
    i.click()
  }),
  pickDir: async () => null,
  backupTo: async (_d, name, b) => download(name, b),
  restoreFiles: async () => undefined,
  where: async () => 'IndexedDB',
}

async function tauriStorage(): Promise<Storage> {
  const fs = await import('@tauri-apps/plugin-fs')
  const dialog = await import('@tauri-apps/plugin-dialog')
  const { appDataDir, join } = await import('@tauri-apps/api/path')
  const { invoke } = await import('@tauri-apps/api/core')
  const base = { baseDir: fs.BaseDirectory.AppData }
  await fs.mkdir('fichiers', { ...base, recursive: true }).catch(() => undefined)
  const DB = 'factures.sqlite'
  return {
    readDb: async () => ((await fs.exists(DB, base)) ? fs.readFile(DB, base) : null),
    writeDb: async b => {
      await fs.writeFile(DB + '.tmp', b, base)
      await fs.rename(DB + '.tmp', DB, { oldPathBaseDir: fs.BaseDirectory.AppData, newPathBaseDir: fs.BaseDirectory.AppData })
    },
    putFile: (id, b) => fs.writeFile('fichiers/' + id, b, base),
    getFile: async id => ((await fs.exists('fichiers/' + id, base)) ? fs.readFile('fichiers/' + id, base) : null),
    delFile: async id => { if (await fs.exists('fichiers/' + id, base)) await fs.remove('fichiers/' + id, base) },
    saveAs: async (name, b, ext) => {
      const p = await dialog.save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
      if (!p) return false
      await fs.writeFile(p, b)
      return true
    },
    pickFile: async ext => {
      const p = await dialog.open({ multiple: false, directory: false, filters: [{ name: ext.join(', ').toUpperCase(), extensions: ext }] })
      if (!p || Array.isArray(p)) return null
      return { name: p.split(/[\\/]/).pop() || 'fichier', bytes: await fs.readFile(p), path: p }
    },
    pickDir: async () => {
      const p = await dialog.open({ directory: true, multiple: false })
      return typeof p === 'string' ? p : null
    },
    backupTo: async (dir, name) => { await invoke('backup', { dir, name }) },
    restoreFiles: async p => { await invoke('restore_files', { dir: p.replace(/[\\/][^\\/]*$/, '') }) },
    where: async () => join(await appDataDir(), DB),
  }
}

export const storage: Promise<Storage> = isTauri ? tauriStorage() : Promise.resolve(browser)
