import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { groupCategories } from '../lib/categoryGroups';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useCart, useGarage, useStore } from '../state/store';
import { bikeLabel } from '../lib/fitment';
import { waLink, waMessages } from '../lib/whatsapp';
import { displayPhone, formatKsh, telHref } from '../lib/format';
import { buildIndex, score } from '../lib/search';
import { Icon, WhatsAppIcon } from './Icon';
import { Drawer, MapLink, SocialLinks, useDebounced } from './ui';
import { useHeaderScroll } from '../lib/reveal';
import { REPAIR_SERVICES } from '../lib/repairs';

const LOGO = '/brand/zephyr-tai-logo.jpeg';

const norm = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

type Suggestion = { key: string; to: string; kind: 'category' | 'model' | 'product' | 'all'; label: string; meta?: string; img?: string };

/** Search with live suggestions: matching categories, motorcycle models and up to 6 parts, as you type. */
export function SearchBox({ autoFocus, onSubmitted }: { autoFocus?: boolean; onSubmitted?: () => void }) {
  const navigate = useNavigate();
  const loc = useLocation();
  const { settings, catalog } = useStore();
  const { activeBike } = useGarage();
  const [q, setQ] = useState(() => new URLSearchParams(loc.search).get('q') ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  useEffect(() => { if (loc.pathname !== '/shop') setQ(''); setOpen(false); }, [loc.pathname]);

  const dq = useDebounced(q.trim(), 120);
  const index = useMemo(() => buildIndex(catalog), [catalog]);
  const items = useMemo<Suggestion[]>(() => {
    if (dq.length < 2) return [];
    const nq = norm(dq);
    const cats = catalog.categories.filter((c) => c.active && norm(c.name).includes(nq)).slice(0, 2)
      .map((c): Suggestion => ({ key: `c-${c.id}`, to: `/category/${c.slug}`, kind: 'category', label: c.name, meta: 'Category' }));
    const withVariants = new Set(catalog.variants.map((v) => v.model_id));
    const models = catalog.models.filter((m) => withVariants.has(m.id)).flatMap((m) => {
      const mf = catalog.manufacturers.find((x) => x.id === m.manufacturer_id);
      const label = `${mf?.name ?? ''} ${m.name}`.trim();
      return mf && norm(label).includes(nq) ? [{ key: `m-${m.id}`, to: `/motorcycles/${mf.slug}/${m.slug}`, kind: 'model' as const, label, meta: 'Motorcycle' }] : [];
    }).slice(0, 2);
    const parts = catalog.products.filter((p) => !p.archived).map((p) => ({ p, s: score(p, dq, index) })).filter((x) => x.s > 0)
      .sort((a, b) => b.s + (b.p.stock > 0 ? 4 : 0) - (a.s + (a.p.stock > 0 ? 4 : 0))).slice(0, 6) // in-stock parts first on ties
      .map(({ p }): Suggestion => ({ key: `p-${p.id}`, to: `/parts/${p.slug}`, kind: 'product', label: p.name, img: p.images[0]?.url,
        meta: `${formatKsh(p.price)} · ${p.stock > 0 ? 'In stock' : 'Sold out'}` }));
    return [...cats, ...models, ...parts, { key: 'all', to: `/shop?q=${encodeURIComponent(dq)}`, kind: 'all', label: parts.length ? `See all results for “${dq}”` : `No parts match “${dq}”. Search anyway` }];
  }, [dq, catalog, index]);
  useEffect(() => setActive(-1), [items]);
  const show = open && items.length > 0 && q.trim().length >= 2;

  const go = (to: string) => { setOpen(false); navigate(to); onSubmitted?.(); (document.activeElement as HTMLElement | null)?.blur(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!show) { if (e.key === 'ArrowDown') setOpen(true); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i <= 0 ? items.length - 1 : i - 1)); }
    else if (e.key === 'Escape') { setOpen(false); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); go(items[active].to); }
  };

  return (
    <form role="search" className="search-box" onSubmit={(e) => { e.preventDefault(); go(`/shop?q=${encodeURIComponent(q.trim())}`); }}>
      <Icon name="search" size={18} />
      <input className="input" type="search" value={q} autoFocus={autoFocus} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey}
        placeholder="Search part name, SKU, OEM no. or bike" aria-label="Search parts" enterKeyHint="search"
        role="combobox" aria-autocomplete="list" aria-expanded={show} aria-controls={listId}
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined} />
      {/* Can't name the part? Photo help on WhatsApp, right where people search. */}
      <a className="search-photo" target="_blank" rel="noopener" title="Not sure of the name? Send a photo on WhatsApp"
        aria-label="Send a photo of the part on WhatsApp"
        href={waLink(settings.business.whatsapp, q.trim() ? waMessages.search(q.trim()) : waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined))}>
        <Icon name="camera" size={18} />
      </a>
      {show && (
        <ul className="sugg" role="listbox" id={listId} aria-label="Suggestions" onMouseDown={(e) => e.preventDefault()}>
          {items.map((it, i) => (
            <li key={it.key} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={`sugg-item sugg-${it.kind}${i === active ? ' on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(it.to)}>
              {it.kind === 'product'
                ? (it.img ? <img src={it.img} alt="" loading="lazy" /> : <span className="sugg-icon"><Icon name="box" size={18} /></span>)
                : <span className="sugg-icon"><Icon name={it.kind === 'model' ? 'bike' : it.kind === 'all' ? 'search' : 'list'} size={18} /></span>}
              <span className="sugg-text"><b>{it.label}</b>{it.meta && <small>{it.meta}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

type MenuLink = { to: string; label: string; note?: string };
type Menu = { to: string; label: string; all: string; cols: { title: string; links: MenuLink[]; wide?: boolean }[]; grid?: boolean };

/** The four main menus, built from the live catalogue so they always match what is listed. */
function useMenus(): Menu[] {
  const { catalog } = useStore();
  return useMemo(() => {
    const count = new Map<string, number>();
    for (const p of catalog.products) if (!p.archived) count.set(p.category_id, (count.get(p.category_id) ?? 0) + 1);
    const listed = catalog.products.filter((p) => !p.archived).length;
    const cats = catalog.categories.filter((c) => c.active && count.get(c.id)).sort((a, b) => a.sort_order - b.sort_order);
    const models = catalog.models.flatMap((m) => {
      const vs = catalog.variants.filter((v) => v.model_id === m.id);
      const mf = catalog.manufacturers.find((x) => x.id === m.manufacturer_id);
      return vs.length && mf ? [{ to: `/motorcycles/${mf.slug}/${m.slug}`, label: `${mf.name} ${m.name}`, electric: vs.some((v) => v.powertrain === 'electric') }] : [];
    });
    return [
      { to: '/shop', label: 'Shop parts', all: 'All parts', cols: [
        { title: 'Shop', links: [
          { to: '/shop', label: 'All parts', note: `${listed} listed` },
          { to: '/shop?stock=1', label: 'In stock now' },
          { to: '/shop?cc=ev', label: 'Electric motorcycle parts' },
          { to: '/categories', label: 'All categories' },
          { to: '/garage', label: 'Parts for my bike' },
        ] },
        ...groupCategories(cats).map((g) => ({ title: g.title, links: g.categories.map((c) => ({ to: `/category/${c.slug}`, label: c.name, note: String(count.get(c.id) ?? 0) })) })),
      ], grid: true },
      { to: '/repairs', label: 'Repairs', all: 'Repairs and servicing', cols: [
        { title: 'What we repair', links: REPAIR_SERVICES.map((r) => ({ to: '/repairs', label: r.title })) },
        { title: 'Booking', links: [{ to: '/repairs#book', label: 'Book a repair' }, { to: '/contact', label: 'Visit the workshop' }] },
      ] },
      { to: '/fleet', label: 'Fleet services', all: 'Fleet services', cols: [
        { title: 'For businesses', links: [{ to: '/fleet', label: 'Fleet servicing and repairs' }, { to: '/fleet', label: 'Parts supply for fleets' }, { to: '/fleet#enquire', label: 'Send a fleet enquiry' }] },
      ] },
      { to: '/motorcycles', label: 'Motorcycles', all: 'All motorcycles', cols: [
        { title: 'Electric', links: models.filter((m) => m.electric) },
        { title: 'Petrol', links: models.filter((m) => !m.electric) },
        { title: 'Your bike', links: [{ to: '/motorcycles', label: 'All motorcycles' }, { to: '/garage', label: 'My garage' }] },
      ] },
      { to: '/about', label: 'About us', all: 'About Zephyr Tai', cols: [
        { title: 'Zephyr Tai', links: [
          { to: '/about', label: 'About us' },
          { to: '/contact', label: 'Contact and directions' },
          { to: '/policies/delivery', label: 'Delivery information' },
          { to: '/policies/returns', label: 'Returns and refunds' },
          { to: '/account', label: 'Track my order' },
        ] },
      ] },
    ];
  }, [catalog]);
}

const Chevron = () => <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;

/** Desktop main menu: each tab opens a drop-down on hover, on click of its arrow, or from the keyboard. */
function MainNav({ menus }: { menus: Menu[] }) {
  const loc = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  const timer = useRef(0);
  const navRef = useRef<HTMLElement>(null);
  const id = useId();
  useEffect(() => setOpen(null), [loc.pathname, loc.search, loc.hash]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!navRef.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  const enter = (to: string) => { window.clearTimeout(timer.current); setOpen(to); };
  const leave = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(null), 160); };
  const isActive = (m: Menu) => m.to === '/shop' ? /^\/(shop|category|categories|parts)(\/|$)/.test(loc.pathname)
    : m.to === '/about' ? /^\/(about|contact|policies)(\/|$)/.test(loc.pathname) : loc.pathname.startsWith(m.to);

  return (
    <nav className="nav" aria-label="Main" ref={navRef}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { const btn = navRef.current?.querySelector<HTMLButtonElement>(`[data-menu="${open}"]`); setOpen(null); btn?.focus(); } }}>
      {menus.map((m, i) => (
        <div key={m.to} className={`nav-item${open === m.to ? ' open' : ''}`} onMouseEnter={() => enter(m.to)} onMouseLeave={leave}>
          <Link to={m.to} className={isActive(m) ? 'active' : undefined}>{m.label}</Link>
          <button type="button" className="nav-caret" data-menu={m.to} aria-expanded={open === m.to} aria-controls={`${id}-${i}`}
            aria-label={`${m.label} menu`} onClick={() => setOpen((o) => (o === m.to ? null : m.to))}><Chevron /></button>
          <div id={`${id}-${i}`} className={`nav-menu${m.grid ? ' nav-menu-grid' : ''}`} hidden={open !== m.to}>
            {m.cols.filter((c) => c.links.length).map((c) => (
              <div key={c.title} className={`nav-col${c.wide ? ' wide' : ''}`}>
                <span className="nav-col-title">{c.title}</span>
                <ul>{c.links.map((l) => <li key={l.to + l.label}><Link to={l.to}>{l.label}{l.note && <small>{l.note}</small>}</Link></li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** Second header row on wide screens: the busiest part categories, one click away. */
function SubNav() {
  const { catalog } = useStore();
  const loc = useLocation();
  const top = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of catalog.products) if (!p.archived) n.set(p.category_id, (n.get(p.category_id) ?? 0) + 1);
    return catalog.categories.filter((c) => c.active && n.get(c.id)).sort((a, b) => n.get(b.id)! - n.get(a.id)!).slice(0, 7);
  }, [catalog]);
  if (!top.length) return null;
  return (
    <nav className="subnav" aria-label="Popular part categories">
      <div className="container subnav-inner">
        {top.map((c) => {
          const here = loc.pathname === `/category/${c.slug}`;
          return <Link key={c.id} to={`/category/${c.slug}`} className={here ? 'active' : undefined} aria-current={here ? 'page' : undefined}>{c.name}</Link>;
        })}
        <Link to="/categories" className="subnav-all">All categories</Link>
      </div>
    </nav>
  );
}

function Header() {
  const { count } = useCart();
  const { activeBike } = useGarage();
  const { catalog, settings } = useStore();
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname, loc.search]);
  // The homepage video has its own menu button while the menu bar is hidden.
  useEffect(() => { const open = () => setMenu(true); window.addEventListener('zt:open-menu', open); return () => window.removeEventListener('zt:open-menu', open); }, []);
  useHeaderScroll();
  const menus = useMenus();

  return (
    <header className="header">
      <div className="container">
        <div className="header-inner">
          <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <Link to="/" className="logo" aria-label="Zephyr Tai home"><img src={LOGO} alt="Zephyr Tai logo: Vision Drives Prosperity" width={60} height={48} /></Link>
          <MainNav menus={menus} />
          <div className="header-search"><SearchBox /></div>
          <div className="header-actions">
            <Link to="/garage" className="btn btn-sm btn-outline header-bike" title="My garage" aria-label={activeBike ? `My garage: ${bikeLabel(activeBike, catalog)}` : 'My garage'}>
              <Icon name="bike" size={18} /> <span className="header-bike-label">{activeBike ? bikeLabel(activeBike, catalog).split(' (')[0] : 'My garage'}</span>
            </Link>
            <a className="icon-btn header-wa" href={waLink(settings.business.whatsapp, waMessages.general())} target="_blank" rel="noopener" aria-label="WhatsApp support"><WhatsAppIcon /></a>
            <Link to={user?.isAdmin ? '/admin' : '/account'} className="icon-btn" aria-label={user ? 'My account' : 'Sign in'}><Icon name="user" /></Link>
            <Link to="/cart" className="icon-btn" aria-label={`Cart, ${count} items`}>
              <Icon name="cart" />
              {count > 0 && <span key={count} className="badge-count bump">{count}</span>}
            </Link>
          </div>
        </div>
        <div className="mobile-search"><SearchBox /></div>
      </div>
      <SubNav />
      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu" side="left"
        footer={<a className="btn btn-wa btn-block" href={waLink(settings.business.whatsapp, waMessages.general())} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Chat on WhatsApp</a>}>
        <Link to="/garage" className="active-bike" style={{ textDecoration: 'none', margin: '10px 0 6px' }}>
          <Icon name="bike" />
          <span><span className="xsmall" style={{ display: 'block', color: '#aebad0' }}>My garage</span><strong>{activeBike ? bikeLabel(activeBike, catalog) : 'Add your motorcycle'}</strong></span>
        </Link>
        <nav className="drawer-nav" aria-label="Mobile">
          <Link to="/">Home</Link>
          {menus.map((m) => (
            <details key={m.to} className="drawer-group">
              <summary>{m.label}<Chevron /></summary>
              <div className="drawer-sub">
                <Link to={m.to}>{m.all}</Link>
                {[...new Map(m.cols.flatMap((c) => c.links).filter((l) => l.to !== m.to).map((l) => [l.to + l.label, l])).values()].map((l) => (
                  <Link key={l.to + l.label} to={l.to}>{l.label}</Link>
                ))}
              </div>
            </details>
          ))}
          <Link to="/account">{user ? 'My account and orders' : 'Sign in / Track order'}</Link>
          {user?.isAdmin && <Link to="/admin">Admin dashboard</Link>}
        </nav>
      </Drawer>
    </header>
  );
}

function Footer() {
  const { settings } = useStore();
  const b = settings.business;
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="footer-logo"><img src={LOGO} alt="Zephyr Tai" width={80} height={64} /></Link>
            <p>Motorcycle spare parts and repairs in Nairobi CBD, with fitment shown on every part.</p>
            <a className="btn btn-wa btn-sm" href={waLink(b.whatsapp, waMessages.general())} target="_blank" rel="noopener"><WhatsAppIcon size={16} /> Chat on WhatsApp</a>
            <SocialLinks icons className="footer-social" />
          </div>
          <div>
            <h4>Shop</h4>
            <ul>
              <li><Link to="/shop">All parts</Link></li>
              <li><Link to="/categories">Categories</Link></li>
              <li><Link to="/motorcycles">Shop by motorcycle</Link></li>
              <li><Link to="/garage">Find parts for my bike</Link></li>
              <li><Link to="/repairs">Repairs and servicing</Link></li>
              <li><Link to="/fleet">Fleet services</Link></li>
            </ul>
          </div>
          <div>
            <h4>Help</h4>
            <ul>
              <li><Link to="/policies/delivery">Delivery and collection</Link></li>
              <li><Link to="/policies/payment">Payment information</Link></li>
              <li><Link to="/policies/returns">Returns and refunds</Link></li>
              <li><Link to="/account">Track my order</Link></li>
              <li><Link to="/about">About us</Link></li>
              <li><Link to="/contact">Contact</Link></li>
            </ul>
          </div>
          <div>
            <h4>Visit or call</h4>
            <ul>
              <li className="footer-line"><Icon name="pin" size={18} /> <MapLink address={b.address} /></li>
              <li className="footer-line"><Icon name="clock" size={18} /> <span>{b.opening_hours}</span></li>
              <li className="footer-line"><Icon name="phone" size={18} /> <a href={telHref(b.phone)}>{displayPhone(b.phone)}</a></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Zephyr Tai</span>
          <span className="footer-legal"><Link to="/policies/privacy">Privacy policy</Link><Link to="/policies/terms">Terms and conditions</Link></span>
        </div>
      </div>
    </footer>
  );
}

function CartToast() {
  const { lastAdded } = useCart();
  const { productById } = useStore();
  const [show, setShow] = useState<string | null>(null);
  useEffect(() => {
    if (!lastAdded) return;
    setShow(lastAdded.productId);
    const t = setTimeout(() => setShow(null), 3200);
    return () => clearTimeout(t);
  }, [lastAdded]);
  const p = show ? productById(show) : null;
  if (!p) return null;
  return (
    <div className="toast" role="status">
      <Icon name="check" size={18} /> <span>Added <b>{p.name}</b></span> <Link to="/cart">View cart</Link>
    </div>
  );
}

export function Layout() {
  const { settings } = useStore();
  const { activeBike } = useGarage();
  const { catalog } = useStore();
  const loc = useLocation();
  const hasSticky = loc.pathname.startsWith('/parts/');
  const isHome = loc.pathname === '/';
  useEffect(() => {
    if (!loc.hash) { window.scrollTo(0, 0); return; }
    const t = window.setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(t);
  }, [loc.pathname, loc.hash]);

  const waMsg = loc.pathname.startsWith('/shop') && new URLSearchParams(loc.search).get('q')
    ? waMessages.search(new URLSearchParams(loc.search).get('q')!)
    : waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined);

  return (
    <div className={[hasSticky && 'has-sticky-bar', isHome && 'is-home'].filter(Boolean).join(' ') || undefined}>
      <a href="#main" className="skip-link">Skip to content</a>
      <Header />
      <main id="main"><div key={loc.pathname} className="page-enter"><Outlet /></div></main>
      <Footer />
      <a className="wa-fab" href={waLink(settings.business.whatsapp, waMsg)} target="_blank" rel="noopener" aria-label="Chat with Zephyr Tai on WhatsApp">
        <WhatsAppIcon size={26} /><span>Need help? Chat with us</span>
      </a>
      <CartToast />
    </div>
  );
}
