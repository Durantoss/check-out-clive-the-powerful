(() => {
  const current = document.querySelector('meta[name="clive-release"]')?.content;
  if (!current) return;

  let checking = false;
  let offered = false;
  async function checkRelease() {
    if (checking || offered || document.hidden) return;
    checking = true;
    try {
      const response = await fetch('/clive-release.json', { cache: 'no-store' });
      if (!response.ok) return;
      const { release } = await response.json();
      if (typeof release !== 'string' || !/^[\w-]+$/.test(release) || release === current) return;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'clive-update';
      button.textContent = 'Update ready · Refresh Clive';
      button.onclick = () => {
        const url = new URL(location.href);
        url.searchParams.set('v', release);
        location.replace(url.href);
      };
      document.body.append(button);
      offered = true;
    } catch {
      // Keep the current screen usable offline and retry on the next resume.
    } finally {
      checking = false;
    }
  }
  window.addEventListener('pageshow', checkRelease);
  document.addEventListener('visibilitychange', checkRelease);
})();
