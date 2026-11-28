// Runs before first paint so the page never flashes the wrong theme.
// Keep in step with src/ui/theme.ts (same storage key and colours).
(function () {
  var theme = 'device';
  try {
    theme = JSON.parse(localStorage.getItem('sing-k:v1') || '{}').theme || 'device';
  } catch (e) {}
  var dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', dark ? '#0d0b14' : '#f7f5fb');
})();
