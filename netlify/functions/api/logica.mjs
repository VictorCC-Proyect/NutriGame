/* =====================================================================
   logica.mjs — API de Guardia Nutricia (independiente de Netlify: recibe
   almacén, identidad y salas, para poder probarla en memoria).
   Claves del almacén:
     c/<uid>                 cuenta {email,nombre,estudiante:{codigo}|null,grupos:[codigo],creado}
     k/<CODIGO>              código {tipo:estudiante|profesor,meses,nota,correo,creado,uid,desde,hasta,revocado}
     kc/<CODIGO>             candado de un solo uso (onlyIfNew)
     l/<CODIGO>/<01..25>     lugar de alumno {uid,nombre,email,ts} (onlyIfNew: nunca hay 26)
     a/<id>                  actividad (partida en vivo o tarea)
     g/<CODIGO>/<id>         índice de actividades por grupo
     r/<id>/<uid>            avance y resultados de un alumno en una actividad
     s/salas                 casos de paga {js,v,ts} (s/salas-prev: versión anterior). No están en el repositorio
     p/<uid>                 progreso personal · rk/<uid> ranking opcional · f/<uid> intentos fallidos
   ===================================================================== */
import { randomInt, createHash } from "node:crypto";

export const CUPO = 25;
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";            // sin 0/O ni 1/I
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const AREAS = new Set(["ncg", "gine", "pedi", "geri", "onco", "nefro", "digest", "car", "uci"]);
const DIFS = new Set(["basico", "intermedio", "avanzado"]);
const GRACIA = 60000;                                       // para el último envío al cerrar
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
class Falla extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
const texto = (t, n) => String(t ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const num = (x, a, b) => Math.min(b, Math.max(a, Number.isFinite(+x) ? +x : a));
const azar = n => Array.from({ length: n }, () => ABC[randomInt(ABC.length)]).join("");
const norm = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const bonito = c => c.slice(0, 3) + "-" + c.slice(3);
function sumaMeses(t, m) { const d = new Date(t), dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m); d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime(); }

/* Revisa el archivo de casos antes de guardarlo: completo y sin errores de escritura */
export function empaque(js, ts) {
  if (typeof js !== "string" || !["gine", "pedi", "geri", "onco", "nefro", "digest", "car"].every(a => js.includes(`registrar('${a}'`))) throw new Falla("Ese archivo no tiene las 7 salas completas");
  try { new Function(js); } catch (e) { throw new Falla("El archivo tiene un error y no se guardó: " + e.message); }
  return { js, v: createHash("sha256").update(js).digest("hex").slice(0, 8), ts };
}

async function cuerpo(req, max = 48 * 1024) {
  const t = await req.text();
  if (t.length > max) throw new Falla("Son demasiados datos", 413);
  let o; try { o = JSON.parse(t || "{}"); } catch { throw new Falla("Datos inválidos"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Falla("Datos inválidos");
  return o;
}

export async function handle(req, { store, quien, borrarUsuario, ahora = () => Date.now() }) {
  const url = new URL(req.url), seg = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const leer = k => store.get(k, { type: "json" });
  const poner = (k, v, o) => store.setJSON(k, v, o);
  const lista = async p => (await store.list({ prefix: p })).blobs.map(b => b.key);
  const varios = ks => Promise.all(ks.map(leer));
  const POST = req.method === "POST";

  const vigente = k => !!(k && !k.revocado && k.hasta && k.hasta > ahora());
  const lugarDe = async (cod, uid) => { const ks = await lista(`l/${cod}/`); const ds = await varios(ks); const i = ds.findIndex(d => d && d.uid === uid); return i < 0 ? null : { k: ks[i], d: ds[i] }; };

  /* Acceso calculado SIEMPRE en el servidor a partir de los códigos vivos */
  async function acceso(yo, cta) {
    const admin = yo.admin === true;
    const out = { admin, profesor: null, estudiante: null, grupos: [], todo: admin };
    const est = cta.estudiante && await leer(`k/${cta.estudiante.codigo}`);
    if (est) { out.estudiante = { hasta: est.hasta, activo: vigente(est) }; if (vigente(est)) out.todo = true; }
    const pro = cta.profesor && await leer(`k/${cta.profesor.codigo}`);
    if (pro) { out.profesor = { codigo: cta.profesor.codigo, bonito: bonito(cta.profesor.codigo), hasta: pro.hasta, activo: vigente(pro) }; if (vigente(pro)) out.todo = true; }
    for (const c of cta.grupos || []) {
      const k = await leer(`k/${c}`); if (!k) continue;
      if (!(await lugarDe(c, yo.uid))) continue;
      out.grupos.push({ codigo: c, profesor: k.nombreProfe || "Tu profesor", hasta: k.hasta, activo: vigente(k) });
    }
    out.salas = out.todo || out.grupos.some(g => g.activo);
    return out;
  }
  async function sesion(obliga = true) {
    const yo = await quien(req);
    if (!yo) { if (obliga) throw new Falla("Entra con tu cuenta de Google", 401); return null; }
    let cta = await leer(`c/${yo.uid}`);
    if (!cta) { cta = { email: yo.email, nombre: texto(yo.nombre, 40) || yo.email.split("@")[0], estudiante: null, profesor: null, grupos: [], creado: ahora() }; await poner(`c/${yo.uid}`, cta); }
    return { yo, cta, acc: await acceso(yo, cta) };
  }
  const profeActivo = s => { if (!(s.acc.profesor && s.acc.profesor.activo)) throw new Falla("Necesitas un plan de profesor activo", 403); return s.acc.profesor.codigo; };
  const soloAdmin = s => { if (!s.acc.admin) throw new Falla("No autorizado", 403); };

  /* Actividad + comprobación de que quien pregunta pertenece a ella */
  async function actividad(id, s) {
    if (!ID.test(id || "")) throw new Falla("No encontrado", 404);
    const a = await leer(`a/${id}`); if (!a) throw new Falla("Esa actividad ya no existe", 404);
    const host = a.host === s.yo.uid;
    if (!host && !s.acc.grupos.some(g => g.codigo === a.grupo && g.activo)) throw new Falla("Esta actividad es de otro grupo. Pide a tu profesor su código.", 403);
    if (host) profeActivo(s);
    return { a, host };
  }
  const abierta = a => a.tipo === "tarea" ? a.estado !== "terminada" && a.limite > ahora() : a.estado === "jugando";
  const pub = (id, a) => ({ id, tipo: a.tipo, nombre: a.nombre, n: a.n, salas: a.salas, dif: a.dif, seed: a.seed, estado: a.tipo === "tarea" && a.limite <= ahora() ? "terminada" : a.estado, creada: a.creada, inicio: a.inicio, fin: a.fin, limite: a.limite });

  try {
    if (POST) { const o = req.headers.get("origin"); if (!o || new URL(o).host !== (req.headers.get("x-forwarded-host") || url.host)) throw new Falla("Origen no permitido", 403); }

    if (seg[0] === "yo" && !POST) {
      const s = await sesion(false);
      return json(s ? { sesion: true, uid: s.yo.uid, email: s.yo.email, nombre: s.cta.nombre, acceso: s.acc } : { sesion: false });
    }
    if (seg[0] === "estado" && !POST) { const d = await leer("s/salas"); return json({ salas: d ? d.v : null }); }
    const s = await sesion(), { yo, cta, acc } = s;

    if (seg[0] === "nombre" && POST) {
      const n = texto((await cuerpo(req)).nombre, 40); if (!n) throw new Falla("Escribe tu nombre");
      cta.nombre = n; await poner(`c/${yo.uid}`, cta);
      for (const g of cta.grupos || []) { const l = await lugarDe(g, yo.uid); if (l) await poner(l.k, { ...l.d, nombre: n }); }
      if (cta.profesor) { const k = await leer(`k/${cta.profesor.codigo}`); if (k) await poner(`k/${cta.profesor.codigo}`, { ...k, nombreProfe: n }); }
      return json({ ok: true, nombre: n });
    }

    if (seg[0] === "canjear" && POST) {
      const f = await leer(`f/${yo.uid}`), vivos = f && ahora() - f.t < 3600e3 ? f.n : 0;
      if (vivos >= 10) throw new Falla("Demasiados intentos. Espera una hora y revisa bien tu código.", 429);
      const cod = norm((await cuerpo(req)).codigo), k = cod.length >= 8 && cod.length <= 12 ? await leer(`k/${cod}`) : null;
      if (!k || k.revocado) { await poner(`f/${yo.uid}`, { n: vivos + 1, t: vivos ? f.t : ahora() }); throw new Falla("Ese código no existe o ya no es válido. Revisa que esté bien escrito.", 404); }
      if (k.tipo === "estudiante") {
        if (k.uid === yo.uid) throw new Falla("Ya activaste este código en tu cuenta");
        if (k.uid || (await poner(`kc/${cod}`, { uid: yo.uid }, { onlyIfNew: true })).modified === false) throw new Falla("Este código ya lo usó otra cuenta", 409);
        const previo = cta.estudiante && await leer(`k/${cta.estudiante.codigo}`);
        const desde = vigente(previo) ? previo.hasta : ahora();       // renovar suma, no pierde días
        await poner(`k/${cod}`, { ...k, uid: yo.uid, correoUso: yo.email, desde: ahora(), hasta: sumaMeses(desde, k.meses) });
        cta.estudiante = { codigo: cod }; await poner(`c/${yo.uid}`, cta);
      } else if (k.correo === yo.email) {                             // el profesor dueño del grupo
        if (!k.hasta) await poner(`k/${cod}`, { ...k, uid: yo.uid, nombreProfe: cta.nombre, desde: ahora(), hasta: sumaMeses(ahora(), k.meses) });
        cta.profesor = { codigo: cod }; await poner(`c/${yo.uid}`, cta);
      } else {                                                        // un alumno de ese profesor
        if (!k.hasta) throw new Falla("Tu profesor todavía no activa su grupo. Pídele que entre primero con su cuenta.", 409);
        if (!vigente(k)) throw new Falla("El grupo de tu profesor ya venció", 409);
        if (!(await lugarDe(cod, yo.uid))) {
          let dentro = false;
          for (let i = 1; i <= CUPO && !dentro; i++) {
            const r = await poner(`l/${cod}/${String(i).padStart(2, "0")}`, { uid: yo.uid, nombre: cta.nombre, email: yo.email, ts: ahora() }, { onlyIfNew: true });
            dentro = r.modified !== false;
          }
          if (!dentro) throw new Falla(`El grupo ya está lleno (${CUPO} alumnos). Avísale a tu profesor.`, 409);
        }
        cta.grupos = [...new Set([...(cta.grupos || []), cod])]; await poner(`c/${yo.uid}`, cta);
      }
      return json({ ok: true, acceso: await acceso(yo, cta) });
    }

    if (seg[0] === "salas" && !POST) {
      if (!acc.salas) throw new Falla("Tu cuenta no tiene acceso a estas salas", 403);
      const d = await leer("s/salas"); if (!d) throw new Falla("Las salas no están disponibles por ahora. Intenta más tarde.", 503);
      return new Response(d.js, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "private, no-store" } });
    }

    if (seg[0] === "progreso") {
      if (!POST) return json({ s: await leer(`p/${yo.uid}`) });
      const { s: st } = await cuerpo(req, 400 * 1024);
      if (!st || typeof st !== "object") throw new Falla("Progreso inválido");
      await poner(`p/${yo.uid}`, st); return json({ ok: true });
    }

    if (seg[0] === "ranking") {
      if (POST) {
        const b = await cuerpo(req);
        if (!b.on) await store.delete(`rk/${yo.uid}`);
        else await poner(`rk/${yo.uid}`, { nombre: cta.nombre, xp: num(b.xp, 0, 1e7), casos: num(b.casos, 0, 1e6), prec: num(b.prec, 0, 100), nivel: num(b.nivel, 1, 999) });
        return json({ ok: true });
      }
      const ks = await lista("rk/"), ds = await varios(ks);
      return json({ lista: ds.map((d, i) => d && { ...d, yo: ks[i] === `rk/${yo.uid}` }).filter(Boolean).sort((a, b) => b.xp - a.xp).slice(0, 30) });
    }

    /* ---------- profesor: su grupo ---------- */
    if (seg[0] === "grupo") {
      const cod = profeActivo(s);
      if (POST && seg[1] === "quitar") {
        const l = await lugarDe(cod, String((await cuerpo(req)).uid)); if (l) await store.delete(l.k);
        return json({ ok: true });
      }
      const ds = (await varios(await lista(`l/${cod}/`))).filter(Boolean);
      return json({ codigo: bonito(cod), cupo: CUPO, alumnos: ds.map(({ uid, nombre, email, ts }) => ({ uid, nombre, email, ts })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) });
    }

    /* ---------- actividades: partidas en vivo y tareas ---------- */
    if (seg[0] === "actividades") {
      if (POST) {
        const cod = profeActivo(s), b = await cuerpo(req);
        const areas = [...new Set(Array.isArray(b.salas) ? b.salas : [])].filter(x => AREAS.has(x));
        if (!areas.length) throw new Falla("Elige al menos un área");
        if (!DIFS.has(b.dif)) throw new Falla("Elige la dificultad");
        const tarea = b.tipo === "tarea", limite = tarea ? +b.limite : 0;
        if (tarea && !(limite > ahora() + 5 * 60e3 && limite < ahora() + 200 * 864e5)) throw new Falla("La fecha límite debe ser en el futuro");
        if (!tarea) for (const id of (await lista(`g/${cod}/`)).map(k => k.split("/").pop())) {   // una partida en vivo a la vez
          const x = await leer(`a/${id}`); if (x && x.tipo === "partida" && x.estado !== "terminada") await poner(`a/${id}`, { ...x, estado: "terminada", fin: ahora() });
        }
        const id = azar(10);
        const a = { tipo: tarea ? "tarea" : "partida", grupo: cod, host: yo.uid, nombre: texto(b.nombre, 50) || (tarea ? "Tarea" : "Partida"), n: num(Math.round(b.n), 1, 20), salas: areas, dif: b.dif, seed: randomInt(2 ** 31 - 1), estado: tarea ? "jugando" : "lobby", creada: ahora(), inicio: tarea ? ahora() : 0, fin: 0, limite };
        await poner(`a/${id}`, a); await poner(`g/${cod}/${id}`, 1);
        return json({ id });
      }
      const cods = [...(acc.profesor && acc.profesor.activo ? [acc.profesor.codigo] : []), ...acc.grupos.filter(g => g.activo).map(g => g.codigo)];
      const out = [];
      for (const cod of new Set(cods)) {
        const ids = (await lista(`g/${cod}/`)).map(k => k.split("/").pop()), as = await varios(ids.map(i => `a/${i}`));
        const mia = acc.profesor && cod === acc.profesor.codigo;
        await Promise.all(as.map(async (a, i) => {
          if (!a) return;
          const o = { ...pub(ids[i], a), mia };
          if (mia) o.hechos = (await lista(`r/${ids[i]}/`)).length; else { const r = await leer(`r/${ids[i]}/${yo.uid}`); o.yo = r && { hechos: r.hechos, fin: r.fin, xp: r.xp, cal: r.cal }; o.profesor = acc.grupos.find(g => g.codigo === cod).profesor; }
          out.push(o);
        }));
      }
      return json({ lista: out.sort((a, b) => b.creada - a.creada) });
    }

    if (seg[0] === "actividad" && seg[1]) {
      const { a, host } = await actividad(seg[1], s), id = seg[1];
      if (!POST) {
        const ks = await lista(`r/${id}/`), ds = await varios(ks);
        const res = ds.map((d, i) => { if (!d) return null; const uid = ks[i].split("/").pop();
          return host || uid === yo.uid ? { uid, ...d } : { uid, nombre: d.nombre, xp: d.xp, hechos: d.hechos, aciertos: d.aciertos, resp: d.resp, fin: d.fin, finTs: d.finTs }; }).filter(Boolean);
        let faltan; if (host) { const ya = new Set(res.map(r => r.uid)); faltan = (await varios(await lista(`l/${a.grupo}/`))).filter(l => l && !ya.has(l.uid)).map(l => ({ uid: l.uid, nombre: l.nombre, email: l.email })); }
        return json({ a: pub(id, a), host, res, faltan, ahora: ahora() });
      }
      if (seg[2] === "entrar") {
        if (host) throw new Falla("Eres el profesor de esta actividad");
        let r = await leer(`r/${id}/${yo.uid}`);
        if (!r) {
          if (a.tipo === "tarea" ? !abierta(a) : a.estado === "terminada") throw new Falla(a.tipo === "tarea" ? "Esta tarea ya cerró" : "Esta partida ya terminó", 409);
          r = { nombre: cta.nombre, email: yo.email, xp: 0, xpCasos: [], hechos: 0, caso: 0, paso: 0, sc: [], aciertos: 0, resp: 0, aciertosBase: 0, respBase: 0, fase: "", hist: {}, np: {}, cal: 0, leyendo: false, lastActiveAt: ahora(), fin: false, finTs: 0, unido: ahora() };
          await poner(`r/${id}/${yo.uid}`, r, { onlyIfNew: true });
        }
        return json({ r });
      }
      if (seg[2] === "avance") {
        const prev = await leer(`r/${id}/${yo.uid}`); if (!prev) throw new Falla("Primero entra a la actividad", 409);
        const cierre = a.tipo === "tarea" ? a.limite : a.fin;
        const cerrado = a.tipo === "tarea" ? ahora() > a.limite + GRACIA || (a.estado === "terminada" && ahora() > a.fin + GRACIA) : a.estado === "lobby" || (a.estado === "terminada" && ahora() > cierre + GRACIA);
        if (cerrado) throw new Falla("La actividad ya cerró; este avance no se guardó", 409);
        const b = await cuerpo(req), hist = {}, np = {};
        for (let i = 0; i < a.n; i++) {
          const h = b.hist && b.hist[i]; if (!Array.isArray(h)) { if (prev.hist[i]) { hist[i] = prev.hist[i]; np[i] = prev.np[i]; } continue; }
          hist[i] = h.slice(0, 12).map(x => [texto(x && x[0], 3), num(x && x[1], 0, 1), texto(x && x[2], 60)]);
          np[i] = num(Math.round(b.np && b.np[i]), Math.max(1, hist[i].length), 12);
        }
        /* Calificación 0–10: promedio de los casos; lo no contestado vale 0 */
        const cal = Math.round(Array.from({ length: a.n }, (_, i) => hist[i] ? hist[i].reduce((x, y) => x + y[1], 0) / np[i] : 0).reduce((x, y) => x + y, 0) / a.n * 100) / 10;
        const hechos = Math.max(prev.hechos, num(Math.round(b.hechos), 0, a.n)), fin = hechos >= a.n;
        const arr = (v, n, m) => (Array.isArray(v) ? v : []).slice(0, n).map(x => num(x, 0, m));
        const r = { ...prev, nombre: cta.nombre, xpCasos: arr(b.xpCasos, a.n, 2000), hechos, caso: num(Math.round(b.caso), 0, a.n), paso: num(Math.round(b.paso), 0, 12), sc: arr(b.sc, 12, 1), aciertos: num(b.aciertos, 0, 400), resp: num(b.resp, 0, 400), aciertosBase: num(b.aciertosBase, 0, 400), respBase: num(b.respBase, 0, 400), fase: texto(b.fase, 3), hist, np, cal, leyendo: !!b.leyendo, lastActiveAt: ahora(), fin, finTs: fin ? prev.finTs || ahora() : 0 };
        r.xp = r.xpCasos.reduce((x, y) => x + y, 0);
        await poner(`r/${id}/${yo.uid}`, r);
        return json({ ok: true, cal });
      }
      if (!host) throw new Falla("Sólo el profesor puede hacer eso", 403);
      if (seg[2] === "estado") {
        const e = (await cuerpo(req)).estado, val = { lobby: ["jugando", "terminada"], jugando: ["pausada", "terminada"], pausada: ["jugando", "terminada"], terminada: [] }[a.estado] || [];
        if (!val.includes(e) || (a.tipo === "tarea" && e === "pausada")) throw new Falla("Ese cambio no se puede hacer");
        a.estado = e; if (e === "jugando" && !a.inicio) a.inicio = ahora(); if (e === "terminada") a.fin = ahora();
        await poner(`a/${id}`, a); return json({ ok: true });
      }
      if (seg[2] === "limite") {
        const l = +(await cuerpo(req)).limite; if (a.tipo !== "tarea" || !(l > ahora() && l < ahora() + 200 * 864e5)) throw new Falla("La fecha límite debe ser en el futuro");
        a.limite = l; a.estado = "jugando"; a.fin = 0; await poner(`a/${id}`, a); return json({ ok: true });
      }
      if (seg[2] === "borrar") {
        await store.delete(`g/${a.grupo}/${id}`); await Promise.all((await lista(`r/${id}/`)).map(k => store.delete(k))); await store.delete(`a/${id}`);
        return json({ ok: true });
      }
      throw new Falla("No encontrado", 404);
    }

    /* ---------- administrador: códigos ---------- */
    if (seg[0] === "admin") {
      soloAdmin(s);
      if (!POST) {
        const ks = await lista("k/"), ds = await varios(ks);
        const out = await Promise.all(ds.map(async (d, i) => { const c = ks[i].slice(2); return d && { codigo: c, bonito: bonito(c), ...d, lugares: d.tipo === "profesor" ? (await lista(`l/${c}/`)).length : undefined }; }));
        const d = await leer("s/salas");
        return json({ salas: d && { v: d.v, ts: d.ts }, codigos: out.filter(Boolean).sort((a, b) => b.creado - a.creado) });
      }
      const b = await cuerpo(req, 900 * 1024);
      if (seg[1] === "salas") {                                       // cambiar los casos de paga
        const d = empaque(b.js, ahora()), antes = await leer("s/salas");
        if (antes && antes.v !== d.v) await poner("s/salas-prev", antes);
        await poner("s/salas", d); return json({ v: d.v });
      }
      if (seg[1] === "crear") {
        if (!["estudiante", "profesor"].includes(b.tipo)) throw new Falla("Elige el tipo de plan");
        if (![4, 12].includes(+b.meses)) throw new Falla("Elige 4 o 12 meses");
        const correo = texto(b.correo, 120).toLowerCase();
        if (b.tipo === "profesor" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Falla("Escribe el correo de Google del profesor");
        for (let i = 0; i < 5; i++) {
          const c = (b.tipo === "profesor" ? "PRO" : "EST") + azar(6);
          const r = await poner(`k/${c}`, { tipo: b.tipo, meses: +b.meses, nota: texto(b.nota, 80), correo: b.tipo === "profesor" ? correo : "", creado: ahora(), uid: "", desde: 0, hasta: 0, revocado: false }, { onlyIfNew: true });
          if (r.modified !== false) return json({ codigo: c, bonito: bonito(c) });
        }
        throw new Falla("No se pudo crear; intenta otra vez", 500);
      }
      const c = norm(seg[1]), k = await leer(`k/${c}`); if (!k) throw new Falla("Código no encontrado", 404);
      if (seg[2] === "revocar") k.revocado = true;
      else if (seg[2] === "reactivar") k.revocado = false;
      else if (seg[2] === "extender") { if (![4, 12].includes(+b.meses)) throw new Falla("Elige 4 o 12 meses"); if (!k.hasta) k.meses += +b.meses; else k.hasta = sumaMeses(Math.max(k.hasta, ahora()), +b.meses); }
      else throw new Falla("No encontrado", 404);
      await poner(`k/${c}`, k); return json({ ok: true });
    }

    /* ---------- borrar mi cuenta ---------- */
    if (seg[0] === "borrarme" && POST) {
      if (acc.admin) throw new Falla("La cuenta de administrador no se borra desde aquí");
      for (const g of cta.grupos || []) { const l = await lugarDe(g, yo.uid); if (l) await store.delete(l.k);
        for (const i of (await lista(`g/${g}/`)).map(k => k.split("/").pop())) await store.delete(`r/${i}/${yo.uid}`); }
      for (const k of ["p", "rk", "f", "c"]) await store.delete(`${k}/${yo.uid}`);
      if (borrarUsuario) await borrarUsuario(yo.uid).catch(e => console.error("Identity:", e.message));
      return json({ ok: true });
    }
    return json({ error: "No encontrado" }, 404);
  } catch (e) {
    if (!(e instanceof Falla)) console.error(e);
    return json({ error: e instanceof Falla ? e.message : "Error del servidor. Intenta de nuevo." }, e.status || 500);
  }
}
