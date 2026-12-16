/* ¿Tiene rol de administrador? Sólo mira campos que el usuario NO puede editar
   (roles de app_metadata y role). Tolera mayúsculas, espacios y comas. */
export function esAdmin(u) {
  const r = u && u.appMetadata && u.appMetadata.roles;
  return [u && u.role, ...(Array.isArray(r) ? r : [r])]
    .flatMap(x => typeof x === "string" ? x.split(",") : [])
    .some(x => x.trim().toLowerCase() === "admin");
}
