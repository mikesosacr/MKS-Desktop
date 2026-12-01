# Modelo de seguridad

## Límites de confianza

La interfaz del navegador no es una frontera de seguridad. Toda operación sensible debe validarse en el servidor, aunque la interfaz oculte controles.

## API local

- Escuchar exclusivamente en `127.0.0.1:8766`.
- No abrir ese puerto en el firewall.
- No publicar la API directamente en Caddy ni en otro proxy.
- Rechazar rutas absolutas, componentes especiales y rutas canónicas fuera de la biblioteca.
- Mantener las respuestas de error sin detalles internos innecesarios.

## Archivos

La biblioteca de referencia es `/home/ubuntu/mks-files`. La API actual es de solo lectura. No ampliar permisos de escritura ni permitir enlaces que salgan de la raíz sin diseñar y probar un modelo de autorización específico.

Los archivos de usuario son datos persistentes. Los instaladores y actualizadores no deben ejecutar `rm -rf` sobre la biblioteca ni cambiar recursivamente sus permisos.

## Ejecución de comandos

El terminal visual es demostrativo. No implementar ejecución de comandos arbitrarios, shell remota ni `sudo` desde la interfaz sin un diseño de seguridad independiente, autenticación fuerte, autorización, auditoría y aislamiento.

## Exposición pública

La interfaz web debe tratarse como una superficie expuesta si el puerto 8765 es accesible desde Internet. Para uso público, se requiere definir autenticación, HTTPS, límites de acceso y protección frente a abuso. Un proxy HTTPS por sí solo no equivale a autenticación.

## Servicios

Los servicios deben ejecutarse con un usuario sin privilegios de root y mantener las restricciones de systemd siempre que sean compatibles con las funciones reales. No debilitar las protecciones para ocultar un error de configuración.

## Secretos y datos personales

No subir al repositorio claves privadas, contraseñas, tokens, archivos `.env`, respaldos con datos personales ni registros que revelen información sensible.
