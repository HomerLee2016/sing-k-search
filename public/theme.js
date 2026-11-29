// Runs before first paint so the page never flashes the wrong theme.
// Keep in step with src/ui/theme.ts (same storage key and colours).
(function () {
  var theme = 'device';
  var text = 'medium';
  try {
    var saved = JSON.parse(localStorage.getItem('sing-k:v1') || '{}');
    theme = saved.theme || 'device';
    if (saved.textSize === 'small' || saved.textSize === 'large') text = saved.textSize;
  } catch (e) {}
  document.documentElement.dataset.text = text;
  var dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', dark ? '#0d0b14' : '#f7f5fb');
})();
