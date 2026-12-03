(() => {
  let prompt;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.hzInstall = {
    installed: standalone,
    async request() {
      if (!prompt) return 'manual';
      const choice = prompt;
      prompt = undefined;
      try { return (await choice.prompt()).outcome; }
      catch { return 'manual'; }
    },
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
  });
  window.addEventListener('appinstalled', () => {
    prompt = undefined;
    window.hzInstall.installed = true;
  });
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('[data-hz-welcome-install]');
    const hint = document.getElementById('hz-welcome-install-guide');
    if (!button || !hint) return;
    button.hidden = window.hzInstall.installed;
    window.addEventListener('appinstalled', () => { button.hidden = true; hint.hidden = true; });
    button.addEventListener('click', async () => {
      const outcome = await window.hzInstall.request();
      hint.hidden = outcome !== 'manual' || !hint.hidden;
      if (outcome === 'accepted') button.hidden = true;
      button.setAttribute('aria-expanded', String(!hint.hidden));
    });
  });
})();
