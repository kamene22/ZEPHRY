import { useEffect, useRef, useState } from 'react';
import type { Slide } from '../lib/photos';

/**
 * A picture slot that slowly crossfades through several photos.
 * - Waits while it is off screen, while the pointer is over its card, and while the tab is hidden.
 * - Loads photos one ahead of the one showing, not all at once.
 * - With reduced motion it simply shows the first photo.
 * `offset` (ms) staggers neighbouring slideshows so they do not all change at the same moment.
 */
export function Slideshow({ slides, sizes, interval = 6500, offset = 0, className = '', zoom = false }: {
  slides: Slide[]; sizes: string; interval?: number; offset?: number; className?: string; zoom?: boolean;
}) {
  const [i, setI] = useState(0);
  const [reach, setReach] = useState(1);
  const ref = useRef<HTMLSpanElement>(null);
  const n = slides.length;

  useEffect(() => {
    const el = ref.current;
    if (!el || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let visible = false, hovered = false, timer = 0;
    const tick = () => {
      if (visible && !hovered && document.visibilityState === 'visible') {
        setI((k) => { const next = (k + 1) % n; setReach((r) => Math.max(r, Math.min(n - 1, next + 1))); return next; });
      }
      timer = window.setTimeout(tick, interval);
    };
    timer = window.setTimeout(tick, interval + offset);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(el);
    const host = el.closest('a, .photo-panel') ?? el;
    const enter = () => { hovered = true; }, leave = () => { hovered = false; };
    host.addEventListener('mouseenter', enter); host.addEventListener('mouseleave', leave);
    return () => { window.clearTimeout(timer); io.disconnect(); host.removeEventListener('mouseenter', enter); host.removeEventListener('mouseleave', leave); };
  }, [n, interval, offset]);

  return (
    <span ref={ref} className={`ss ${className}`} {...(zoom ? { 'data-zoom': '' } : {})}>
      {slides.map((s, k) => (k <= reach ? (
        <span key={s.src} className={`ss-slide${k === i ? ' is-on' : ''}`} aria-hidden={k === i ? undefined : true}>
          <img src={s.src} srcSet={s.srcSet} sizes={sizes} alt={k === i ? s.alt : ''} loading="lazy" decoding="async" style={s.pos ? { objectPosition: s.pos } : undefined} />
        </span>
      ) : null))}
    </span>
  );
}
