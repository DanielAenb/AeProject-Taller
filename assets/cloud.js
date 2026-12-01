/* ============================================================
   CLOUD · Capa de abstracción Firestore + localStorage + ImgBB
   assets/cloud.js
   ============================================================ */
window.cloud = (() => {
  const TIMEOUT = 8000;
  const IMGBB_KEY = "f9fb92f002a7223797acfb562f6e5e7f";
  const IMGBB_ENDPOINT = "https://api.imgbb.com/1/upload";

  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  }

  async function getFB() {
    if (!window.FB) return null;
    try { return await withTimeout(window.FB.ready, TIMEOUT); } catch { return null; }
  }

  async function load(path, fallback = null) {
    if (!path.includes("/")) path = "config/" + path;
    const cacheKey = "cloud-cache-" + path;
    let localCached = null;
    try { const raw = localStorage.getItem(cacheKey); if (raw) localCached = JSON.parse(raw); } catch {}

    const fb = await getFB();
    if (!fb || !fb.user) return localCached !== null ? localCached : fallback;

    try {
      const { doc, getDoc } = fb._firestore;
      const ref = doc(fb.db, path);
      const snap = await withTimeout(getDoc(ref), TIMEOUT);
      if (snap.exists()) {
        const remote = snap.data();
        try { localStorage.setItem(cacheKey, JSON.stringify(remote)); } catch {}
        return remote;
      }
      return localCached !== null ? localCached : fallback;
    } catch (e) {
      console.warn("[cloud] load falló para", path, ":", e.message);
      return localCached !== null ? localCached : fallback;
    }
  }

  // Lectura obligatoria de Firestore para operaciones que no deben usar caché.
  async function loadRemote(path) {
    const fb = await getFB();
    if (!fb?.user) throw new Error('Inicia sesión en Tarifario para continuar.');
    const { doc, getDoc } = fb._firestore;
    const snap = await withTimeout(getDoc(doc(fb.db, path)), TIMEOUT);
    if (!snap.exists()) throw new Error('El plan ya no está guardado en Tarifario.');
    return snap.data();
  }

  async function save(path, value, { requireRemote = false } = {}) {
    if (!path.includes("/")) path = "config/" + path;
    const cacheKey = "cloud-cache-" + path;
    try { localStorage.setItem(cacheKey, JSON.stringify(value)); } catch {}
    const fb = await getFB();
    if (!fb || !fb.user) {
      if(requireRemote) throw new Error("No hay conexión con Firebase.");
      return false;
    }
    try {
      const { doc, setDoc } = fb._firestore;
      await setDoc(doc(fb.db, path), value);
      return true;
    } catch (e) {
      console.warn("[cloud] save falló para", path, ":", e.message);
      if(requireRemote) throw e;
      return false;
    }
  }
  
  async function remove(path) {
    if (!path.includes("/")) path = "config/" + path;
    const cacheKey = "cloud-cache-" + path;
    try { localStorage.removeItem(cacheKey); } catch {}
    const fb = await getFB();
    if (!fb || !fb.user) return;
    try {
      const { doc, deleteDoc } = fb._firestore;
      await deleteDoc(doc(fb.db, path));
    } catch (e) { console.warn("[cloud] remove falló para", path, ":", e.message); }
  }

  async function list(collectionPath) {
    const fb = await getFB();
    if (!fb || !fb.user) return [];
    try {
      const { collection, getDocs } = fb._firestore;
      // ESTA ES LA MAGIA: Separamos la ruta por "/" para que Firestore entienda subcolecciones
      const pathSegments = collectionPath.split('/').filter(Boolean);
      const ref = collection(fb.db, ...pathSegments);
      
      const snap = await withTimeout(getDocs(ref), TIMEOUT);
      const results = [];
      snap.forEach(d => { results.push({ id: d.id, ...d.data() }); });
      return results;
    } catch (e) {
      console.warn("[cloud] list falló para", collectionPath, ":", e.message);
      return [];
    }
  }

  async function imgbbUpload(fileOrBlob) {
    if (!IMGBB_KEY) throw new Error("Falta IMGBB_KEY en cloud.js");
    const formData = new FormData();
    formData.append("key", IMGBB_KEY);
    formData.append("image", fileOrBlob);
    const res = await fetch(IMGBB_ENDPOINT, { method: "POST", body: formData });
    if (!res.ok) throw new Error("ImgBB respondió " + res.status);
    const data = await res.json();
    if (!data.success || !data.data) throw new Error("ImgBB rechazó la imagen");
    return {
      url: data.data.url,
      displayUrl: data.data.display_url || data.data.url,
      thumbUrl: data.data.thumb?.url || data.data.url,
      deleteUrl: data.data.delete_url || null,
    };
  }

  async function imgbbRemove(deleteUrl) {
    if (!deleteUrl) return false;
    try { const res = await fetch(deleteUrl, { method: "DELETE" }); return res.ok; } catch { return false; }
  }

  return { load, loadRemote, save, remove, list, imgbb: { upload: imgbbUpload, remove: imgbbRemove } };
})();
