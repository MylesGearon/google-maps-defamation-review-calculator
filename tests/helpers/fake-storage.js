// Mimics chrome.storage.local.{get,set} with promises and an in-memory store.
// Reset between tests by calling reset().
export function createFakeStorage(initial = {}) {
  let store = { ...initial };
  return {
    async get(keys) {
      if (keys == null) return { ...store };
      if (typeof keys === 'string') {
        return keys in store ? { [keys]: store[keys] } : {};
      }
      const out = {};
      for (const k of keys) if (k in store) out[k] = store[k];
      return out;
    },
    async set(items) {
      Object.assign(store, items);
    },
    async clear() {
      store = {};
    },
    _peek() { return store; },
    _reset(initial = {}) { store = { ...initial }; },
  };
}
