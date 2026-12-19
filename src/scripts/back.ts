// "← Back" links go back in the browser history, so you land exactly where you left off
// (same scroll position, same search). If the page was opened directly, or from another
// site, there is nothing to go back to, so the link's own href is used.
//
// A project page's Back (data-project-back) goes back to the list the project was opened from: the home page's
// Projects section or the all-projects page. Previous / Next can carry you through several projects first, so it
// steps back over all of them in one go. Each project page keeps its own count of those hops in its history entry
// (history.state.hops), which makes it right even if you also use the browser's own Back button on the way. With no
// list to go back to (the page was opened directly) the link's own href is used.

const NEXT = 'portfolio-hops-next'; // set by whatever links to a project page: how many project pages deep that is

const back = document.querySelector<HTMLAnchorElement>('a[data-project-back]');
if (back) {
  let flow: string | null = null;
  try {
    flow = sessionStorage.getItem('portfolio-flow');
  } catch {}
  back.href = flow === 'home' ? '/#projects' : '/projects/'; // where it goes when there is no history to step back through

  const st = history.state ?? {};
  if (!('hops' in st)) {
    let next: string | null = null;
    try {
      next = sessionStorage.getItem(NEXT);
      sessionStorage.removeItem(NEXT);
    } catch {}
    history.replaceState({ ...st, hops: next === null ? null : Number(next) }, '');
  }
}

document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-back], a[data-project-back]');
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

  if (link.hasAttribute('data-project-back')) {
    const hops = history.state?.hops;
    if (typeof hops === 'number') {
      e.preventDefault();
      history.go(-(hops + 1));
    }
    return;
  }

  const fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
  if (fromHere && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});
