// Text reveal: every piece of text slides up word by word, on each page load and
// again as sections scroll into view. Speed and on/off come from window.__settings,
// which Base.astro reads from what the /settings page saved.
import gsap from 'gsap';

type Settings = { motion: boolean; speed: number };
const settings = (): Settings => (window as any).__settings;

const SELECTOR = 'h1,h2,h3,p,li,a,span,b,dt,dd,figcaption,button';
let words: HTMLElement[] = [];
let groups: { el: HTMLElement; words: HTMLElement[] }[] = [];
let io: IntersectionObserver | null = null;

// Replace a text-only element's content with masked words.
function split(el: HTMLElement) {
  const inner: HTMLElement[] = [];
  const frag = document.createDocumentFragment();
  for (const part of (el.textContent ?? '').split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      frag.append(' ');
      continue;
    }
    const mask = document.createElement('span');
    mask.className = 'w';
    const word = document.createElement('span');
    word.className = 'wi';
    word.textContent = part;
    mask.append(word);
    frag.append(mask);
    inner.push(word);
  }
  el.textContent = '';
  el.append(frag);
  return inner;
}

function prepare() {
  if (groups.length) return;
  const leaves = [...document.querySelectorAll<HTMLElement>(`header ${SELECTOR}, main ${SELECTOR}`)].filter(
    (el) => el.children.length === 0 && el.textContent?.trim() && !el.closest('[data-preview], [data-more], [data-live], [data-type]'),
  );
  groups = leaves.map((el) => ({ el, words: split(el) }));
  words = groups.flatMap((g) => g.words);
}

function reveal(batch: IntersectionObserverEntry[]) {
  const { speed } = settings();
  // Visible together = staggered together, top to bottom.
  const visible = batch.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
  visible.forEach((entry, i) => {
    io?.unobserve(entry.target);
    const group = groups.find((g) => g.el === entry.target);
    if (!group) return;
    gsap.to(group.words, {
      yPercent: 0,
      duration: 1 / speed,
      ease: 'expo.out',
      stagger: 0.045 / speed,
      delay: (0.08 * i) / speed,
      // Once a word is in place it carries no transform at all. A transformed word is drawn on its own layer, and
      // text on a layer is rendered softer (blurry, as if pixelated), so a settled page is plain text.
      onComplete: () => gsap.set(group.words, { clearProps: 'transform' }),
    });
  });
}

// Type a [data-type] element out letter by letter. The letters are all there from the start, unseen, so nothing
// moves as they appear; the text is plain again at the end.
function type(el: HTMLElement) {
  const text = el.textContent!.trim();
  const letters = [...text].map((c) => {
    const span = document.createElement('span');
    span.textContent = c;
    span.style.visibility = 'hidden';
    return span;
  });
  el.textContent = '';
  el.append(...letters);
  // not until the loading screen has finished fading away (no wait when there was none)
  const lifted = Promise.all(document.getElementById('loader')?.getAnimations().map((a) => a.finished) ?? []);
  return new Promise<void>((done) => {
    let i = 0;
    const next = () => {
      if (i === letters.length) {
        el.textContent = text;
        return done();
      }
      letters[i].style.visibility = '';
      // a short breath after punctuation, as someone typing would
      setTimeout(next, (/[,.]/.test(letters[i++].textContent!) ? 260 : 75) / settings().speed);
    };
    lifted.then(next, next);
  });
}

// Hide every word again and wait for each element to come into view.
function arm() {
  prepare();
  io?.disconnect();
  gsap.killTweensOf(words);
  gsap.set(words, { yPercent: 115 });
  io = new IntersectionObserver(reveal, { threshold: 0.2 });
  // what shares a heading with typed text waits until the typing is done
  const typed = document.querySelector<HTMLElement>('[data-type]');
  const held = groups.filter((g) => typed?.parentElement!.contains(g.el));
  groups.filter((g) => !held.includes(g)).forEach((g) => io!.observe(g.el));
  if (typed) type(typed).then(() => held.forEach((g) => io!.observe(g.el)));
  document.documentElement.classList.add('ready');
}

// The words wait for the loading screen to lift, so the reveal is seen.
if (settings().motion) ((window as any).__loaderDone as Promise<void>).then(arm);
else document.documentElement.classList.add('ready');
