import '@testing-library/jest-dom';

/** Node 26 expose un localStorage inerte qui masque celui de jsdom. */
function ensureWebStorage(name: 'localStorage' | 'sessionStorage'): void {
  const current = globalThis[name] as Storage | undefined;
  if (typeof current?.getItem === 'function' && typeof current?.setItem === 'function') return;

  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, name, { value: storage, configurable: true });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, name, { value: storage, configurable: true });
  }
}

ensureWebStorage('localStorage');
ensureWebStorage('sessionStorage');

