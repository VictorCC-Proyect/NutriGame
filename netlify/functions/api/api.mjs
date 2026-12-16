/* Función de Netlify: enruta /api/* hacia la lógica, con Netlify Blobs como
   almacén (consistencia fuerte) y Netlify Identity (Google) como identidad. */
import { getStore } from "@netlify/blobs";
import { getUser, admin } from "@netlify/identity";
import { handle } from "./logica.mjs";
import salas from "./salas.gen.mjs";

/* Identity se consulta por petición; se recuerda 60 s por sesión para no repetir la consulta */
const memoria = new Map();
async function quien(req) {
  const jwt = /(?:^|;\s*)nf_jwt=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1];
  if (!jwt) return null;
  const m = memoria.get(jwt);
  if (m && m.t > Date.now()) return m.u;
  const u = await getUser();
  // Sólo cuentas de Google: su correo ya viene verificado. Administrador = rol "admin" puesto a mano en Netlify → Identity
  const prov = u && (u.provider || u.appMetadata?.provider);
  const ok = u && u.email && prov === "google" ? { uid: u.id, email: u.email.toLowerCase(), nombre: u.name || "", admin: (u.roles || []).includes("admin") } : null;
  if (memoria.size > 500) memoria.clear();
  if (ok) memoria.set(jwt, { u: ok, t: Date.now() + 60000 });
  return ok;
}

export default async req => handle(req, {
  store: getStore({ name: "guardia-nutricia-v2", consistency: "strong" }),
  quien, salas,
  borrarUsuario: uid => admin.deleteUser(uid)
});

export const config = { path: "/api/*" };
