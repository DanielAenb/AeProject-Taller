/* ============================================================
   FIREBASE · Inicialización y Auth
   assets/firebase.js
   ============================================================ */

(function () {
  const VERSION = "12.6.0";
  const CDN = "https://www.gstatic.com/firebasejs/" + VERSION + "/";

  const ADMIN_EMAILS = new Set(['danieel.dno@gmail.com','aeproject.ve@gmail.com']);
  let resolveReady;
  const readyPromise = new Promise(res => { resolveReady = res; });

  const FB = {
    ready: readyPromise,
    db: null,
    auth: null,
    user: null,
    _firestore: null,
    _authMod: null,
    _listeners: [],
    onUser(cb) {
      this._listeners.push(cb);
      if (this.user) cb(this.user);
    },
    isAdmin(user) {
      return !!user && user.providerData.some(provider => provider.providerId === 'google.com') &&
        user.emailVerified && ADMIN_EMAILS.has(user.email?.toLowerCase());
    },
    loginGoogle: async () => {},
    logout: async () => {},
  };

  window.FB = FB;

  (async () => {
    try {
      const [
        { initializeApp },
        firestoreMod,
        authMod,
        { firebaseConfig },
      ] = await Promise.all([
        import(CDN + "firebase-app.js"),
        import(CDN + "firebase-firestore.js"),
        import(CDN + "firebase-auth.js"),
        import('./firebase-config.mjs'),
      ]);

      const app = initializeApp(firebaseConfig);
      const db = firestoreMod.getFirestore(app);
      const auth = authMod.getAuth(app);

      FB.db = db;
      FB.auth = auth;
      FB._firestore = firestoreMod;
      FB._authMod = authMod;

      let resolved = false;

      authMod.onAuthStateChanged(auth, (user) => {
        if (FB.isAdmin(user)) {
          FB.user = user;
          FB._listeners.forEach(cb => { try { cb(user); } catch {} });
          if (!resolved) { resolved = true; resolveReady(FB); }
        } else {
          // Sesión cerrada o expirada: limpiamos el usuario para que cloud
          // no siga intentando escribir con credenciales que ya no existen.
          FB.user = null;
          FB._listeners.forEach(cb => { try { cb(null); } catch {} });
        }
      });

      // Clave: esperar a que Firebase restaure la sesión persistida
      await auth.authStateReady();

      if (!resolved) { resolved = true; resolveReady(FB); }

      // Login con Google (para sincronizar entre dispositivos)
      FB.loginGoogle = async () => {
        const provider = new authMod.GoogleAuthProvider();
        const result = await authMod.signInWithPopup(auth, provider);
        if (!FB.isAdmin(result.user)) throw new Error('Esta cuenta de Google no está autorizada para el taller.');
        return result.user;
      };

      FB.logout = async () => {
        await authMod.signOut(auth);
      };

      // Timeout de seguridad: si en 8s no pasó nada, resolvemos null
      setTimeout(() => {
        if (!resolved) { resolved = true; resolveReady(null); }
      }, 8000);

    } catch (e) {
      console.warn("[FB] Firebase no disponible. Modo local activado.", e);
      resolveReady(null);
    }
  })();
})();
