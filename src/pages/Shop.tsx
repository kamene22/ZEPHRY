import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { ProductCard } from '../components/ProductCard';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Drawer, LoadingGrid, PageHead } from '../components/ui';
import { categoryPhotoProps } from '../lib/photos';
import { bikeLabel, compatibilityFor, matchingVariantIds } from '../lib/fitment';
import { buildIndex, score } from '../lib/search';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';
import { categoriesForModel, seo } from '../lib/landing';
import type { Product } from '../types';

type Sort = 'relevance' | 'price-asc' | 'price-desc' | 'newest' | 'featured';
const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : []);

export default function Shop() {
  const { catalog, settings, loading } = useStore();
  const { activeBike } = useGarage();
  const params = useParams();
  const [sp, setSp] = useSearchParams();
  const [drawer, setDrawer] = useState(false);

  // Route presets: /category/:slug and /motorcycles/:mf/:model
  const routeCat = params.category ? catalog.categories.find((c) => c.slug === params.category) : undefined;
  const routeMf = params.mf ? catalog.manufacturers.find((m) => m.slug === params.mf) : undefined;
  const routeModel = params.model && routeMf ? catalog.models.find((m) => m.manufacturer_id === routeMf.id && m.slug === params.model) : undefined;

  const q = sp.get('q') ?? '';
  const f = {
    cats: routeCat ? [routeCat.id] : list(sp.get('cat')),
    subs: list(sp.get('sub')),
    brands: list(sp.get('brand')),
    cls: list(sp.get('cls')),
    mf: routeMf?.id ?? sp.get('mf') ?? '',
    model: routeModel?.id ?? sp.get('model') ?? '',
    cc: sp.get('cc') === 'ev' ? ('ev' as const) : Number(sp.get('cc')) || undefined,
    year: Number(sp.get('year')) || undefined,
    min: Number(sp.get('min')) || undefined,
    max: Number(sp.get('max')) || undefined,
    inStock: sp.get('stock') === '1',
    fit: sp.get('fit') === '1' && !!activeBike,
  };
  const sort = (sp.get('sort') as Sort) || (q ? 'relevance' : 'featured');

  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v === null || v === '') n.delete(k); else n.set(k, v);
    setSp(n, { replace: true });
  };
  const toggle = (k: string, id: string) => {
    const cur = list(sp.get(k));
    set(k, (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]).join(','));
  };

  const index = useMemo(() => buildIndex(catalog), [catalog]);
  const bikeVariants = useMemo(() => matchingVariantIds(catalog, { manufacturerId: f.mf, modelId: f.model, cc: f.cc, year: f.year }), [catalog, f.mf, f.model, f.cc, f.year]);

  // Base set: search + motorcycle. Facet filters are applied on top so counts stay meaningful.
  const base = useMemo(() => {
    let ps: { p: Product; s: number }[] = catalog.products.map((p) => ({ p, s: q ? score(p, q, index) : 1 }));
    if (q) ps = ps.filter((x) => x.s > 0);
    if (bikeVariants) ps = ps.filter(({ p }) => p.fitments.some((x) => x.status !== 'incompatible' && bikeVariants.has(x.variant_id)));
    if (f.fit) ps = ps.filter(({ p }) => { const c = compatibilityFor(p, activeBike, catalog.variants); return c === 'confirmed' || c === 'possible'; });
    return ps;
  }, [catalog, q, index, bikeVariants, f.fit, activeBike]);

  const results = useMemo(() => {
    const r = base.filter(({ p }) =>
      (!f.cats.length || f.cats.includes(p.category_id)) &&
      (!f.subs.length || (p.subcategory_id && f.subs.includes(p.subcategory_id))) &&
      (!f.brands.length || (p.brand_id && f.brands.includes(p.brand_id))) &&
      (!f.cls.length || f.cls.includes(p.classification)) &&
      (!f.min || p.price >= f.min) && (!f.max || p.price <= f.max) &&
      (!f.inStock || p.stock > 0));
    const cmp: Record<Sort, (a: typeof r[0], b: typeof r[0]) => number> = {
      relevance: (a, b) => b.s - a.s || Number(b.p.stock > 0) - Number(a.p.stock > 0),
      'price-asc': (a, b) => a.p.price - b.p.price,
      'price-desc': (a, b) => b.p.price - a.p.price,
      newest: (a, b) => b.p.created_at.localeCompare(a.p.created_at),
      featured: (a, b) => Number(b.p.featured) - Number(a.p.featured) || Number(b.p.stock > 0) - Number(a.p.stock > 0) || a.p.name.localeCompare(b.p.name),
    };
    return [...r].sort(cmp[sort]).map((x) => x.p);
  }, [base, f.cats, f.subs, f.brands, f.cls, f.min, f.max, f.inStock, sort]);

  const bikeName = routeModel ? `${routeMf!.name} ${routeModel.name}` : '';
  const title = routeModel && routeCat ? `${routeCat.name} for ${bikeName}` : routeModel ? `${bikeName} spare parts` : routeCat ? routeCat.name : q ? `Results for “${q}”` : 'Shop motorcycle parts';
  const modelCats = useMemo(() => (routeModel ? categoriesForModel(catalog, routeModel.id) : []), [catalog, routeModel]);
  useSeo({
    ...(routeModel && routeCat ? seo.modelCategory(routeMf!, routeModel, routeCat)
      : routeModel ? seo.model(routeMf!, routeModel)
      : routeCat ? seo.category(routeCat) : seo.shop()),
    path: q ? undefined : routeModel ? `/motorcycles/${routeMf!.slug}/${routeModel.slug}${routeCat ? `/${routeCat.slug}` : ''}` : routeCat ? `/category/${routeCat.slug}` : '/shop',
    noindex: !!q,
    skip: loading && !!(params.category || params.model),
  });

  const filtersActive = f.subs.length + f.brands.length + f.cls.length + (params.category ? 0 : f.cats.length) + (f.min || f.max ? 1 : 0) + (f.inStock ? 1 : 0) + (!params.mf && (f.mf || f.cc || f.year) ? 1 : 0);
  const clearAll = () => { const n = new URLSearchParams(); if (q) n.set('q', q); setSp(n, { replace: true }); };

  const count = (pred: (p: Product) => boolean) => base.filter(({ p }) => pred(p)).length;

  const Filters = (
    <div>
      {activeBike && (
        <div className="filter-group">
          <h4>My motorcycle</h4>
          <label className="check"><input type="checkbox" checked={f.fit} onChange={(e) => set('fit', e.target.checked ? '1' : null)} />
            <span>Only parts for <b>{bikeLabel(activeBike, catalog)}</b></span></label>
          <Link to="/garage" className="xsmall">Change motorcycle</Link>
        </div>
      )}
      {!routeMf && (
        <div className="filter-group">
          <h4>Motorcycle</h4>
          <div className="stack">
            <select className="select" aria-label="Manufacturer" value={f.mf} onChange={(e) => { const n = new URLSearchParams(sp); ['mf', 'model', 'cc', 'year'].forEach((k) => n.delete(k)); if (e.target.value) n.set('mf', e.target.value); setSp(n, { replace: true }); }}>
              <option value="">Any manufacturer</option>
              {catalog.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select className="select" aria-label="Model" value={f.model} disabled={!f.mf} onChange={(e) => set('model', e.target.value)}>
              <option value="">Any model</option>
              {catalog.models.filter((m) => m.manufacturer_id === f.mf).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <div className="grid-2" style={{ gap: 10 }}>
              <select className="select" aria-label="Engine or motor" value={f.cc ?? ''} onChange={(e) => set('cc', e.target.value)}>
                <option value="">Any engine</option>
                {catalog.variants.some((v) => v.powertrain === 'electric' && (!f.model || v.model_id === f.model)) && <option value="ev">Electric</option>}
                {[...new Set(catalog.variants.filter((v) => v.powertrain !== 'electric' && (!f.model || v.model_id === f.model)).map((v) => v.engine_cc as number))].sort((a, b) => a - b).map((c) => <option key={c} value={c}>{c}cc</option>)}
              </select>
              <input className="input" type="number" inputMode="numeric" placeholder="Year" aria-label="Year" value={f.year ?? ''} onChange={(e) => set('year', e.target.value)} min={1990} max={2100} />
            </div>
          </div>
        </div>
      )}
      {!routeCat && (
        <div className="filter-group">
          <h4>Category</h4>
          {catalog.categories.filter((c) => c.active).map((c) => {
            const n = count((p) => p.category_id === c.id);
            return n ? <label key={c.id} className="check"><input type="checkbox" checked={f.cats.includes(c.id)} onChange={() => toggle('cat', c.id)} /><span>{c.name}</span><span className="count">{n}</span></label> : null;
          })}
        </div>
      )}
      {catalog.subcategories.some((s) => !f.cats.length || f.cats.includes(s.category_id)) && (
        <div className="filter-group">
          <h4>Subcategory</h4>
          {catalog.subcategories.filter((s) => !f.cats.length || f.cats.includes(s.category_id)).map((s) => {
            const n = count((p) => p.subcategory_id === s.id);
            return n ? <label key={s.id} className="check"><input type="checkbox" checked={f.subs.includes(s.id)} onChange={() => toggle('sub', s.id)} /><span>{s.name}</span><span className="count">{n}</span></label> : null;
          })}
        </div>
      )}
      {catalog.brands.some((b) => count((p) => p.brand_id === b.id)) && (
        <div className="filter-group">
          <h4>Brand</h4>
          {catalog.brands.map((b) => {
            const n = count((p) => p.brand_id === b.id);
            return n ? <label key={b.id} className="check"><input type="checkbox" checked={f.brands.includes(b.id)} onChange={() => toggle('brand', b.id)} /><span>{b.name}</span><span className="count">{n}</span></label> : null;
          })}
        </div>
      )}
      {catalog.products.some((p) => p.classification !== 'unspecified') && (
        <div className="filter-group">
          <h4>Part type</h4>
          {(['oem', 'aftermarket'] as const).map((c) => (
            <label key={c} className="check"><input type="checkbox" checked={f.cls.includes(c)} onChange={() => toggle('cls', c)} /><span>{c === 'oem' ? 'OEM / Genuine' : 'Aftermarket'}</span><span className="count">{count((p) => p.classification === c)}</span></label>
          ))}
        </div>
      )}
      <div className="filter-group">
        <h4>Price (KSh)</h4>
        <div className="grid-2" style={{ gap: 10, gridTemplateColumns: '1fr 1fr' }}>
          <input className="input" type="number" inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={f.min ?? ''} onChange={(e) => set('min', e.target.value)} />
          <input className="input" type="number" inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={f.max ?? ''} onChange={(e) => set('max', e.target.value)} />
        </div>
      </div>
      <div className="filter-group">
        <h4>Availability</h4>
        <label className="check"><input type="checkbox" checked={f.inStock} onChange={(e) => set('stock', e.target.checked ? '1' : null)} /><span>In stock only</span><span className="count">{count((p) => p.stock > 0)}</span></label>
      </div>
      {filtersActive > 0 && <button className="btn-text" onClick={clearAll} style={{ marginTop: 14 }}>Clear all filters</button>}
    </div>
  );

  const crumbs: { label: string; to?: string }[] = [{ label: 'Home', to: '/' }, { label: 'Shop', to: routeCat || routeModel ? '/shop' : undefined }];
  if (routeModel) {
    crumbs.push({ label: bikeName, to: routeCat ? `/motorcycles/${routeMf!.slug}/${routeModel.slug}` : undefined });
    if (routeCat) crumbs.push({ label: routeCat.name });
  } else if (routeCat) crumbs.push({ label: routeCat.name });

  const notFound = (params.category && !routeCat && !loading) || (params.mf && !routeModel && !loading);
  if (notFound) return <PageHead title="Not found" sub="This category or motorcycle isn't in our catalogue." crumbs={[{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }]} />;

  return (
    <>
      <PageHead title={title} crumbs={crumbs.map((c, i) => (i === crumbs.length - 1 ? { label: c.label } : c))}
        photo={routeCat ? categoryPhotoProps(routeCat.slug, routeCat.name, '45vw') : null}
        sub={routeModel
          ? `${routeCat ? `${routeCat.name} with` : 'Parts with'} fitment records for the ${bikeName}. Always check the fitment status on each product for your engine size and year.`
          : routeCat?.description ?? 'Search by part name, SKU, OEM number, motorcycle or category.'} />
      {routeModel && modelCats.length > 0 && (
        <nav className="container model-cats" aria-label={`${bikeName} parts by category`}>
          <span className="xsmall muted">{bikeName} parts by category:</span>
          <div className="chips">
            <Link to={`/motorcycles/${routeMf!.slug}/${routeModel.slug}`} className={`chip${routeCat ? '' : ' active'}`} aria-current={routeCat ? undefined : 'page'}>All parts</Link>
            {modelCats.map(({ category: c, count: n }) => (
              <Link key={c.id} to={`/motorcycles/${routeMf!.slug}/${routeModel.slug}/${c.slug}`} className={`chip${routeCat?.id === c.id ? ' active' : ''}`}
                aria-current={routeCat?.id === c.id ? 'page' : undefined}>{c.name} <span className="muted">({n})</span></Link>
            ))}
          </div>
        </nav>
      )}
      <div className="container shop">
        <aside className="filters" aria-label="Filters">{Filters}</aside>
        <div>
          {f.fit && activeBike && (
            <div className="active-bike" style={{ marginBottom: 16 }}>
              <Icon name="bike" /> <span>Showing parts for <strong>{bikeLabel(activeBike, catalog)}</strong></span>
              <button className="btn-text" style={{ marginLeft: 'auto' }} onClick={() => set('fit', null)}>Show all parts</button>
            </div>
          )}
          <div className="shop-toolbar">
            <span className="result-count" aria-live="polite">{loading ? 'Loading…' : `${results.length} part${results.length === 1 ? '' : 's'}`}</span>
            <button className="btn btn-outline btn-sm filter-btn" onClick={() => setDrawer(true)}><Icon name="filter" size={18} /> Filters{filtersActive ? ` (${filtersActive})` : ''}</button>
            <label className="sr-only" htmlFor="sort">Sort by</label>
            <select id="sort" className="select" value={sort} onChange={(e) => set('sort', e.target.value)}>
              <option value="relevance">Relevance</option>
              <option value="featured">Featured</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="newest">Newest</option>
            </select>
          </div>
          {loading ? <LoadingGrid /> : results.length ? (
            <div className="product-grid">{results.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          ) : (
            <div className="empty">
              <Icon name="camera" size={40} strokeWidth={1.3} />
              <h3>{q ? `No parts found for “${q}”` : 'No parts match these filters'}</h3>
              <p>Can't find your part? Send us a photo and our team will help identify it.</p>
              <div className="row" style={{ justifyContent: 'center' }}>
                <a className="btn btn-wa" target="_blank" rel="noopener" href={waLink(settings.business.whatsapp, q ? waMessages.search(q) : waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined))}><WhatsAppIcon size={18} /> Send a photo on WhatsApp</a>
                {filtersActive > 0 && <button className="btn btn-outline" onClick={clearAll}>Clear filters</button>}
              </div>
            </div>
          )}
          {!loading && results.length > 0 && (
            <div className="help-box" style={{ marginTop: 32 }}>
              <span style={{ color: '#1c8a4c' }}><WhatsAppIcon size={26} /></span>
              <div>
                <p><b>Can't find your part?</b> Send us a photo and our team will help identify it.</p>
                <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(settings.business.whatsapp, q ? waMessages.search(q) : waMessages.photoHelp())}>Chat on WhatsApp</a>
              </div>
            </div>
          )}
        </div>
      </div>
      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Filters" sheet
        footer={<><button className="btn btn-outline" onClick={clearAll}>Clear</button><button className="btn btn-navy btn-block" onClick={() => setDrawer(false)}>Show {results.length} parts</button></>}>
        {Filters}
      </Drawer>
    </>
  );
}
