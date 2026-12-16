/* Empaca las salas de paga (privado/salas) dentro de la función del servidor.
   Así no existen como archivos públicos: sólo las entrega /api/salas a quien tiene acceso. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const orden = ["gine", "pedi", "geri", "onco", "nefro", "digest", "car"];
const js = orden.map(s => readFileSync(join(raiz, "privado/salas", s + ".js"), "utf8")).join("\n;\n");
writeFileSync(join(raiz, "netlify/functions/api/salas.gen.mjs"), `/* Generado por scripts/empacar.mjs · no editar */\nexport default ${JSON.stringify(js)};\n`);
console.log(`Salas empacadas: ${orden.join(", ")} (${Math.round(js.length / 1024)} KB)`);
