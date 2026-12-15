import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { bikeLabel, variantInfo } from '../lib/fitment';
import { productsForModel } from '../lib/landing';
import { waLink, waMessages } from '../lib/whatsapp';
import { WhatsAppIcon } from './Icon';

/*
 * Scroll-linked tour of a real motorcycle photo (Ampersand electric commuter, supplied by Zephyr Tai).
 * As the visitor scrolls, the photo dims and each part lights up in turn: a gold outline draws around it,
 * a spotlight brings it back to full brightness, its label appears and its "shop" tile switches on.
 * At the end every part is highlighted. Everything is driven by one progress value (0 → 1), so it is
 * fully reversible. With "reduce motion" (or no JS) the finished state is shown: all parts highlighted.
 * Coordinates are in the photo's own pixel space (W × H).
 */

const W = 760, H = 450;
const IMG = '/photos/ampersand-bike-760.webp';

type Shape =
  | { c: [number, number, number] }                       // circle cx, cy, r
  | { ring: [number, number, number, number] }            // tyre: cx, cy, mid-radius, thickness
  | { e: [number, number, number, number, number?] }      // ellipse cx, cy, rx, ry, rotate°
  | { r: [number, number, number, number, number?] }      // rect x, y, w, h, radius
  | { d: string; w: number };                             // path drawn as a thick band (width w)

interface Part {
  key: string; slug: string; label: string;
  shapes: Shape[];
  pt: [number, number];        // where the leader line starts on the part
  tag: [number, number];       // where the label sits
  thumb: [number, number, number, number]; // 4:3 crop for the tile
}

const PARTS: Part[] = [
  { key: 'light', slug: 'lighting', label: 'Lights & indicators', pt: [590, 150], tag: [690, 108], thumb: [512, 100, 104, 78],
    shapes: [{ e: [556, 167, 36, 50, -18] }, { c: [537, 221, 11] }] },
  { key: 'controls', slug: 'electrical-components', label: 'Switches & controls', pt: [505, 108], tag: [668, 36], thumb: [436, 72, 96, 72],
    shapes: [{ r: [452, 84, 60, 66, 14] }] },
  { key: 'shock', slug: 'suspension', label: 'Suspension', pt: [578, 296], tag: [706, 222], thumb: [496, 196, 168, 126],
    shapes: [{ d: 'M530 222 L620 382', w: 30 }, { d: 'M207 262 L152 372', w: 26 }] },
  { key: 'brake', slug: 'braking-systems', label: 'Brakes', pt: [648, 372], tag: [700, 428], thumb: [557, 336, 112, 84],
    shapes: [{ c: [615, 379, 41] }, { c: [140, 391, 39] }] },
  { key: 'tyre', slug: 'wheels-tyres', label: 'Wheels & tyres', pt: [52, 372], tag: [82, 430], thumb: [510, 270, 240, 180],
    shapes: [{ ring: [623, 381, 93, 28] }, { ring: [140, 391, 89, 26] }] },
  { key: 'battery', slug: 'ev-charging-wiring', label: 'Battery & charging', pt: [420, 292], tag: [382, 108], thumb: [322, 262, 176, 132],
    shapes: [{ r: [349, 264, 117, 158, 8] }] },
  { key: 'motor', slug: 'ev-motors-controllers', label: 'Motor & controller', pt: [300, 380], tag: [238, 430], thumb: [255, 320, 128, 96],
    shapes: [{ e: [305, 368, 40, 40] }] },
  { key: 'body', slug: 'bodywork-accessories', label: 'Bodywork & mirrors', pt: [250, 196], tag: [232, 96], thumb: [360, 150, 176, 132],
    shapes: [
      { d: 'M372 186 C 410 150, 470 150, 520 186 L 522 230 C 500 262, 450 282, 412 270 C 396 240, 380 214, 372 186 Z', w: 0 },
      { d: 'M130 188 C 200 182, 300 200, 360 210 C 380 240, 330 252, 280 246 C 220 236, 160 214, 130 188 Z', w: 0 },
      { e: [447, 47, 22, 24, -20] },
    ] },
  { key: 'frame', slug: 'steering-frame', label: 'Frame, rack & stands', pt: [70, 168], tag: [92, 96], thumb: [15, 140, 176, 132],
    shapes: [{ d: 'M38 158 L168 182 M142 182 L136 292 L30 302', w: 16 }, { d: 'M322 404 L336 446', w: 16 }] },
];

/** Background crop for a tile thumbnail: the 4:3 box, or (wide tiles) a 16:9 band through its middle. */
function thumbStyle(x: number, y: number, w: number, h: number) {
  const wide = (w * 9) / 16;
  return {
    backgroundImage: `url(${IMG})`,
    '--bx-size': `${(W / w) * 100}%`,
    '--bx-px': `${(x / (W - w)) * 100}%`,
    '--bx-py': `${(y / (H - h)) * 100}%`,
    '--bx-py-wide': `${((y + (h - wide) / 2) / (H - wide)) * 100}%`,
  } as CSSProperties;
}

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const START = 0.16, STEP = 0.075, SPAN = 0.07; // when each part lights up along the scroll

/** One shape as SVG. `hole` = filled in the spotlight mask; otherwise a gold outline that draws itself. */
function ShapeEl({ s, hole }: { s: Shape; hole?: boolean }) {
  const common = hole ? { fill: '#000', stroke: '#000' } : { pathLength: 1 };
  if ('c' in s) return <circle cx={s.c[0]} cy={s.c[1]} r={s.c[2]} {...common} strokeWidth={hole ? 6 : undefined} />;
  if ('ring' in s) return <circle cx={s.ring[0]} cy={s.ring[1]} r={s.ring[2]} {...common} fill="none" strokeWidth={hole ? s.ring[3] : undefined} className={hole ? undefined : 'bx-ring'} />;
  if ('e' in s) {
    const [cx, cy, rx, ry, rot = 0] = s.e;
    return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rot} ${cx} ${cy})`} {...common} strokeWidth={hole ? 6 : undefined} />;
  }
  if ('r' in s) {
    const [x, y, w, h, rr = 0] = s.r;
    return <rect x={x} y={y} width={w} height={h} rx={rr} {...common} strokeWidth={hole ? 6 : undefined} />;
  }
  // A band (w > 0) is an open stroke; w === 0 means a closed outline that is filled in the mask.
  if (hole) return <path d={s.d} fill={s.w ? 'none' : '#000'} stroke="#000" strokeWidth={s.w || 6} strokeLinecap="round" strokeLinejoin="round" />;
  return <path d={s.d} pathLength={1} />;
}

export function BikeExplorer() {
  const { catalog, settings } = useStore();
  const { activeBike } = useGarage();
  const ref = useRef<HTMLElement>(null);
  const [hover, setHover] = useState<string | null>(null);

  const bike = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;
  const tiles = useMemo(() => {
    const forBike = bike ? productsForModel(catalog, bike.model.id) : null;
    return PARTS.map((pt) => {
      const cat = catalog.categories.find((c) => c.slug === pt.slug && c.active);
      const all = cat ? catalog.products.filter((p) => p.category_id === cat.id).length : 0;
      const mine = cat && forBike ? forBike.filter((p) => p.category_id === cat.id).length : 0;
      const to = !cat ? '/categories'
        : bike && mine ? `/motorcycles/${bike.manufacturer.slug}/${bike.model.slug}/${cat.slug}` : `/category/${cat.slug}`;
      const sub = bike && mine ? `${mine} for your bike` : all ? `${all} part${all === 1 ? '' : 's'}` : 'Ask us';
      return { ...pt, to, sub };
    });
  }, [catalog, bike]);

  useLayoutEffect(() => {
    const sec = ref.current;
    if (!sec) return;
    const stage = sec.querySelector<HTMLElement>('.bx-stage')!;
    const holes = [...sec.querySelectorAll<SVGGElement>('.bx-hole')];
    const lit = [...sec.querySelectorAll<HTMLElement>('[data-part]')];
    const nows = [...sec.querySelectorAll<HTMLElement>('.bx-now > span')];
    // Reduced motion, or a screen too short for a pinned scene (landscape phones): show the finished state.
    if (window.matchMedia('(prefers-reduced-motion: reduce), (max-height: 599px), (max-width: 319px)').matches) {
      sec.classList.add('bx-static');
      return;
    }
    sec.classList.add('bx-live');
    sec.classList.remove('bx-static');

    let last = -1;
    const update = () => {
      const r = sec.getBoundingClientRect();
      const travel = Math.max(1, r.height - stage.offsetHeight);
      const pin = parseFloat(getComputedStyle(stage).top) || 0; // the stage sticks just below the header
      const p = clamp((pin - r.top) / travel);
      if (Math.abs(p - last) < 0.0004) return;
      last = p;
      sec.style.setProperty('--p', p.toFixed(4));
      sec.classList.toggle('bx-done', p > START + STEP * PARTS.length);
      let current = -1;
      PARTS.forEach((_, i) => {
        const s = START + i * STEP;
        const t = ease(clamp((p - s) / SPAN));
        if (p >= s) current = i;
        holes[i].style.opacity = t.toFixed(3);
        lit.forEach((el) => { if (el.dataset.part === String(i)) el.style.setProperty('--t', t.toFixed(3)); });
      });
      if (p > START + STEP * PARTS.length) current = -1; // tour finished: everything lit, nothing singled out
      lit.forEach((el) => el.classList.toggle('current', el.dataset.part === String(current)));
      nows.forEach((el, i) => el.classList.toggle('on', i === current));
    };
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll);
      sec.classList.remove('bx-live', 'bx-done');
      holes.forEach((h) => (h.style.opacity = ''));
      lit.forEach((el) => { el.style.removeProperty('--t'); el.classList.remove('current'); });
    };
  }, [tiles]);

  const wa = waLink(settings.business.whatsapp, waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined));
  const pct = (x: number, y: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });

  return (
    <section className="bx" ref={ref} aria-labelledby="bx-title">
      <div className="bx-stage">
        <div className="container bx-head">
          <div className="bx-cap bx-cap-1">
            <h2 id="bx-title">Every part of your ride</h2>
            <p><span className="bx-hint-live">Scroll to light up each part, then tap one to shop it.</span><span className="bx-hint-static">Tap any part to shop it.</span></p>
          </div>
          <div className="bx-cap bx-cap-2" aria-hidden="true">
            {bike && <span className="eyebrow">{`${bike.manufacturer.name} ${bike.model.name}`}</span>}
            <h2 className="bx-now">{PARTS.map((pt) => <span key={pt.key}>{pt.label}</span>)}</h2>
          </div>
          <div className="bx-cap bx-cap-3">
            <h2>Choose what you need</h2>
            <p className="row" style={{ justifyContent: 'center', gap: '6px 16px' }}>
              <Link to="/categories">All categories</Link>
              <a href={wa} target="_blank" rel="noopener" className="bx-wa"><WhatsAppIcon size={16} /> Not sure? Send a photo</a>
            </p>
          </div>
        </div>
        <div className="container bx-body">
          <div className="bx-photo">
            <img src={IMG} srcSet={`/photos/ampersand-bike-380.webp 380w, ${IMG} 760w`} sizes="(max-width: 960px) 100vw, 60vw"
              width={W} height={H} alt="Red electric motorcycle with a yellow battery box, every part highlighted" decoding="async" />
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="bx-overlay">
              <defs>
                <filter id="bx-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7" /></filter>
                <mask id="bx-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
                  <rect width={W} height={H} fill="#fff" />
                  <g filter="url(#bx-soft)">
                    {PARTS.map((pt) => <g key={pt.key} className="bx-hole">{pt.shapes.map((s, j) => <ShapeEl key={j} s={s} hole />)}</g>)}
                  </g>
                </mask>
              </defs>
              <rect className="bx-dim" width={W} height={H} mask="url(#bx-mask)" />
              {PARTS.map((pt, i) => (
                <g key={pt.key} className={`bx-mark${hover === pt.key ? ' hover' : ''}`} data-part={i}>
                  {pt.shapes.map((s, j) => <ShapeEl key={j} s={s} />)}
                  <line x1={pt.pt[0]} y1={pt.pt[1]} x2={pt.tag[0]} y2={pt.tag[1]} pathLength={1} className="bx-leader" />
                  <circle cx={pt.pt[0]} cy={pt.pt[1]} r="4.5" className="bx-dot" />
                </g>
              ))}
            </svg>
            {tiles.map((t, i) => (
              <Link key={t.key} to={t.to} className={`bx-tag${hover === t.key ? ' hover' : ''}`} data-part={i} style={pct(...t.tag)}
                onMouseEnter={() => setHover(t.key)} onMouseLeave={() => setHover(null)} tabIndex={-1} aria-hidden="true">
                {t.label}
              </Link>
            ))}
          </div>
          <nav className="bx-grid" aria-label="Shop parts by part of the motorcycle">
            {tiles.map((t, i) => {
              const [x, y, w, h] = t.thumb;
              return (
                <Link key={t.key} to={t.to} className={`bx-tile${hover === t.key ? ' hover' : ''}`} data-part={i} aria-label={`${t.label}, ${t.sub}`}
                  onMouseEnter={() => setHover(t.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(t.key)} onBlur={() => setHover(null)}>
                  <span className="bx-thumb" aria-hidden="true" style={thumbStyle(x, y, w, h)} />
                  <span className="bx-text"><b>{t.label}</b><small>{t.sub}</small></span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </section>
  );
}
