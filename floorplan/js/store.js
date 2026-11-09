// Design library storage. Uses IndexedDB (lots of room for screenshots); falls back to
// memory if the browser blocks it (for example some private windows).
// Two stores: "meta" (small: name, dates, thumbnail, stats) and "data" (the full design).

const DB = 'floorplan-studio', VER = 1;
let dbp = null, memory = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('data')) d.createObjectStore('data', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    } catch (e) { rej(e); }
  }).catch(() => { memory = { meta: new Map(), data: new Map() }; return null; });
  return dbp;
}

function run(stores, mode, fn) {
  return open().then(d => {
    if (!d) return fn(null);
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode);
      const req = fn(t);
      t.oncomplete = () => res(req && 'result' in req ? req.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('aborted'));
    });
  });
}

export const store = {
  get persistent() { return !memory; },
  async list() {
    const r = await run(['meta'], 'readonly', t => (t ? t.objectStore('meta').getAll() : null));
    return memory ? [...memory.meta.values()] : r || [];
  },
  async load(id) {
    const r = await run(['data'], 'readonly', t => (t ? t.objectStore('data').get(id) : null));
    const row = memory ? memory.data.get(id) : r;
    return row ? row.state : null;
  },
  async save(meta, state) {
    await run(['meta', 'data'], 'readwrite', t => {
      if (!t) { memory.meta.set(meta.id, { ...meta }); memory.data.set(meta.id, { id: meta.id, state: JSON.parse(JSON.stringify(state)) }); return null; }
      t.objectStore('meta').put(meta);
      t.objectStore('data').put({ id: meta.id, state });
      return null;
    });
  },
  async saveMeta(meta) {
    await run(['meta'], 'readwrite', t => { if (!t) { memory.meta.set(meta.id, { ...meta }); return null; } t.objectStore('meta').put(meta); return null; });
  },
  async remove(id) {
    await run(['meta', 'data'], 'readwrite', t => {
      if (!t) { memory.meta.delete(id); memory.data.delete(id); return null; }
      t.objectStore('meta').delete(id); t.objectStore('data').delete(id); return null;
    });
  },
};
