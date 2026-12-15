import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { BikeDiagram } from '../components/BikeDiagram';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { PageHead } from '../components/ui';
import { useSeo } from '../lib/seo';
import { variantInfo, variantOrder, variantSpec, variantYears } from '../lib/fitment';
import { waLink, waMessages } from '../lib/whatsapp';
import { categoriesForModel, productsForModel, seo } from '../lib/landing';
import { photoProps } from '../lib/photos';
import { groupCategories } from '../lib/categoryGroups';
import { CategoryTile } from '../components/CategoryTiles';

type Kind = 'all' | 'electric' | 'petrol';

/** Section photos. The Ampersand is a real photo taken at a station; the others are illustrative (PHOTO-CREDITS.md). */
const KIND_PHOTO = {
  electric: { src: '/photos/ampersand-bike-760.webp', srcSet: '/photos/ampersand-bike-380.webp 380w, /photos/ampersand-bike-760.webp 760w', alt: 'Red Ampersand electric motorcycle at a battery swap station' },
  petrol: { ...photoProps('bike-petrol', '(max-width: 800px) 100vw, 40vw') },
};

export function Motorcycles() {
  const { catalog, settings } = useStore();
  const { activeBike, addBike } = useGarage();
  const navigate = useNavigate();
  useSeo({ ...seo.motorcycles(), path: '/motorcycles' });
  const [params, setParams] = useSearchParams();
  const kind = (['electric', 'petrol'].includes(params.get('type') ?? '') ? params.get('type') : 'all') as Kind;
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const setKind = (k: Kind) => setParams(k === 'all' ? {} : { type: k }, { replace: true });

  const mine = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;

  // One row per model: its make, variants, kind, part count and the categories it has parts in.
  const models = useMemo(() => catalog.models.map((m) => {
    const make = catalog.manufacturers.find((x) => x.id === m.manufacturer_id)!;
    const vs = catalog.variants.filter((v) => v.model_id === m.id).sort(variantOrder);
    const electric = vs.some((v) => v.powertrain === 'electric');
    const parts = productsForModel(catalog, m.id).length;
    const cats = categoriesForModel(catalog, m.id).sort((a, b) => b.count - a.count);
    return { m, make, vs, electric, parts, cats, specs: [...new Set(vs.map(variantSpec))] };
  }).filter((x) => x.make && x.vs.length), [catalog]);

  const needle = q.trim().toLowerCase();
  const shown = models.filter((x) =>
    (kind === 'all' || (kind === 'electric') === x.electric) &&
    (!needle || `${x.make.name} ${x.m.name} ${x.specs.join(' ')}`.toLowerCase().includes(needle)));
  const count = (k: Exclude<Kind, 'all'>) => models.filter((x) => (k === 'electric') === x.electric).length;

  const save = (variantId: string, year: number) => {
    addBike({ variant_id: variantId, year, nickname: null, registration: null });
    setSaving(null);
  };

  const groups = (['electric', 'petrol'] as const)
    .map((k) => ({ k, items: shown.filter((x) => (k === 'electric') === x.electric).sort((a, b) => b.parts - a.parts || a.make.sort_order - b.make.sort_order) }))
    .filter((g) => g.items.length);

  return (
    <>
      <PageHead title="Motorcycle models" crumbs={[{ label: 'Home', to: '/' }, { label: 'Motorcycle models' }]}
        sub="Pick your motorcycle to see the parts that fit it." photo={photoProps('hero-ride', '100vw')} />

      <div className="mx-bar">
        <div className="container mx-bar-in">
          <div className="seg" role="radiogroup" aria-label="Motorcycle type">
            {([['all', 'All', models.length], ['electric', 'Electric', count('electric')], ['petrol', 'Petrol', count('petrol')]] as const).map(([k, label, n]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : undefined} onClick={() => setKind(k)}>
                {label} <span className="seg-n">{n}</span>
              </button>
            ))}
          </div>
          <label className="mx-search">
            <Icon name="search" size={18} />
            <span className="sr-only">Search motorcycles</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a make, model or cc, for example Boxer or 150" />
          </label>
        </div>
      </div>

      <div className="container mx-wrap">
        {mine && (
          <div className="mx-mine">
            <span><span className="muted">Your bike</span> <b>{mine.manufacturer.name} {mine.model.name}</b> <span className="muted">{variantSpec(mine.variant)}, {activeBike!.year}</span></span>
            <span className="row" style={{ gap: 10 }}>
              <Link to={`/motorcycles/${mine.manufacturer.slug}/${mine.model.slug}`} className="btn btn-navy btn-sm">Shop parts for it</Link>
              <Link to="/garage" className="btn btn-outline btn-sm">Change bike</Link>
            </span>
          </div>
        )}

        {groups.length === 0 && (
          <div className="empty">
            <h2>No motorcycle matches “{q}”</h2>
            <p>Check the spelling, or ask us on WhatsApp. We may still have parts for it.</p>
            <a className="btn btn-wa" href={waLink(settings.business.whatsapp, `Hello Zephyr Tai, do you have parts for a ${q}?`)} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Ask on WhatsApp</a>
          </div>
        )}

        {groups.map(({ k, items }) => {
          const total = items.reduce((t, x) => t + x.parts, 0);
          return (
            <section key={k} className="mx-group" aria-labelledby={`mx-${k}`}>
              <div className="mx-group-head">
                <div>
                  <h2 id={`mx-${k}`}>{k === 'electric' ? 'Electric motorcycles' : 'Petrol motorcycles'}</h2>
                  <p className="muted">
                    {total > 0 ? `${items.length} model${items.length === 1 ? '' : 's'}, ${total} parts listed.` : `${items.length} models. Parts are still being added to the website.`}
                    {k === 'electric' ? ' Spiro and Ampersand are our speciality.' : ' Ask us on WhatsApp for anything not listed yet.'}
                  </p>
                </div>
                <span className="mx-group-photo"><img {...KIND_PHOTO[k]} sizes="(max-width: 800px) 100vw, 40vw" loading="lazy" /></span>
              </div>

              <div className="mx-grid">
                {items.map((x) => {
                  const to = `/motorcycles/${x.make.slug}/${x.m.slug}`;
                  const isMine = mine?.model.id === x.m.id;
                  const v = x.vs[0];
                  return (
                    <article key={x.m.id} className={`mx-card${x.parts ? '' : ' is-empty'}${isMine ? ' is-mine' : ''}`}>
                      <div className="mx-card-top">
                        <span className="mx-make">{x.make.name}</span>
                        {isMine && <span className="mx-tag">Your bike</span>}
                      </div>
                      <h3><Link to={to} className="mx-link">{x.m.name}</Link></h3>
                      <p className="mx-spec">{x.specs.join(', ')}{v ? `, from ${Math.min(...x.vs.map((y) => y.year_from))}` : ''}</p>

                      {x.parts > 0 ? (
                        <>
                          <p className="mx-count"><b>{x.parts}</b> parts listed</p>
                          <div className="mx-cats">
                            {x.cats.slice(0, 4).map(({ category, count: n }) => (
                              <Link key={category.id} to={`${to}/${category.slug}`} className="chip">{category.name} <span className="muted">{n}</span></Link>
                            ))}
                            {x.cats.length > 4 && <Link to={to} className="chip">+{x.cats.length - 4} more</Link>}
                          </div>
                        </>
                      ) : (
                        <p className="mx-count muted">No parts listed yet. We can still help.</p>
                      )}

                      <div className="mx-actions">
                        {x.parts > 0
                          ? <Link to={to} className="btn btn-navy btn-sm">Shop {x.parts} parts</Link>
                          : <a className="btn btn-wa btn-sm" href={waLink(settings.business.whatsapp, `Hello Zephyr Tai, I need a part for my ${x.make.name} ${x.m.name}. Do you have it?`)} target="_blank" rel="noopener"><WhatsAppIcon size={16} /> Ask on WhatsApp</a>}
                        {!isMine && v && (saving === x.m.id ? (
                          <form className="mx-save" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save(String(f.get('variant')), Number(f.get('year'))); if (x.parts) navigate(`${to}?fit=1`); }}>
                            {x.vs.length > 1 && (
                              <select name="variant" className="select" aria-label="Engine or motor">{x.vs.map((y) => <option key={y.id} value={y.id}>{variantSpec(y)}</option>)}</select>
                            )}
                            {x.vs.length === 1 && <input type="hidden" name="variant" value={v.id} />}
                            <select name="year" className="select" aria-label="Year">{variantYears(v).map((y) => <option key={y}>{y}</option>)}</select>
                            <button className="btn btn-gold btn-sm">Save</button>
                            <button type="button" className="btn-text" onClick={() => setSaving(null)}>Cancel</button>
                          </form>
                        ) : (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setSaving(x.m.id)}>This is my bike</button>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

        <div className="mx-help">
          <div>
            <h2>Don’t see your motorcycle?</h2>
            <p className="muted">Send us the make and model, or a photo of the bike. We will tell you which parts we can get for it.</p>
          </div>
          <a className="btn btn-wa" href={waLink(settings.business.whatsapp, waMessages.photoHelp())} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Send a photo on WhatsApp</a>
        </div>
      </div>
    </>
  );
}

export function Categories() {
  const { catalog } = useStore();
  useSeo({ ...seo.categories(), path: '/categories' });
  const count = (id: string) => catalog.products.filter((p) => p.category_id === id && !p.archived).length;
  const groups = groupCategories(catalog.categories);
  return (
    <>
      <PageHead title="Shop by part" crumbs={[{ label: 'Home', to: '/' }, { label: 'Categories' }]}
        sub="Parts grouped by the part of the bike they belong to." photo={photoProps('repair-workshop', '100vw')} />
      <div className="container cgroups">
        <nav className="cgroup-jump" aria-label="Jump to a group">
          {groups.map((g) => <a key={g.key} href={`#g-${g.key}`} className="chip">{g.title}</a>)}
        </nav>
        {groups.map((g) => (
          <section key={g.key} id={`g-${g.key}`} className="cgroup" aria-labelledby={`g-${g.key}-t`}>
            <div className="cgroup-head">
              <h2 id={`g-${g.key}-t`}>{g.title}</h2>
              {g.blurb && <p className="muted">{g.blurb}</p>}
            </div>
            <div className="ctiles">
              {g.categories.map((c) => <CategoryTile key={c.id} category={c} count={count(c.id)} sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" />)}
            </div>
          </section>
        ))}
        <section className="cat-diagram" aria-labelledby="diagram-title">
          <h2 id="diagram-title" className="cat-list-title">Not sure what the part is called?</h2>
          <p className="muted" style={{ marginTop: -6 }}>Tap where it sits on the motorcycle.</p>
          <BikeDiagram compact />
        </section>
      </div>
    </>
  );
}
