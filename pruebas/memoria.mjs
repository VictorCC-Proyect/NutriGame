/* Almacén en memoria con la misma forma que Netlify Blobs */
export function memoria() {
  const m = new Map();
  const espera = () => new Promise(r => setTimeout(r, Math.random() * 3));
  return { m,
    async get(k) { await espera(); return m.has(k) ? JSON.parse(m.get(k)) : null; },
    async setJSON(k, v, o = {}) { await espera(); if (o.onlyIfNew && m.has(k)) return { modified: false }; m.set(k, JSON.stringify(v)); return { modified: true }; },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { await espera(); return { blobs: [...m.keys()].filter(k => k.startsWith(prefix)).sort().map(key => ({ key })) }; } };
}
