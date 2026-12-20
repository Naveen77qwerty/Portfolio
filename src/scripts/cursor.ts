// A custom cursor in the portfolio's own language: a tiny ink dot that sticks to the pointer and a hairline ring that
// follows a beat behind. Over anything you can press the ring opens up and the dot gives way to it; pressing closes
// it; over a text field the real caret is used instead. Only for mice and trackpads (never on touch screens), the
// ring stops trailing when motion is off in Settings (or the system asks for less motion), and full screen gets the
// normal cursor back, because the page's own elements cannot be drawn above a full-screen picture.

if (matchMedia('(hover: hover) and (pointer: fine)').matches) start();

function start() {
  const root = document.documentElement;
  const make = (cls: string) => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    el.appendChild(document.createElement('i'));
    document.body.appendChild(el);
    return el;
  };
  const dot = make('cur-dot');
  const ring = make('cur-ring');

  const calm = !(window as any).__settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tx = -100, ty = -100, rx = -100, ry = -100, raf = 0;

  const place = () => {
    raf = 0;
    rx += (tx - rx) * (calm ? 1 : 0.18);
    ry += (ty - ry) * (calm ? 1 : 0.18);
    ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    if (Math.abs(tx - rx) > 0.1 || Math.abs(ty - ry) > 0.1) raf = requestAnimationFrame(place);
  };

  const PRESS = 'a, button, [role="button"], label, summary, input[type="range"], input[type="color"], input[type="file"], #line, .sw';
  const TEXT = 'textarea, input:not([type="range"]):not([type="color"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])';

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX;
    ty = e.clientY;
    dot.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    if (!root.classList.contains('cur-on')) {
      rx = tx;
      ry = ty;
      root.classList.add('cur-on');
    }
    if (!raf) raf = requestAnimationFrame(place);
    const target = e.target as Element | null;
    root.classList.toggle('cur-hot', !!target?.closest?.(PRESS));
    root.classList.toggle('cur-text', !!target?.closest?.(TEXT));
  });
  addEventListener('pointerdown', () => root.classList.add('cur-down'));
  addEventListener('pointerup', () => root.classList.remove('cur-down'));
  // Off the page (another window, the browser's own bars, a second screen): take the dot and ring away. A mouseout
  // with nothing to go to is the pointer leaving the window; `blur` covers switching away without moving it. The next
  // pointer move brings them back.
  const leave = () => root.classList.remove('cur-on', 'cur-down');
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) leave();
  });
  root.addEventListener('mouseleave', leave);
  addEventListener('blur', leave);
  document.addEventListener('fullscreenchange', () => root.classList.toggle('has-cursor', !document.fullscreenElement));

  root.classList.add('has-cursor');
}
