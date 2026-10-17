/* Función de Netlify: enruta /api/* hacia la lógica, con Netlify Blobs
   como almacén (consistencia fuerte para que el ranking se vea al momento). */
import { getStore } from "@netlify/blobs";
import { handle } from "./logica.mjs";

export default async (req) => handle(req, getStore({ name: "guardia-nutricia", consistency: "strong" }));

export const config = { path: "/api/*" };
