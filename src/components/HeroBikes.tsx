import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import type { Catalog } from '../types';
import { photoProps, type PhotoName } from '../lib/photos';
import { productsForModel } from '../lib/landing';
import { Icon } from './Icon';

/*
 * Homepage hero: a full-width slideshow, one make or type of motorcycle per slide, in this order:
 * Ampersand, Spiro, then commuter, street and trail bikes. Each bike appears once. The headline sits over
 * every slide; each slide adds its own name, parts count or models, and a button. Clicking the bike opens
 * its parts. Named tabs along the bottom show where you are and fill up while a slide is showing.
 *
 * Media: the Ampersand cut-out and the workshop photo are Zephyr Tai's own; commuter and trail are
 * licence-free stock photos of that type of bike; street bikes is the riding video (Pexels). See
 * PHOTO-CREDITS.md. The Spiro slide shows our workshop until we have a photo of a Spiro.
 *
 * - Advances every 6 s; waits while the tabs or caption are hovered, something inside is focused,
 *   it is off screen, or the browser tab is hidden.
 * - Tabs, arrows, arrow keys and swiping all change slide.
 * - With reduced motion it does not advance by itself, photos do not drift and the video shows its still.
 */

type To = { to: string; cta: string };
interface ModelLink { id: string; name: string; to: string; parts: number }

type Media = { photo: PhotoName; cutout?: boolean } | { video: true };

interface BikeSlide {
  key: string;
  /** Short name on the tab. */
  tab: string;
  kind: 'Electric' | 'Petrol';
  name: string;
  note: string;
  media: Media;
  /** The models on this slide, in the order to show them. */
  models: (c: Catalog) => ModelLink[];
  /** Where the bike links when the slide has more than one model (one model with parts: its own page). */
  fallback: To;
}

const VIDEO = {
  wide: { src: '/video/hero-ride-1600.mp4', poster: '/photos/hero-ride-1600.webp' },
  small: { src: '/video/hero-ride-620.mp4', poster: '/photos/hero-ride-620.webp' },
};
const SMALL_QUERY = '(max-width: 899px)';

/** A model's parts page (models with no parts listed yet still get one: it offers help on WhatsApp). */
const modelTo = (c: Catalog, id: string): ModelLink | null => {
  const md = c.models.find((m) => m.id === id);
  const mf = md && c.manufacturers.find((m) => m.id === md.manufacturer_id);
  return md && mf ? { id: md.id, name: `${mf.name} ${md.name}`, to: `/motorcycles/${mf.slug}/${md.slug}`, parts: productsForModel(c, md.id).length } : null;
};

const live = (c: Catalog) => new Set(c.variants.map((v) => v.model_id));

/** Models with these slugs, in this order, that are in the catalogue (with at least one variant). */
const bySlug = (...slugs: string[]) => (c: Catalog) => {
  const ok = live(c);
  return slugs.map((s) => c.models.find((m) => m.slug === s && ok.has(m.id)))
    .map((m) => (m ? modelTo(c, m.id) : null)).filter((x): x is ModelLink => !!x);
};

/** Every model of one make that is in the catalogue, by name. */
const byMake = (slug: string) => (c: Catalog) => {
  const mf = c.manufacturers.find((m) => m.slug === slug);
  const ok = live(c);
  return c.models.filter((m) => m.manufacturer_id === mf?.id && ok.has(m.id)).sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => modelTo(c, m.id)).filter((x): x is ModelLink => !!x);
};

const ELECTRIC: To = { to: '/shop?cc=ev', cta: 'Shop electric parts' };
const PETROL: To = { to: '/motorcycles?type=petrol', cta: 'See all petrol bikes' };

const SLIDES: BikeSlide[] = [
  { key: 'ampersand', tab: 'Ampersand', kind: 'Electric', name: 'Ampersand', media: { photo: 'bike-ampersand-cutout', cutout: true },
    note: 'Swap-battery electric bodas. Wiring, motor, controller, brakes and body parts.', models: byMake('ampersand'), fallback: ELECTRIC },
  { key: 'spiro', tab: 'Spiro', kind: 'Electric', name: 'Spiro', media: { photo: 'shop-ev-check' },
    note: 'Parts for Spiro electric bikes, and fitting in our workshop if you need it.', models: byMake('spiro'), fallback: ELECTRIC },
  { key: 'commuter', tab: 'Commuter', kind: 'Petrol', name: 'Commuter bodas', media: { photo: 'bike-commuter' },
    note: 'The everyday 100 to 150cc workhorses.', models: bySlug('boxer-bm150', 'boxer-bm100', 'star-hlx-125', 'star-hlx-100', 'ace-cb125', 'ybr125', 'crux'),
    fallback: PETROL },
  { key: 'street', tab: 'Street', kind: 'Petrol', name: 'Street bikes', media: { video: true },
    note: 'Sportier 150 to 160cc bikes.', models: bySlug('apache-rtr-160', 'pulsar-150'), fallback: PETROL },
  { key: 'trail', tab: 'Trail', kind: 'Petrol', name: 'Trail bikes', media: { photo: 'bike-trail' },
    note: 'Off-road and rough-road bikes.', models: bySlug('xr150l'), fallback: PETROL },
];

const INTERVAL = 6000;
const MAX_CHIPS = 3;

type NetInfo = { saveData?: boolean; effectiveType?: string };

/** The riding video: loads only once its slide first shows, plays only while it is showing. */
function SlideVideo({ on }: { on: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [small, setSmall] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { setSmall(window.matchMedia(SMALL_QUERY).matches); }, []);
  useEffect(() => {
    if (!on || src) return;
    const net = (navigator as Navigator & { connection?: NetInfo }).connection;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? '')) return;
    setSrc(window.matchMedia(SMALL_QUERY).matches ? VIDEO.small.src : VIDEO.wide.src);
  }, [on, src]);
  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    const sync = () => (on && document.visibilityState === 'visible' ? v.play().catch(() => {}) : v.pause());
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [on, src]);
  return (
    <video ref={ref} className="hb-video" muted playsInline loop preload="none" aria-hidden="true"
      poster={small ? VIDEO.small.poster : VIDEO.wide.poster} src={src ?? undefined} />
  );
}

export function HeroBikes({ children }: { children?: ReactNode }) {
  const { catalog } = useStore();
  const slides = useMemo(() => SLIDES.map((s) => ({ ...s, list: s.models(catalog) })), [catalog]);
  const [i, setI] = useState(0);
  const [reach, setReach] = useState(1);
  const [paused, setPaused] = useState(false);
  const [auto, setAuto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const n = slides.length;
  useEffect(() => { if (i >= n) setI(0); }, [i, n]);
  // On narrow screens the tab row scrolls: keep the current tab in view (without moving the page).
  useEffect(() => {
    const row = tabsRef.current, t = row?.children[i] as HTMLElement | undefined;
    if (!row || !t || row.scrollWidth <= row.clientWidth) return;
    const left = t.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + t.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollTo({ left: Math.max(0, left - 12), behavior: 'smooth' });
  }, [i]);

  const go = (k: number) => {
    const next = (k + n) % n;
    setI(next);
    setReach((r) => Math.max(r, Math.min(n - 1, next + 1)));
  };

  // Auto-advance only when it can be seen and nobody is reading the caption, using the tabs or focused inside.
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
  const hold = { onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false) };

  return (
    <div ref={ref} className={`hb${running ? ' is-running' : ''}`} role="region" aria-roledescription="carousel" aria-label="Motorcycles we carry parts for"
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false); }}
      onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null; }} onClickCapture={onClickCapture}>
      <div className="hb-track">
        {slides.map((s, k) => {
          if (k > reach) return null;
          const models = s.list;
          const one = models.length === 1 && models[0].parts ? models[0] : null;
          // The bike links straight to a model only when the slide has just one, and it has parts listed.
          const main: To = one ? { to: one.to, cta: `Shop ${one.name} parts` } : s.fallback;
          const on = k === i;
          const tab = on ? undefined : -1;
          const chips = one ? [] : models.slice(0, MAX_CHIPS);
          const m = s.media;
          const img = 'photo' in m ? photoProps(m.photo, m.cutout ? '(max-width: 899px) 80vw, 46vw' : '(max-width: 899px) 100vw, 72vw') : null;
          return (
            <div key={s.key} className={`hb-slide${on ? ' is-on' : ''}${'cutout' in m && m.cutout ? ' is-cutout' : ''}${'video' in m ? ' is-video' : ''}`}
              aria-hidden={on ? undefined : true}>
              <Link to={main.to} className="hb-hit" tabIndex={tab} aria-label={`${s.name}: ${main.cta} (slide ${k + 1} of ${n})`}>
                <span className="hb-media">
                  {img ? (
                    <img {...img} alt={on ? img.alt : ''} loading={k === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false}
                      {...(k === 0 ? { fetchpriority: 'high' } : {})} />
                  ) : <SlideVideo on={on} />}
                </span>
              </Link>
              <div className="hb-cap-wrap">
                <div className="container">
                  <div className="hb-cap" {...hold}>
                    <span className="hb-kind"><Icon name={s.kind === 'Electric' ? 'bolt' : 'engine'} size={13} strokeWidth={2} /> {s.kind}</span>
                    <span className="hb-name">{s.name}</span>
                    <span className="hb-note">{s.note}</span>
                    {one && <span className="hb-count">{one.name}: {one.parts} parts listed</span>}
                    {chips.length > 0 && (
                      <ul className="hb-chips" aria-label={`${s.name} models`}>
                        {chips.map((c) => <li key={c.id}><Link to={c.to} tabIndex={tab}>{c.name}</Link></li>)}
                        {models.length > MAX_CHIPS && <li><Link to={s.fallback.to} tabIndex={tab}>+{models.length - MAX_CHIPS} more</Link></li>}
                      </ul>
                    )}
                    <span className="hb-cta" aria-hidden="true">{main.cta} <Icon name="arrow" size={16} strokeWidth={2.2} /></span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {children && <div className="hb-over"><div className="container">{children}</div></div>}

      <div className="hb-bar" {...hold}>
        <div className="container hb-bar-in">
          <div className="hb-tabs" ref={tabsRef}>
            {slides.map((s, k) => (
              <button key={s.key} type="button" className={`hb-tab${k === i ? ' on' : ''}`} aria-label={`Show ${s.name}`} aria-current={k === i ? 'true' : undefined} onClick={() => go(k)}>
                <span className="hb-line">
                  {/* Remounted when the slide or play state changes, so the fill restarts in step with the timer. */}
                  <i key={`${i}-${running}`} style={k === i ? { animationDuration: `${INTERVAL}ms` } : undefined} />
                </span>
                <b>{s.tab}</b>
                <small>{s.kind}</small>
              </button>
            ))}
          </div>
          <div className="hb-arrows">
            <button type="button" className="hb-arrow" aria-label="Previous motorcycle" onClick={() => go(i - 1)}><Icon name="back" size={18} strokeWidth={2.2} /></button>
            <button type="button" className="hb-arrow" aria-label="Next motorcycle" onClick={() => go(i + 1)}><Icon name="arrow" size={18} strokeWidth={2.2} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
