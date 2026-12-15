import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { categoriesForModel } from '../lib/landing';
import { waLink, waMessages } from '../lib/whatsapp';
import { bikeLabel } from '../lib/fitment';
import { Icon, WhatsAppIcon } from './Icon';
import { Words } from './Words';

/*
 * Homepage hero: a full-screen video of two riders at sunset. On first arrival a short logo intro plays,
 * then lifts away to the video. While the video fills the screen the menu bar is hidden; only a small logo,
 * a menu button, the headline and two buttons sit over it. The menu bar slides back once you scroll past.
 * The "find parts for your bike" box sits in its own band just below.
 *
 * Free stock footage from Pexels (see PHOTO-CREDITS.md), mirrored so the riders sit on the right, trimmed
 * to a 13 s seamless loop (the end crossfades into the start), no sound. Two cuts: 1600 px wide for
 * desktop, and a 620 px portrait cut for phones. The still poster shows first, and is all that shows with
 * reduced motion or data saver on.
 */
const VIDEO = {
  wide: { src: '/video/hero-ride-1600.mp4', poster: '/photos/hero-ride-1600.webp' },
  small: { src: '/video/hero-ride-620.mp4', poster: '/photos/hero-ride-620.webp' },
};
const SMALL_QUERY = '(max-width: 899px)';

type NetInfo = { saveData?: boolean; effectiveType?: string };

/** Starts the right video for the screen once the page is idle, and pauses it when off screen. */
function useHeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const net = (navigator as Navigator & { connection?: NetInfo }).connection;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? '')) return;

    const src = window.matchMedia(SMALL_QUERY).matches ? VIDEO.small.src : VIDEO.wide.src;
    let visible = true;
    const tryPlay = () => { if (visible && document.visibilityState === 'visible') v.play().catch(() => {}); };
    const start = () => { v.src = src; v.load(); tryPlay(); };
    // Let the poster and page content load first; the video starts shortly after.
    const handle = window.setTimeout(start, 400);

    const onPlaying = () => setPlaying(true);
    v.addEventListener('playing', onPlaying);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) tryPlay(); else v.pause(); }, { threshold: 0.05 });
    io.observe(v);
    const onVis = () => (document.visibilityState === 'visible' ? tryPlay() : v.pause());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(handle);
      v.removeEventListener('playing', onPlaying);
      document.removeEventListener('visibilitychange', onVis);
      io.disconnect();
      v.pause(); v.removeAttribute('src'); v.load();
    };
  }, []);
  return { ref, playing };
}

const LOGO = '/brand/zephyr-tai-logo.jpeg';
const INTRO_KEY = 'zt-intro-seen';

/**
 * Logo intro: the logo (unaltered, on its own white) rises in, a gold line draws beneath it, then the white
 * lifts away like a curtain onto the video. Once per visit; any tap, key or scroll skips it; never shown
 * with reduced motion. While it runs, <html> has `intro-on`, which holds back the hero's own animations.
 */
function LogoIntro() {
  const [stage, setStage] = useState<'off' | 'in' | 'out'>(() => {
    if (typeof window === 'undefined') return 'off';
    try { if (sessionStorage.getItem(INTRO_KEY)) return 'off'; } catch { /* private mode: still fine to show */ }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'in';
  });

  useEffect(() => {
    if (stage === 'off') return;
    const root = document.documentElement;
    root.classList.add('intro-on');
    if (stage === 'in') {
      try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* ignore */ }
      const skip = () => setStage('out');
      const t = window.setTimeout(skip, 1900);
      const opts = { passive: true } as AddEventListenerOptions;
      window.addEventListener('pointerdown', skip, opts); window.addEventListener('keydown', skip);
      window.addEventListener('wheel', skip, opts); window.addEventListener('touchmove', skip, opts);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip);
        window.removeEventListener('wheel', skip); window.removeEventListener('touchmove', skip);
      };
    }
    // 'out': the curtain lifts; the hero animations start as it goes.
    const t1 = window.setTimeout(() => root.classList.remove('intro-on'), 250);
    const t2 = window.setTimeout(() => setStage('off'), 800);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [stage]);
  useEffect(() => () => document.documentElement.classList.remove('intro-on'), []);

  if (stage === 'off') return null;
  // On <body>, so the page-change animation around the homepage cannot confine it.
  return createPortal(
    <div className={`intro${stage === 'out' ? ' is-leaving' : ''}`} aria-hidden="true">
      <div className="intro-mark">
        <img src={LOGO} alt="" width={316} height={253} className="intro-logo" />
        <span className="intro-line" />
      </div>
    </div>,
    document.body,
  );
}

/** While the video fills the screen, <html> has `on-hero`: the menu bar and chat button stay out of the way. */
function useOnHero(ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    let raf = 0;
    const check = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => root.classList.toggle('on-hero', window.scrollY < el.offsetHeight - 90)); };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', check); window.removeEventListener('resize', check); root.classList.remove('on-hero'); };
  }, [ref]);
}

/** Make → Model → Part type, each step optional. Goes to the most specific page the choice allows. */
function HeroFinder() {
  const { catalog } = useStore();
  const { activeBike } = useGarage();
  const navigate = useNavigate();

  const saved = activeBike ? catalog.variants.find((v) => v.id === activeBike.variant_id) : undefined;
  const savedModel = saved ? catalog.models.find((m) => m.id === saved.model_id) : undefined;
  const [mf, setMf] = useState(savedModel?.manufacturer_id ?? '');
  const [model, setModel] = useState(savedModel?.id ?? '');
  const [cat, setCat] = useState('');

  const withVariants = useMemo(() => new Set(catalog.variants.map((v) => v.model_id)), [catalog.variants]);
  const makes = catalog.manufacturers.filter((m) => catalog.models.some((md) => md.manufacturer_id === m.id && withVariants.has(md.id)));
  const models = catalog.models.filter((m) => m.manufacturer_id === mf && withVariants.has(m.id));
  const cats = useMemo(() => {
    if (model) return categoriesForModel(catalog, model);
    const n = new Map<string, number>();
    for (const p of catalog.products) if (!p.archived) n.set(p.category_id, (n.get(p.category_id) ?? 0) + 1);
    return catalog.categories.filter((c) => c.active && n.get(c.id)).map((category) => ({ category, count: n.get(category.id)! }));
  }, [catalog, model]);
  useEffect(() => { if (cat && !cats.some((x) => x.category.id === cat)) setCat(''); }, [cats, cat]);

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const make = catalog.manufacturers.find((m) => m.id === mf);
    const md = catalog.models.find((m) => m.id === model);
    const c = catalog.categories.find((x) => x.id === cat);
    if (make && md) navigate(`/motorcycles/${make.slug}/${md.slug}${c ? `/${c.slug}` : ''}`);
    else if (c) navigate(`/category/${c.slug}`);
    else if (make) navigate(`/shop?mf=${make.id}`);
    else navigate('/shop');
  };

  return (
    <form className="hf" onSubmit={go} aria-labelledby="find-title">
      <div className="hf-fields">
        <label className="hf-field">
          <span>Make</span>
          <select className="select" value={mf} onChange={(e) => { setMf(e.target.value); setModel(''); }}>
            <option value="">Any make</option>
            {makes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="hf-field">
          <span>Model</span>
          <select className="select" value={model} disabled={!mf} onChange={(e) => setModel(e.target.value)}>
            <option value="">{mf ? 'Any model' : 'Model'}</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="hf-field">
          <span>Part</span>
          <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">All parts</option>
            {cats.map(({ category, count }) => <option key={category.id} value={category.id}>{category.name} ({count})</option>)}
          </select>
        </label>
        <button type="submit" className="btn btn-gold hf-go">Show parts</button>
      </div>
    </form>
  );
}

export function HomeHero() {
  const { settings, catalog, loading } = useStore();
  const { activeBike } = useGarage();
  const { ref, playing } = useHeroVideo();
  const listed = catalog.products.filter((p) => !p.archived);
  const inStock = listed.filter((p) => p.stock > 0).length;
  const popular = catalog.models
    .filter((m) => m.popular && catalog.variants.some((v) => v.model_id === m.id))
    .map((model) => ({ model, make: catalog.manufacturers.find((x) => x.id === model.manufacturer_id)! }))
    .filter((x) => x.make);
  const heroRef = useRef<HTMLElement>(null);
  useOnHero(heroRef);
  const photoMsg = waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined);

  return (
    <>
    <LogoIntro />
    <section ref={heroRef} className={`vh hero${playing ? ' is-playing' : ''}`} aria-labelledby="vh-title">
      <div className="vh-media" aria-hidden="true">
        <picture>
          <source media={SMALL_QUERY} srcSet={VIDEO.small.poster} />
          <img src={VIDEO.wide.poster} alt="" className="vh-poster" {...{ fetchpriority: 'high' }} />
        </picture>
        <video ref={ref} className="vh-video" muted loop playsInline preload="none" disablePictureInPicture tabIndex={-1} />
      </div>
      <div className="vh-shade" aria-hidden="true" />
      <div className="vh-top">
        <Link to="/" className="vh-logo" aria-label="Zephyr Tai home"><img src={LOGO} alt="Zephyr Tai logo" width={60} height={48} /></Link>
        <button type="button" className="vh-menu" onClick={() => window.dispatchEvent(new Event('zt:open-menu'))} aria-label="Open menu">
          <Icon name="menu" size={20} /><span>Menu</span>
        </button>
      </div>
      <div className="container vh-inner">
        <h1 id="vh-title"><span className="line"><Words reveal text="Motorcycle parts" /></span> <span className="line"><Words reveal text="and repairs in" start={2} /></span> <span className="line"><Words reveal text="Nairobi CBD." start={5} /></span></h1>
        <p className="hero-sub">For Spiro and Ampersand electric bikes, and Bajaj, TVS, Honda and Yamaha.</p>
        <div className="hero-ctas vh-ctas">
          <Link to="/shop" className="btn btn-gold">Shop parts</Link>
          <Link to="/repairs" className="btn btn-ghost-light">Book a repair</Link>
        </div>
      </div>
      <a href="#find" className="scroll-cue vh-cue" aria-hidden="true" tabIndex={-1}><span />Scroll</a>
    </section>
    <section id="find" className="vf" aria-labelledby="find-title">
      <div className="container">
        <h2 id="find-title">Find parts for your bike</h2>
        <HeroFinder />
        {popular.length > 0 && (
          <div className="vf-models">
            <span className="vf-label">Popular models</span>
            <div className="chips">
              {popular.map(({ model, make }) => <Link key={model.id} to={`/motorcycles/${make.slug}/${model.slug}`} className="chip">{make.name} {model.name}</Link>)}
            </div>
          </div>
        )}
        <p className="vf-facts">
          {loading ? 'Loading the catalogue…' : `${listed.length.toLocaleString('en-KE')} parts listed, ${inStock.toLocaleString('en-KE')} in stock now.`} Pay with M-Pesa, collect in Nairobi CBD or have it delivered.{' '}
          <a href={waLink(settings.business.whatsapp, photoMsg)} target="_blank" rel="noopener"><WhatsAppIcon size={16} /> Not sure which part? Send a photo</a>
        </p>
      </div>
    </section>
    </>
  );
}
