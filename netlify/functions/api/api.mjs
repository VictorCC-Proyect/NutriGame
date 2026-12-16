/* Función de Netlify: enruta /api/* hacia la lógica, con Netlify Blobs como
   almacén (consistencia fuerte) y Netlify Identity (Google) como identidad. */
import { getStore } from "@netlify/blobs";
import { getUser, admin } from "@netlify/identity";
import { handle, empaque } from "./logica.mjs";
import { esAdmin } from "./rol.mjs";
import salas from "./salas.gen.mjs";

/* Identity se consulta por petición; se recuerda 60 s por sesión para no repetir la consulta */
const memoria = new Map();
async function quien(req) {
  const jwt = /(?:^|;\s*)nf_jwt=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1];
  if (!jwt) return null;
  // Al abrir la página o el panel se confirma el rol en el registro: la sesión puede traer uno viejo
  const confirmar = /^\/api\/(yo|admin)(\/|$)/.test(new URL(req.url).pathname);
  const m = memoria.get(jwt);
  if (m && m.t > Date.now() && !confirmar) return m.u;
  const u = await getUser();
  // Sólo cuentas de Google: su correo ya viene verificado. Administrador = rol "admin" puesto a mano en Netlify → Identity
  const prov = u && (u.provider || u.appMetadata?.provider);
  const ok = u && u.email && prov === "google" ? { uid: u.id, email: u.email.toLowerCase(), nombre: u.name || "", admin: esAdmin(u) } : null;
  if (ok && confirmar) {
    try { ok.admin = esAdmin(await admin.getUser(u.id)); }
    catch (e) { console.error("No se pudo confirmar el rol:", e.message); }
  }
  if (memoria.size > 500) memoria.clear();
  if (ok) memoria.set(jwt, { u: ok, t: Date.now() + 60000 });
  return ok;
}

let sembrado = false;
export default async req => {
  const store = getStore({ name: "guardia-nutricia-v2", consistency: "strong" });
  if (!sembrado) { await store.setJSON("s/salas", empaque(salas, Date.now()), { onlyIfNew: true }); sembrado = true; }
  return handle(req, {
  store, quien,
  borrarUsuario: uid => admin.deleteUser(uid)
});
};

export const config = { path: "/api/*" };
