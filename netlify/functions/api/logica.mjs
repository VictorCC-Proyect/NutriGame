/* =====================================================================
   logica.mjs — API de Guardia Nutricia (independiente de Netlify para
   poder probarla con un almacén en memoria).
   Almacén clave-valor (Netlify Blobs):
     u/<pid>                      {h: sha256(token), nombre, creado}
     d/<col>/<id>                 documento JSON
     i/jugadores/<partida>/<pid>  índice de jugadores por partida
   Colecciones: ranking, jugadores (sólo su dueño escribe) y partidas
   (cualquiera crea; sólo el anfitrión modifica).
   ===================================================================== */
import { createHash } from "node:crypto";

const COLS = new Set(["ranking", "jugadores", "partidas"]);
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 32 * 1024;
const sha = t => createHash("sha256").update(String(t)).digest("hex");
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const err = (msg, status = 400) => json({ error: msg }, status);
const limpiaNombre = n => String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 30);

async function leerCuerpo(req) {
  const txt = await req.text();
  if (txt.length > MAX_BODY) throw Object.assign(new Error("Cuerpo demasiado grande"), { status: 413 });
  try { return JSON.parse(txt || "{}"); } catch { throw Object.assign(new Error("JSON inválido"), { status: 400 }); }
}
/* Verifica que pid/token correspondan a un jugador registrado */
async function autenticar(store, pid, token) {
  if (!ID.test(pid || "") || !token) return false;
  const u = await store.get(`u/${pid}`, { type: "json" });
  return !!(u && u.h === sha(token));
}
/* Merge recursivo de objetos (arrays se reemplazan), como db.update */
function merge(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === "object" && !Array.isArray(v) && a && typeof a[k] === "object" && !Array.isArray(a[k]) ? merge(a[k], v) : v;
  return o;
}

export async function handle(req, store) {
  const url = new URL(req.url);
  const seg = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  try {
    /* ---- registro / cambio de nombre ---- */
    if (seg[0] === "registro" && req.method === "POST") {
      const { pid, token, nombre } = await leerCuerpo(req);
      if (!ID.test(pid || "") || !token || String(token).length < 16) return err("Identidad inválida");
      const nom = limpiaNombre(nombre) || "Jugador";
      const prev = await store.get(`u/${pid}`, { type: "json" });
      if (prev) {
        if (prev.h !== sha(token)) return err("No autorizado", 403);
        await store.setJSON(`u/${pid}`, { ...prev, nombre: nom });
      } else {
        const r = await store.setJSON(`u/${pid}`, { h: sha(token), nombre: nom, creado: Date.now() }, { onlyIfNew: true });
        if (r && r.modified === false) return err("Identificador en uso", 409);
      }
      return json({ ok: true, nombre: nom });
    }
    /* ---- nombres para mostrar ---- */
    if (seg[0] === "nombres" && req.method === "GET") {
      const ids = (url.searchParams.get("ids") || "").split(",").filter(x => ID.test(x)).slice(0, 100);
      const out = {};
      await Promise.all(ids.map(async id => { const u = await store.get(`u/${id}`, { type: "json" }); out[id] = { name: u ? u.nombre : "" }; }));
      return json(out);
    }
    /* ---- documentos ---- */
    if (seg[0] === "doc" && seg.length === 3) {
      const [, col, id] = seg;
      if (!COLS.has(col) || !ID.test(id)) return err("Ruta inválida", 404);
      const key = `d/${col}/${id}`;
      if (req.method === "GET") {
        const d = await store.get(key, { type: "json" });
        return json({ exists: !!d, data: d || null });
      }
      if (req.method !== "POST") return err("Método no permitido", 405);
      const { pid, token, op, data } = await leerCuerpo(req);
      if (!(await autenticar(store, pid, token))) return err("No autorizado", 403);
      if (!["set", "update", "delete"].includes(op)) return err("Operación inválida");
      if (op !== "delete" && (!data || typeof data !== "object" || Array.isArray(data))) return err("Documento inválido");
      const prev = await store.get(key, { type: "json" });
      // Reglas de acceso
      if (col === "partidas") {
        if (prev && prev.host !== pid) return err("Sólo el anfitrión modifica la partida", 403);
        if (!prev && (op !== "set" || data.host !== pid)) return err("Partida inexistente", 404);
      } else if (id !== pid) return err("Sólo puedes escribir tu propio documento", 403);
      if (op === "update" && !prev) return err("El documento no existe", 404);
      if (op === "delete") {
        await store.delete(key);
        if (col === "jugadores" && prev && prev.partida) await store.delete(`i/jugadores/${prev.partida}/${id}`);
        return json({ ok: true });
      }
      const nuevo = op === "set" ? data : merge(prev, data);
      if (col === "partidas" && nuevo.host !== pid) return err("No puedes cambiar el anfitrión", 403);
      await store.setJSON(key, nuevo);
      if (col === "jugadores") {
        if (prev && prev.partida && prev.partida !== nuevo.partida) await store.delete(`i/jugadores/${prev.partida}/${id}`);
        if (nuevo.partida && ID.test(String(nuevo.partida))) await store.set(`i/jugadores/${nuevo.partida}/${id}`, "1");
      }
      return json({ ok: true });
    }
    /* ---- consultas de colección ---- */
    if (seg[0] === "col" && seg.length === 2 && req.method === "GET") {
      const col = seg[1];
      if (!COLS.has(col) || col === "partidas") return err("Ruta inválida", 404);
      const f = url.searchParams.get("f"), v = url.searchParams.get("v");
      const orden = url.searchParams.get("orden"), dir = url.searchParams.get("dir") === "asc" ? 1 : -1;
      const limite = Math.min(200, Math.max(1, +url.searchParams.get("limite") || 100));
      let ids;
      if (col === "jugadores") {
        if (f !== "partida" || !ID.test(v || "")) return err("Consulta no soportada");
        const { blobs } = await store.list({ prefix: `i/jugadores/${v}/` });
        ids = blobs.map(b => b.key.split("/").pop());
      } else {
        const { blobs } = await store.list({ prefix: `d/${col}/` });
        ids = blobs.map(b => b.key.split("/").pop());
      }
      let docs = (await Promise.all(ids.map(async id => ({ id, data: await store.get(`d/${col}/${id}`, { type: "json" }) })))).filter(d => d.data);
      if (f && v != null) docs = docs.filter(d => String(d.data[f]) === v);
      if (orden) docs.sort((a, b) => ((a.data[orden] ?? -Infinity) > (b.data[orden] ?? -Infinity) ? 1 : (a.data[orden] ?? -Infinity) < (b.data[orden] ?? -Infinity) ? -1 : 0) * dir);
      else docs.sort((a, b) => (a.id < b.id ? -1 : 1));
      return json({ docs: docs.slice(0, limite) });
    }
    if (seg[0] === "ping") return json({ ok: true });
    return err("No encontrado", 404);
  } catch (e) {
    console.error(e);
    return err(e.status ? e.message : "Error del servidor", e.status || 500);
  }
}
