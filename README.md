# Taller de herramientas v8

Esta carpeta es la raíz limpia para un repositorio nuevo. `index.html` abre el taller y `portal.html` abre el portal de clientes. Publica todos los archivos conservando la carpeta `assets/` y los archivos `.mjs`.

## Firebase

Todas las herramientas y el portal usan el proyecto **aeproject-database**, configurado en `assets/firebase-config.mjs`. En Firebase Authentication deben estar habilitados Google y Correo electrónico/contraseña, y el dominio publicado debe figurar entre los dominios autorizados. Las cuentas administrativas permitidas se definen en `firestore.rules`; publica esas reglas en Firestore del mismo proyecto. Publicar el repositorio no publica automáticamente las reglas.

Las fotos del portal usan ImgBB mediante una clave compartida que se configura desde los ajustes del administrador en el portal. El sitio debe servirse por HTTP(S); abrir los HTML directamente con `file://` no permite cargar correctamente los módulos.

## Despliegue

Sube el contenido de esta carpeta a la raíz del repositorio. Comprueba que el servidor entregue `assets/firebase-config.mjs`, `assets/studio-tariff.mjs` y `assets/tarifario-portal-sync.mjs` con estado 200. Si la ruta pública del portal será `/portal`, configura la plataforma para resolverla a `portal.html`.

Este paquete excluye la página antigua para resetear datos, el kit visual aislado y las reglas del proyecto anterior. No contiene datos de Firestore ni sustituye una copia de seguridad.
