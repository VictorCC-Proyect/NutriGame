# Guardia Nutricia

Simulador clínico de nutrición con cuentas, clases en vivo y tareas.

- `public/`: la página (sala gratis incluida).
- Salas de paga: **no están en este repositorio**. Viven en el servidor y se cambian desde “Mi cuenta → Casos de paga” (sólo administrador). Nunca subas aquí ese archivo.
- `netlify/functions/api/`: servidor (cuentas, códigos, grupos, actividades).
- `pruebas/`: pruebas del servidor (`npm test`).

## Administrador
En Netlify → Identity → Users, abre tu usuario y agrega el rol `admin`. Con eso aparece el panel para crear códigos en “Mi cuenta”.

## Publicar
Cada cambio en la rama `main` se publica solo en Netlify. El plan gratis exige que el repositorio sea público para publicar cambios que no sube directamente el dueño.
