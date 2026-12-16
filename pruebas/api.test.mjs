import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../netlify/functions/api/logica.mjs";
import { esAdmin } from "../netlify/functions/api/rol.mjs";
import { memoria } from "./memoria.mjs";
const ADMIN = "admin@ejemplo.test", DIA = 864e5;
function mundo() {
  const store = memoria(); store.m.set("s/salas", JSON.stringify({ js: "SALAS", v: "1", ts: 1 })); let t = Date.UTC(2027, 0, 10);
  const api = async (correo, ruta, body, extra = {}) => {
    const r = await handle(new Request("https://x.test/api/" + ruta, { method: body ? "POST" : "GET", headers: { origin: "https://x.test", ...extra }, body: body ? JSON.stringify(body) : undefined }),
      { store, ahora: () => t, quien: async () => correo ? { uid: "u_" + correo.replace(/\W/g, "_"), email: correo, admin: correo === ADMIN, nombre: correo.split("@")[0] } : null });
    const tx = await r.text(); let j; try { j = JSON.parse(tx); } catch { j = tx; } return { s: r.status, j };
  };
  return { store, api, pasa: ms => { t += ms; }, get t() { return t; } };
}
async function conProfe() {
  const w = mundo(); const c = (await w.api(ADMIN, "admin/crear", { tipo: "profesor", meses: 4, correo: "Profe@Gmail.com" })).j.bonito;
  return { ...w, w, c, t: () => w.t };
}
test("sin sesión no hay nada salvo /yo", async () => { const { api } = mundo();
  assert.deepEqual((await api(null, "yo")).j, { sesion: false });
  for (const r of ["salas", "progreso", "grupo", "actividades", "admin"]) assert.equal((await api(null, r)).s, 401); });
test("cuenta nueva no abre salas de paga ni admin", async () => { const { api } = mundo();
  assert.equal((await api("a@x.mx", "salas")).s, 403); assert.equal((await api("a@x.mx", "admin")).s, 403);
  assert.equal((await api("a@x.mx", "admin/crear", { tipo: "estudiante", meses: 4 })).s, 403); });
test("origen ajeno rechazado", async () => { const { api } = mundo(); assert.equal((await api(ADMIN, "admin/crear", { tipo: "estudiante", meses: 4 }, { origin: "https://malo.test" })).s, 403); });
test("código de estudiante: un solo uso, vence, renueva sin perder días, revoca", async () => {
  const w = mundo(), { api } = w; const a = (await api(ADMIN, "admin/crear", { tipo: "estudiante", meses: 4 })).j.bonito;
  const rs = await Promise.all(["a@x.mx", "b@x.mx", "c@x.mx"].map(u => api(u, "canjear", { codigo: a.toLowerCase() })));
  assert.equal(rs.filter(r => r.s === 200).length, 1); const i = rs.findIndex(r => r.s === 200), yo = ["a@x.mx", "b@x.mx", "c@x.mx"][i];
  assert.equal((await api(yo, "salas")).j, "SALAS"); const h1 = (await api(yo, "yo")).j.acceso.estudiante.hasta; assert.equal(new Date(h1).toISOString().slice(0, 10), "2027-05-10");
  const b = (await api(ADMIN, "admin/crear", { tipo: "estudiante", meses: 12 })).j.codigo; await api(yo, "canjear", { codigo: b });
  assert.equal(new Date((await api(yo, "yo")).j.acceso.estudiante.hasta).toISOString().slice(0, 10), "2028-05-10");
  await api(ADMIN, `admin/${b}/revocar`, {}); assert.equal((await api(yo, "salas")).s, 403); await api(ADMIN, `admin/${b}/reactivar`, {}); assert.equal((await api(yo, "salas")).s, 200);
  w.pasa(500 * DIA); assert.equal((await api(yo, "salas")).s, 403); await api(ADMIN, `admin/${b}/extender`, { meses: 4 }); assert.equal((await api(yo, "salas")).s, 200); });
test("10 códigos malos bloquean una hora", async () => { const w = mundo(), { api } = w;
  for (let i = 0; i < 10; i++) assert.equal((await api("m@x.mx", "canjear", { codigo: "EST-AAAAA" + "ABCDEFGHJK"[i] })).s, 404);
  assert.equal((await api("m@x.mx", "canjear", { codigo: "EST-AAAAAA" })).s, 429); w.pasa(3601e3); assert.equal((await api("m@x.mx", "canjear", { codigo: "EST-AAAAAA" })).s, 404); });
test("grupo: el alumno espera al profesor; 40 a la vez → exactamente 25; quitar libera lugar", async () => {
  const { api, c } = await conProfe(); assert.equal((await api("al0@x.mx", "canjear", { codigo: c })).s, 409);
  assert.equal((await api("profe@gmail.com", "canjear", { codigo: c })).s, 200); assert.equal((await api("profe@gmail.com", "salas")).s, 200);
  const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => api(`al${i}@x.mx`, "canjear", { codigo: c })));
  assert.equal(rs.filter(r => r.s === 200).length, 25); const g = (await api("profe@gmail.com", "grupo")).j; assert.equal(g.alumnos.length, 25);
  const fuera = rs.findIndex(r => r.s !== 200); const uno = g.alumnos[0]; await api("profe@gmail.com", "grupo/quitar", { uid: uno.uid });
  assert.equal((await api(uno.email, "salas")).s, 403); assert.equal((await api(`al${fuera}@x.mx`, "canjear", { codigo: c })).s, 200);
  const otra = g.alumnos[1]; await api(otra.email, "canjear", { codigo: c }); assert.equal((await api("profe@gmail.com", "grupo")).j.alumnos.length, 25);
  assert.equal((await api(otra.email, "actividades", { tipo: "partida", n: 3, salas: ["ncg"], dif: "basico" })).s, 403); });
test("tarea: plazo, calificación, privacidad, cierre y borrado", async () => {
  const x = await conProfe(), { api, c } = x; const P = "profe@gmail.com"; await api(P, "canjear", { codigo: c }); for (const a of ["a@x.mx", "b@x.mx", "c@x.mx"]) await api(a, "canjear", { codigo: c });
  assert.equal((await api(P, "actividades", { tipo: "tarea", n: 2, salas: ["ncg"], dif: "basico", limite: 5 })).s, 400);
  const id = (await api(P, "actividades", { tipo: "tarea", nombre: "T<b>1", n: 2, salas: ["ncg", "x"], dif: "basico", limite: x.t() + 2 * DIA })).j.id;
  assert.equal((await api("ajeno@x.mx", `actividad/${id}`)).s, 403); assert.equal((await api("a@x.mx", `actividad/${id}/avance`, {})).s, 409);
  await api("a@x.mx", `actividad/${id}/entrar`, {}); await api("b@x.mx", `actividad/${id}/entrar`, {});
  const r = await api("a@x.mx", `actividad/${id}/avance`, { hechos: 1, hist: { 0: [["Ev", 1], ["A", .5], ["Dx", 9]] }, np: { 0: 5 }, xpCasos: [100] }); assert.equal(r.j.cal, 2.5);
  const v = (await api("b@x.mx", `actividad/${id}`)).j, ajena = v.res.find(q => q.nombre === "a"); assert.equal(ajena.email, undefined); assert.equal(ajena.cal, undefined); assert.equal(v.a.nombre, "Tb1");
  const pv = (await api(P, `actividad/${id}`)).j; assert.equal(pv.res.length, 2); assert.equal(pv.faltan.length, 1); assert.equal(pv.res.find(q => q.nombre === "a").email, "a@x.mx");
  assert.equal((await api("a@x.mx", `actividad/${id}/limite`, { limite: x.t() + 9 * DIA })).s, 403);
  x.pasa(3 * DIA); assert.equal((await api("a@x.mx", `actividad/${id}/avance`, { hechos: 2 })).s, 409); assert.equal((await api("c@x.mx", `actividad/${id}/entrar`, {})).s, 409);
  await api(P, `actividad/${id}/limite`, { limite: x.t() + DIA }); assert.equal((await api("c@x.mx", `actividad/${id}/entrar`, {})).s, 200);
  await api("a@x.mx", "borrarme", {}); assert.equal((await api(P, `actividad/${id}`)).j.res.length, 2); assert.equal([...x.store.m.keys()].some(k => k.includes("u_a_x_mx")), false);
  await api(P, `actividad/${id}/borrar`, {}); assert.equal((await api(P, `actividad/${id}`)).s, 404); });
test("partida: sólo una viva, transiciones, último envío con gracia", async () => {
  const x = await conProfe(), { api, c } = x; const P = "profe@gmail.com"; await api(P, "canjear", { codigo: c }); await api("a@x.mx", "canjear", { codigo: c });
  const n = () => api(P, "actividades", { tipo: "partida", n: 3, salas: ["car"], dif: "avanzado" }); const p1 = (await n()).j.id, p2 = (await n()).j.id;
  assert.equal((await api(P, `actividad/${p1}`)).j.a.estado, "terminada"); await api("a@x.mx", `actividad/${p2}/entrar`, {}); assert.equal((await api("a@x.mx", `actividad/${p2}/avance`, {})).s, 409);
  await api(P, `actividad/${p2}/estado`, { estado: "jugando" }); assert.equal((await api("a@x.mx", `actividad/${p2}/avance`, { hechos: 1 })).s, 200);
  await api(P, `actividad/${p2}/estado`, { estado: "terminada" }); x.pasa(30e3); assert.equal((await api("a@x.mx", `actividad/${p2}/avance`, { hechos: 2 })).s, 200); x.pasa(60e3); assert.equal((await api("a@x.mx", `actividad/${p2}/avance`, {})).s, 409);
  assert.equal((await api(P, `actividad/${p2}/estado`, { estado: "jugando" })).s, 400); x.pasa(150 * DIA); assert.equal((await api("a@x.mx", "salas")).s, 403); assert.equal((await api(P, "grupo")).s, 403); });

test("rol de administrador", () => {
  for (const u of [{ appMetadata: { roles: ["admin"] } }, { appMetadata: { roles: ["Admin "] } }, { appMetadata: { roles: ["x, admin"] } }, { role: "admin" }]) assert.equal(esAdmin(u), true);
  for (const u of [null, {}, { appMetadata: { roles: ["administrador"] } }, { userMetadata: { roles: ["admin"], role: "admin" }, appMetadata: {} }]) assert.equal(esAdmin(u), false);
});

test("casos de paga: sólo el admin los cambia y se validan", async () => {
  const { api, store } = mundo(), js = ["gine", "pedi", "geri", "onco", "nefro", "digest", "car"].map(a => `registrar('${a}',{});`).join("");
  assert.equal((await api("a@x.mx", "admin/salas", { js })).s, 403); assert.equal((await api(null, "admin/salas", { js })).s, 401);
  assert.equal((await api(ADMIN, "admin/salas", { js: "registrar('pedi')" })).s, 400); assert.equal((await api(ADMIN, "admin/salas", { js: js + "(" })).s, 400);
  assert.equal((await api(ADMIN, "admin/salas", { js })).s, 200); assert.equal((await api(ADMIN, "salas")).j, js); assert.ok(store.m.has("s/salas-prev"));
  const e = (await api(null, "estado")).j; assert.equal(e.salas.length, 8); assert.equal(Object.keys(e).length, 1);
});
