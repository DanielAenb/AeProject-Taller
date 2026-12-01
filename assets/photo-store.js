'use strict';

// Backend adapter boundary: replace this IndexedDB implementation with authenticated
// upload/read operations scoped to the client, task, and (when present) comment.
// Records in portal.js store only attachment references. Keep a stable attachment ID
// and resolve a short-lived read URL on the server after verifying workspace access.
const photoStore = (() => {
  const allowed = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
  const maxBytes = 8*1024*1024;
  let connection;
  function database() {
    if (!connection) connection = new Promise((resolve,reject)=>{
      const request=indexedDB.open('ae-portal-photos',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:['clientId','id']});
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    }).catch(error=>{connection=null; throw error;});
    return connection;
  }
  async function put(clientId,files,ids=[]) {
    for (const file of files) {
      if (!allowed.has(file.type)||!file.size||file.size>maxBytes) {
        throw new Error('Usa imágenes JPG, PNG, WebP, GIF o AVIF de hasta 8 MB por foto.');
      }
    }
    const db=await database();
    const records=files.map((blob,i)=>({clientId,id:ids[i]??uid(),name:blob.name,type:blob.type,size:blob.size,blob}));
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('photos','readwrite');
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error);
      const store=tx.objectStore('photos');
      records.forEach(record=>store.put(record));
    });
    return records.map(({id,name,type,size})=>({id,name,type,size}));
  }
  async function get(clientId,id) {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const request=db.transaction('photos').objectStore('photos').get([clientId,id]);
      request.onsuccess=()=>resolve(request.result?.blob);
      request.onerror=()=>reject(request.error);
    });
  }
  async function removeClient(id){
    const db=await database();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('photos','readwrite');
      tx.objectStore('photos').delete(IDBKeyRange.bound([id],[id,[]]));
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
    });
  }
  return {put,get,removeClient};
})();
