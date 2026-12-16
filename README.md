# Guardia Nutricia

Simulador clínico de nutrición con cuentas, clases en vivo y tareas.

- `public/`: la página (sala gratis incluida).
- `privado/salas/`: salas de paga. No se publican como archivos; el servidor las entrega a quien tiene acceso.
- `netlify/functions/api/`: servidor (cuentas, códigos, grupos, actividades).
- `pruebas/`: pruebas del servidor (`npm test`).

## Administrador
En Netlify → Identity → Users, abre tu usuario y agrega el rol `admin`. Con eso aparece el panel para crear códigos en “Mi cuenta”.

## Publicar
El repositorio es privado y el plan gratis de Netlify sólo publica lo que aprueba el dueño: cada cambio llega como Pull Request y se publica al tocar **Squash and merge** en GitHub.
