// After you change something in Settings and go back, the page you land on says so. The Settings page flags the
// change as it is left (see the end of particle-study.js); this shows the flag once, and also makes sure a page the
// browser restored as it was left picks up the new theme.
const KEY = 'portfolio-changed';

const show = () => {
  let flagged = false;
  try {
    flagged = sessionStorage.getItem(KEY) === '1';
    sessionStorage.removeItem(KEY);
  } catch {}
  if (!flagged || location.pathname.startsWith('/settings')) return;
  const note = document.createElement('div');
  note.setAttribute('role', 'status');
  note.textContent = 'Settings updated';
  note.style.cssText =
    'position:fixed;left:50%;bottom:72px;z-index:40;transform:translate(-50%,8px);opacity:0;pointer-events:none;' +
    'padding:12px 18px;border:1px solid var(--color-line);background:var(--color-bg);color:var(--color-ink);' +
    'font:800 13px/1 var(--font-sans);letter-spacing:.18em;text-transform:uppercase;' +
    'transition:opacity .35s,transform .35s';
  document.body.appendChild(note);
  requestAnimationFrame(() => {
    note.style.opacity = '1';
    note.style.transform = 'translate(-50%,0)';
  });
  setTimeout(() => {
    note.style.opacity = '0';
    setTimeout(() => note.remove(), 400);
  }, 2800);
};

addEventListener('pageshow', (e) => {
  if (e.persisted) {
    try {
      const saved = JSON.parse(localStorage.getItem('portfolio-settings') || '{}');
      const light = saved.themePinned ? saved.theme === 'light' : matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.dataset.theme = light ? 'light' : 'dark';
    } catch {}
  }
  show();
});
