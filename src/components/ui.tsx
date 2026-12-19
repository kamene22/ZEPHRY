import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { COMPAT_LABEL } from '../lib/fitment';
import type { Compatibility, Product } from '../types';
import { useStore } from '../state/store';
import { mapsHref } from '../lib/format';
import { socialLinks } from '../lib/social';
import { FacebookIcon, InstagramIcon } from './Icon';

/**
 * Links to Zephyr Tai's Instagram and Facebook pages (new tab).
 * `icons`: round icon buttons only; otherwise icon plus the name and handle.
 */
export function SocialLinks({ className = '', icons = false }: { className?: string; icons?: boolean }) {
  const { settings } = useStore();
  const links = socialLinks(settings.business);
  if (!links.length) return null;
  return (
    <ul className={`social${icons ? ' social-icons' : ''} ${className}`.trim()} aria-label="Zephyr Tai on social media">
      {links.map((l) => (
        <li key={l.key}>
          <a href={l.url} target="_blank" rel="noopener" className={`social-${l.key}`} aria-label={`${l.label}: ${l.handle} (opens in a new tab)`} title={l.label}>
            {l.key === 'instagram' ? <InstagramIcon size={icons ? 18 : 20} /> : <FacebookIcon size={icons ? 18 : 20} />}
            {!icons && <span><b>{l.label}</b><small>{l.handle}</small></span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** An address that opens in Google Maps (new tab). Shows the address itself unless children are given. */
export function MapLink({ address, children, className }: { address: string; children?: ReactNode; className?: string }) {
  return (
    <a className={`map-link${className ? ` ${className}` : ''}`} href={mapsHref(address)} target="_blank" rel="noopener"
      title="Open in Google Maps" aria-label={`${address} (opens in Google Maps)`}>{children ?? address}</a>
  );
}

export function ProductImage({ product, index = 0, className }: { product: Product; index?: number; className?: string }) {
  const { catalog } = useStore();
  const img = product.images[index];
  if (img) return <img src={img.url} alt={img.alt || product.name} loading="lazy" className={className} />;
  const icon = catalog.categories.find((c) => c.id === product.category_id)?.icon ?? 'box';
  return (
    <div className="placeholder-img" role="img" aria-label={`Photo of ${product.name} coming soon`}>
      <Icon name={icon} size={44} strokeWidth={1.2} />
      <span>Photo coming soon</span>
    </div>
  );
}

export function StockLine({ product }: { product: Product }) {
  if (product.stock <= 0) return <span className="stock-line stock-out">Out of stock</span>;
  if (product.stock <= product.low_stock_threshold) return <span className="stock-line stock-low">Only {product.stock} left</span>;
  return <span className="stock-line stock-in">In stock</span>;
}

const COMPAT_CLASS: Record<Compatibility, string> = { confirmed: 'tag-ok', possible: 'tag-warn', not: 'tag-bad', unknown: 'tag-info' };
const COMPAT_ICON: Record<Compatibility, string> = { confirmed: 'check', possible: 'alert', not: 'x', unknown: 'info' };
const COMPAT_SHORT: Record<Compatibility, string> = { confirmed: 'Fits your bike', possible: 'Verify fitment', not: 'Does not fit', unknown: 'Fitment unconfirmed' };

export function FitTag({ status, long }: { status: Compatibility; long?: boolean }) {
  return (
    <span className={`tag ${COMPAT_CLASS[status]}`} title={COMPAT_LABEL[status]}>
      <Icon name={COMPAT_ICON[status]} size={13} strokeWidth={2} />
      {long ? COMPAT_LABEL[status] : COMPAT_SHORT[status]}
    </span>
  );
}

export function QtyInput({ value, max, onChange, small }: { value: number; max: number; onChange: (n: number) => void; small?: boolean }) {
  const set = (n: number) => onChange(Math.max(1, Math.min(max, Number.isFinite(n) ? n : 1)));
  return (
    <div className={`qty${small ? ' sm' : ''}`}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="Decrease quantity">−</button>
      <input type="number" inputMode="numeric" min={1} max={max} value={value} aria-label="Quantity"
        onChange={(e) => set(parseInt(e.target.value, 10))} />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Increase quantity">+</button>
    </div>
  );
}

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={i} style={{ display: 'contents' }}>
          {i > 0 && <span aria-hidden>/</span>}
          {it.to ? <Link to={it.to}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}

type HeadPhoto = { src: string; srcSet: string; sizes: string; alt: string };
export function PageHead({ title, sub, crumbs, children, photo }: { title: string; sub?: ReactNode; crumbs?: { label: string; to?: string }[]; children?: ReactNode; photo?: HeadPhoto | null }) {
  return (
    <header className={`page-head${photo ? ' page-head-photo' : ''}`}>
      {photo && <span className="page-head-img" aria-hidden="true"><img {...photo} alt="" /></span>}
      <div className="container">
        {crumbs && <Crumbs items={crumbs} />}
        <h1>{title}</h1>
        {sub && <p className="muted" style={{ margin: 0, maxWidth: '62ch' }}>{sub}</p>}
        {children}
      </div>
    </header>
  );
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, side = 'right', children, footer, sheet }: {
  open: boolean; onClose: () => void; title: string; side?: 'left' | 'right'; children: ReactNode; footer?: ReactNode; sheet?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className={sheet ? 'sheet' : `drawer ${side}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head"><h3 style={{ margin: 0 }}>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </>
  );
}

export function Spinner({ small }: { small?: boolean }) { return <div className={`spinner${small ? ' sm' : ''}`} role="status" aria-label="Loading" />; }

export function LoadingGrid({ n = 8 }: { n?: number }) {
  return (
    <div className="product-grid wide" aria-busy="true">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="pcard"><div className="pcard-img skeleton" /><div className="pcard-body"><div className="skeleton" style={{ height: 14, width: '40%' }} /><div className="skeleton" style={{ height: 18 }} /><div className="skeleton" style={{ height: 22, width: '50%', marginTop: 12 }} /></div></div>
      ))}
    </div>
  );
}

export function useDebounced<T>(v: T, ms = 200) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
