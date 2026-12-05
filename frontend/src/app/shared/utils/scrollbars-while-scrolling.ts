/** Class set on an element while it is being scrolled; styles.scss shows its scrollbar then. */
export const SCROLLING_CLASS = 'is-scrolling';
/** How long the scrollbar stays after the last scroll. */
const HIDE_AFTER_MS = 900;

/**
 * Shows each scrollbar only while its box (or the page) is scrolling. Element scroll events don't
 * bubble, so one listener on the window, on the way down, catches every box. Returns a function
 * that stops it.
 */
export function showScrollbarsWhileScrolling(doc: Document = document): () => void {
  const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
  const win = doc.defaultView;
  if (!win) return () => undefined;

  const onScroll = (event: Event) => {
    const target = event.target;
    // The page itself scrolling is reported on the document (or the window).
    const el = target === doc || target === win ? doc.documentElement : target;
    if (!(el instanceof Element)) return;
    el.classList.add(SCROLLING_CLASS);
    clearTimeout(timers.get(el));
    timers.set(
      el,
      setTimeout(() => el.classList.remove(SCROLLING_CLASS), HIDE_AFTER_MS),
    );
  };

  win.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => win.removeEventListener('scroll', onScroll, { capture: true });
}
