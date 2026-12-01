// El mismo acceso administrativo protege las herramientas de trabajo.
(() => {
  const overlay = document.createElement('div');
  overlay.id = 'studioAccess';
  overlay.innerHTML = '<section><span class="access-mark">Ae</span><h1>Acceso al taller</h1><p>Entra con una de las dos cuentas de administración.</p><button type="button" id="studioLogin">Entrar con Google</button><p id="studioLoginError" role="alert"></p></section>';
  document.body.append(overlay);
  const button = overlay.querySelector('#studioLogin');
  const error = overlay.querySelector('#studioLoginError');
  const refresh = user => {
    overlay.hidden = Boolean(user);
    document.body.classList.toggle('studio-locked', !user);
    if (!user && window.FB?.auth?.currentUser?.providerData.some(provider => provider.providerId === 'google.com')) error.textContent = 'Esta cuenta de Google no está autorizada para el taller.';
  };
  document.body.classList.add('studio-locked');
  FB.onUser(refresh);
  button.disabled = true;
  FB.ready.then(() => { button.disabled = false; refresh(FB.user); });
  button.addEventListener('click', async () => {
    button.disabled = true;
    error.textContent = '';
    try { const user = await FB.loginGoogle(); refresh(user); }
    catch (e) {
      const messages = {
        'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio.',
        'auth/unauthorized-domain': 'Autoriza este dominio en Firebase Authentication.',
        'auth/popup-closed-by-user': 'Se cerró la ventana antes de completar el acceso.'
      };
      error.textContent = messages[e.code] || e.message || 'No se pudo iniciar sesión.';
    }
    finally { button.disabled = false; }
  });
})();
