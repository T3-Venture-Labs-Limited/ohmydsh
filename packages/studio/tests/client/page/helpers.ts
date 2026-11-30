// Node 25+ ships a global `localStorage` stub that throws/returns undefined without --localstorage-file and shadows jsdom's: install a plain
// in-memory Storage so tests behave the same on every Node version.
export function installMemoryStorage(): Storage {
  const data = new Map<string, string>()
  const storage: Storage = {
    get length() { return data.size },
    clear: () => { data.clear() },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key) },
    setItem: (key, value) => { data.set(key, String(value)) },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true })
  return storage
}
