# Hoja de ruta

Las etapas representan objetivos; no implican que el trabajo esté terminado.

## Etapa 1 — Base reproducible

- [x] Interfaz web con ventanas.
- [x] Puente Python.
- [x] API Rust local.
- [x] Explorador de solo lectura con rutas restringidas.
- [x] Información real de memoria y disco.
- [ ] Instalador nativo validado desde una máquina limpia.
- [ ] Pruebas automatizadas de instalación, salud y seguridad.
- [ ] Publicación de versiones y notas de cambio.

## Etapa 2 — Robustez

- Parametrizar rutas de instalación y biblioteca.
- Definir versiones mínimas de herramientas y comprobarlas automáticamente.
- Probar actualización y recuperación desde respaldos.
- Añadir pruebas para traversal, enlaces simbólicos y rutas inválidas.
- Añadir comprobaciones de disponibilidad y mensajes de error útiles.
- Definir política de licencia y contribución.

## Etapa 3 — Acceso seguro

- Definir autenticación y sesiones.
- Proteger el acceso público y los endpoints.
- Diseñar permisos por función.
- Añadir registros de auditoría sin secretos.
- Revisar CSRF, límites de solicitudes y configuración de proxy.

## Etapa 4 — Operaciones de archivos

Solo después de la etapa de seguridad:

- Diseñar creación, carga, descarga, renombrado y eliminación.
- Requerir autorización del servidor para cada operación.
- Aplicar límites de tamaño, tipos de archivo y validación de rutas.
- Añadir confirmaciones, pruebas de recuperación y auditoría.

## Etapa 5 — Experiencia de escritorio

- Mejorar accesibilidad y navegación por teclado.
- Mejorar estados vacíos, carga y errores.
- Evaluar funciones adicionales según uso real y coste de mantenimiento.
- Mantener bajo el consumo de memoria y CPU.

## Fuera de plan hasta nueva decisión

- Ejecución de comandos arbitrarios.
- Sustitución por un entorno gráfico Linux pesado.
- Dependencia obligatoria de Docker.
