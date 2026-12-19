import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import type { Catalog } from '../types';
import { photoProps, type PhotoName } from '../lib/photos';
import { productsForModel } from '../lib/landing';
import { Icon } from './Icon';

/*
 * Homepage hero slideshow: one type of motorcycle per slide (electric bodas, delivery bikes, commuter bodas,
 * street bikes, trail bikes). Clicking the bike opens its parts; the model chips under the name open the
 * parts page of each model of that type in the catalogue.
 * Layout idea from manufacturer pages: the bike large, its name big and bold, a short line, dots that fill.
 *
 * Photos: the Ampersand and the delivery bike are Zephyr Tai's own; commuter, street and trail are
 * licence-free stock photos of that type of bike (PHOTO-CREDITS.md), not the exact models listed.
 *
 * - Advances every 5.5 s; waits while hovered or focused, off screen, or in a hidden tab.
 * - Arrows, dots, arrow keys and swiping all change slide.
 * - With reduced motion it does not advance by itself and the photos do not drift.
 */

type To = { to: string; cta: string };
interface ModelLink { id: string; name: string; to: string; parts: number }

interface BikeSlide {
  key: string;
  photo: PhotoName;
  /** A cut-out bike on a plain backdrop (contained, not cropped). */
  cutout?: boolean;
  kind: 'Electric' | 'Petrol';
  name: string;
  note: string;
  /** The models of this type, in the order to show them. */
  models: (c: Catalog) => ModelLink[];
  /** Where the bike itself links when the type has more than one model (one model: its own page). */
  fallback: To;
  extra?: { label: string; to: string };
}

/** A model's parts page (models with no parts listed yet still get one: it offers help on WhatsApp). */
const modelTo = (c: Catalog, id: string): ModelLink | null => {
  const md = c.models.find((m) => m.id === id);
  const mf = md && c.manufacturers.find((m) => m.id === md.manufacturer_id);
  return md && mf ? { id: md.id, name: `${mf.name} ${md.name}`, to: `/motorcycles/${mf.slug}/${md.slug}`, parts: productsForModel(c, md.id).length } : null;
};

/** Models with these slugs, in this order, that are in the catalogue (with at least one variant). */
const bySlug = (...slugs: string[]) => (c: Catalog) => {
  const live = new Set(c.variants.map((v) => v.model_id));
  return slugs.map((s) => c.models.find((m) => m.slug === s && live.has(m.id)))
    .map((m) => (m ? modelTo(c, m.id) : null)).filter((x): x is ModelLink => !!x);
};

/** Every model with an electric variant, makes in their usual order. */
const electricModels = (c: Catalog) => {
  const ids = new Set(c.variants.filter((v) => v.powertrain === 'electric').map((v) => v.model_id));
  const order = (id: string) => c.manufacturers.find((m) => m.id === c.models.find((x) => x.id === id)?.manufacturer_id)?.sort_order ?? 99;
  return [...ids].sort((a, b) => order(a) - order(b)).map((id) => modelTo(c, id)).filter((x): x is ModelLink => !!x);
};

const SLIDES: BikeSlide[] = [
  { key: 'electric', photo: 'bike-ampersand-cutout', cutout: true, kind: 'Electric', name: 'Electric bodas',
    note: 'Battery, wiring, motor and controller parts.', models: electricModels, fallback: { to: '/shop?cc=ev', cta: 'Shop electric parts' } },
  { key: 'delivery', photo: 'shop-ev-check', kind: 'Electric', name: 'Delivery bikes',
    note: 'Parts and servicing for riders and fleets, fixed in our workshop.', models: electricModels,
    fallback: { to: '/shop?cc=ev', cta: 'Shop delivery bike parts' }, extra: { label: 'Fleet servicing', to: '/fleet' } },
  { key: 'commuter', photo: 'bike-commuter', kind: 'Petrol', name: 'Commuter bodas',
    note: 'The everyday 100 to 150cc workhorses.', models: bySlug('boxer-bm150', 'boxer-bm100', 'star-hlx-125', 'star-hlx-100', 'ace-cb125', 'ybr125', 'crux'),
    fallback: { to: '/motorcycles?type=petrol', cta: 'See all petrol bikes' } },
  { key: 'street', photo: 'bike-street', kind: 'Petrol', name: 'Street bikes',
    note: 'Sportier 150 to 160cc bikes.', models: bySlug('apache-rtr-160', 'pulsar-150'),
    fallback: { to: '/motorcycles?type=petrol', cta: 'See all petrol bikes' } },
  { key: 'trail', photo: 'bike-trail', kind: 'Petrol', name: 'Trail bikes',
    note: 'Off-road and rough-road bikes.', models: bySlug('xr150l'),
    fallback: { to: '/motorcycles?type=petrol', cta: 'See all petrol bikes' } },
];

const INTERVAL = 5500;
const MAX_CHIPS = 3;

export function HeroBikes() {
  const { catalog } = useStore();
  const slides = useMemo(() => SLIDES.map((s) => ({ ...s, list: s.models(catalog) })), [catalog]);
  const [i, setI] = useState(0);
  const [reach, setReach] = useState(1);
  const [paused, setPaused] = useState(false);
  const [auto, setAuto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const n = slides.length;
  useEffect(() => { if (i >= n) setI(0); }, [i, n]);

  const go = (k: number) => {
    const next = (k + n) % n;
    setI(next);
    setReach((r) => Math.max(r, Math.min(n - 1, next + 1)));
  };

  // Auto-advance only when it can be seen and nobody is pointing at or focused inside it.
  const [visible, setVisible] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setAuto(true);
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    const onVis = () => setTabShown(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  const running = auto && visible && tabShown && !paused;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => go(i + 1), INTERVAL);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, i]);

  // Swipe on touch screens; a horizontal drag of 40 px or more changes slide (and does not follow a link).
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  // A touch pauses it for a while, so the slide cannot change under a finger that is about to tap.
  const touchTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(touchTimer.current), []);
  const onPointerDown = (e: React.PointerEvent) => {
    swiped.current = false;
    if (e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY };
    setPaused(true);
    window.clearTimeout(touchTimer.current);
    touchTimer.current = window.setTimeout(() => setPaused(false), 8000);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current; start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped.current = true; go(i + (dx < 0 ? 1 : -1)); }
  };
  const onClickCapture = (e: React.MouseEvent) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false; } };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };

  return (
    <div ref={ref} className={`hb${running ? ' is-running' : ''}`} role="region" aria-roledescription="carousel" aria-label="Types of motorcycle we carry parts for"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false); }}
      onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null; }} onClickCapture={onClickCapture}>
      <div className="hb-track">
        {slides.map((s, k) => {
          if (k > reach) return null;
          const models = s.list;
          // The bike links straight to a model only when the type has just one, and it has parts listed.
          const main: To = models.length === 1 && models[0].parts ? { to: models[0].to, cta: `Shop ${models[0].name} parts` } : s.fallback;
          const img = photoProps(s.photo, s.cutout ? '(max-width: 899px) 70vw, 34vw' : '(max-width: 899px) 100vw, 58vw');
          const on = k === i;
          const tab = on ? undefined : -1;
          const shown = models.length > 1 || (models.length === 1 && !models[0].parts) ? models.slice(0, MAX_CHIPS) : [];
          return (
            <div key={s.key} className={`hb-slide${on ? ' is-on' : ''}${s.cutout ? ' is-cutout' : ''}`} aria-hidden={on ? undefined : true}>
              <Link to={main.to} className="hb-hit" tabIndex={tab} aria-label={`${s.name}: ${main.cta} (slide ${k + 1} of ${n})`}>
                <span className="hb-media">
                  <img {...img} alt={on ? img.alt : ''} loading={k === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false}
                    {...(k === 0 ? { fetchpriority: 'high' } : {})} />
                </span>
              </Link>
              <div className="hb-cap">
                <span className="hb-kind"><Icon name={s.kind === 'Electric' ? 'bolt' : 'engine'} size={13} strokeWidth={2} /> {s.kind}</span>
                <span className="hb-name">{s.name}</span>
                <span className="hb-note">{s.note}</span>
                {(shown.length > 0 || s.extra) && (
                  <ul className="hb-chips" aria-label={`${s.name} models`}>
                    {shown.map((m) => <li key={m.id}><Link to={m.to} tabIndex={tab}>{m.name}</Link></li>)}
                    {models.length > MAX_CHIPS && <li><Link to={s.fallback.to} tabIndex={tab}>+{models.length - MAX_CHIPS} more</Link></li>}
                    {s.extra && <li><Link to={s.extra.to} tabIndex={tab} className="is-extra">{s.extra.label}</Link></li>}
                  </ul>
                )}
                <span className="hb-cta" aria-hidden="true">{main.cta} <Icon name="arrow" size={15} strokeWidth={2.2} /></span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="hb-controls">
        <button type="button" className="hb-arrow" aria-label="Previous type of bike" onClick={() => go(i - 1)}><Icon name="back" size={17} strokeWidth={2.2} /></button>
        <div className="hb-dots">
          {slides.map((s, k) => (
            <button key={s.key} type="button" className={k === i ? 'on' : undefined} aria-label={`Show ${s.name}`} aria-current={k === i ? 'true' : undefined} onClick={() => go(k)}>
              {/* Remounted when play state changes, so the bar restarts in step with the timer. */}
              <span key={`${i}-${running}`} style={k === i ? { animationDuration: `${INTERVAL}ms` } : undefined} />
            </button>
          ))}
        </div>
        <button type="button" className="hb-arrow" aria-label="Next type of bike" onClick={() => go(i + 1)}><Icon name="arrow" size={17} strokeWidth={2.2} /></button>
      </div>
    </div>
  );
}
