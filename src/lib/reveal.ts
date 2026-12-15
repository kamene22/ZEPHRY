import { useEffect } from 'react';

/**
 * Scroll-reveal engine.
 * Mark elements with `data-reveal` ("up" | "left" | "right" | "fade" | "zoom" | "stagger").
 * They animate in once when ~12% visible. "stagger" animates each direct child in sequence.
 * New elements added later (route changes, filtered product grids) are picked up automatically.
 * Content stays fully visible if JS is off or the user prefers reduced motion.
 */
export function useScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) return;
    root.classList.add('motion');

    const pending = new Set<Element>();
    const show = (el: Element) => { el.classList.add('is-visible'); io.unobserve(el); pending.delete(el); };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) show(e.target);
    // threshold 0 + a bottom margin: tall elements (long product grids on phones) still trigger.
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });

    const bound = new WeakSet<Element>();
    const prime = (el: Element) => {
      if (!(el instanceof HTMLElement) || bound.has(el) || el.classList.contains('is-visible')) return;
      bound.add(el);
      if (el.dataset.reveal === 'stagger') {
        Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(Math.min(i, 12))));
      }
      pending.add(el);
      io.observe(el);
    };
    // Fallback: a fast jump (End key, anchor link) can skip past a section without it ever
    // intersecting. Anything already above the bottom of the viewport is revealed.
    let raf = 0;
    const sweep = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => pending.forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight) show(el); }));
    };
    window.addEventListener('scroll', sweep, { passive: true });
    const scan = (node: ParentNode) => node.querySelectorAll('[data-reveal]').forEach(prime);
    scan(document);

    const mo = new MutationObserver((muts) => {
      for (const m of muts) m.addedNodes.forEach((n) => {
        if (!(n instanceof HTMLElement)) return;
        if (n.matches('[data-reveal]')) prime(n);
        scan(n);
        // Children added to an already-visible stagger container get an index too.
        const parent = n.parentElement;
        if (parent?.dataset.reveal === 'stagger') n.style.setProperty('--i', '0');
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect(); mo.disconnect(); cancelAnimationFrame(raf);
      window.removeEventListener('scroll', sweep); root.classList.remove('motion');
    };
  }, []);
}

/**
 * Interactive media, wired once for the whole site:
 * - `data-parallax="0.15"`: the element drifts vertically against the scroll (factor × distance from viewport centre).
 * - `data-tilt`: tilts toward the mouse pointer with a soft gold sheen (mouse only; touch is left alone).
 * - `data-zoom`: the image inside zooms in toward the mouse pointer on hover.
 * All of it is off for "reduce motion" (the `motion` class is never added then).
 */
export function useInteractiveMedia() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Parallax — only elements near the viewport are updated each frame.
    let raf = 0;
    const parallax = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = window.innerHeight;
        document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.bottom < -100 || r.top > vh + 100) return;
          const f = Number(el.dataset.parallax) || 0.15;
          el.style.setProperty('--parallax', `${((r.top + r.height / 2 - vh / 2) * -f).toFixed(1)}px`);
        });
      });
    };
    window.addEventListener('scroll', parallax, { passive: true });
    window.addEventListener('resize', parallax);
    const mo = new MutationObserver(parallax);
    mo.observe(document.body, { childList: true, subtree: true });
    parallax();

    // Tilt + pointer zoom (event delegation, mouse only).
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tilt], [data-zoom]');
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      if (el.hasAttribute('data-tilt')) {
        el.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
      }
    };
    const out = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tilt]');
      if (el && !el.contains(e.relatedTarget as Node | null)) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerout', out, { passive: true });
    return () => {
      cancelAnimationFrame(raf); mo.disconnect();
      window.removeEventListener('scroll', parallax); window.removeEventListener('resize', parallax);
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerout', out);
    };
  }, []);
}

/**
 * Adds `scrolled` to the header once the page is scrolled (shadow/compact effect), and keeps
 * `--header-total` on <html> equal to the whole sticky header's height (incl. the mobile search row) so sticky scenes sit just below it.
 */
export function useHeaderScroll() {
  useEffect(() => {
    const h = document.querySelector<HTMLElement>('.header');
    if (!h) return;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => h.classList.toggle('scrolled', window.scrollY > 8)); };
    on();
    window.addEventListener('scroll', on, { passive: true });
    const setH = () => document.documentElement.style.setProperty('--header-total', `${h.offsetHeight}px`);
    setH();
    const ro = new ResizeObserver(setH);
    ro.observe(h);
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
}
