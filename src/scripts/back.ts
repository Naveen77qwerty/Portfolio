// "← Back" links go back in the browser history, so you land exactly where you left off
// (same scroll position, same search). If the page was opened directly, or from another
// site, there is nothing to go back to, so the link's own href is used.
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-back]');
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
  if (fromHere && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});
