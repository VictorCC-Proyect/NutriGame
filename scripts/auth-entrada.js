/* Sesión con Google (Netlify Identity). Se empaca con `npm run auth` → public/js/auth.js */
import { getUser, oauthLogin, logout, handleAuthCallback, getSettings, refreshSession } from "@netlify/identity";
window.Auth = {
  async iniciar() {
    let error = null;
    try { await handleAuthCallback(); } catch (e) { error = e; }
    if (/access_token|error/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    let u = null;
    try { u = await getUser(); if (u) await refreshSession(); } catch (e) {}
    return { usuario: u, error };
  },
  entrar() { try { oauthLogin("google"); } catch (e) { if (!/Redirecting/.test(e.message)) throw e; } },
  salir: () => logout(),
  refrescar: () => refreshSession(),
  async disponible() { try { return !!(await getSettings()).providers.google; } catch (e) { return false; } }
};
