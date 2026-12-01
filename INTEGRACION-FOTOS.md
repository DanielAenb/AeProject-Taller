# Fotos de fichas y comentarios

En el portal conectado, `assets/cloud.mjs` sube cada imagen a ImgBB mediante POST multipart. La clave se configura en los ajustes de administración y se guarda en `settings/images`. Como la subida es directa, los usuarios con acceso a un panel pueden consultar la clave en su navegador. Cualquier persona que tenga la URL de una imagen de ImgBB puede verla.

Las fichas y comentarios guardan referencias con `id`, `name` y `url`. El registro de gestión en `panels/{uid}/media/{id}` conserva por separado el enlace de eliminación de ImgBB. Solo el administrador puede leer ese registro. El archivo se sube al seleccionarlo, de modo que una carga cancelada también queda en la lista de gestión si se registró correctamente.

Para eliminar una foto, abre **Ajustes → Gestionar fotos en ImgBB** en el panel del cliente. **Borrar en ImgBB** abre la página de gestión del proveedor para confirmar el borrado físico. Luego **Retirar del portal** elimina en una transacción las referencias a la imagen en las fichas, los comentarios y la lista de gestión. La API pública documenta la carga y devuelve un enlace de borrado. El portal no puede verificar el resultado de la confirmación en el sitio del proveedor.

La cruz del editor permite quitar una foto de la selección. En modo local, `assets/photo-store.js` conserva las imágenes en IndexedDB y las referencias usan identificadores locales.
