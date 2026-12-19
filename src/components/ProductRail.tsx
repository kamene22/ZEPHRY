import { useEffect, useRef, useState } from 'react';
import type { Product } from '../types';
import { ProductCard } from './ProductCard';
import { Icon } from './Icon';

/**
 * Homepage product row. Phones and tablets: the usual grid. Laptops (900 px and up): one row of cards
 * that scrolls sideways (4 or 5 in view), with arrow buttons, so a section is one row tall, not two.
 */
export function ProductRail({ products, label }: { products: Product[]; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); };
  }, [products.length]);

  const page = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return (
    <div className={`prail${edge.start && edge.end ? ' is-static' : ''}`}>
      <button type="button" className="prail-btn is-prev" aria-label={`Previous ${label}`} disabled={edge.start} onClick={() => page(-1)}>
        <Icon name="back" size={18} strokeWidth={2.2} />
      </button>
      <div ref={track} className="product-grid wide prail-track" role="list" aria-label={label}>
        {products.map((p) => <div key={p.id} role="listitem" className="prail-item"><ProductCard product={p} /></div>)}
      </div>
      <button type="button" className="prail-btn is-next" aria-label={`More ${label}`} disabled={edge.end} onClick={() => page(1)}>
        <Icon name="arrow" size={18} strokeWidth={2.2} />
      </button>
    </div>
  );
}
