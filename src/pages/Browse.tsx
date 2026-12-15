import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import { BikeDiagram } from '../components/BikeDiagram';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/ui';
import { useSeo } from '../lib/seo';
import { variantOrder, variantSpec } from '../lib/fitment';
import { seo } from '../lib/landing';
import { categoryPhotoProps } from '../lib/photos';

export function Motorcycles() {
  const { catalog } = useStore();
  useSeo({ ...seo.motorcycles(), path: '/motorcycles' });
  const mfs = catalog.manufacturers.filter((m) => catalog.models.some((md) => md.manufacturer_id === m.id));
  return (
    <>
      <PageHead title="Motorcycle models" crumbs={[{ label: 'Home', to: '/' }, { label: 'Motorcycle models' }]}
        sub="Choose your motorcycle to see parts with fitment records for it." />
      <div className="container" style={{ padding: '36px 20px 72px' }}>
        <div className="garage-list" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {mfs.map((mf) => (
            <section key={mf.id} className="panel">
              <h2 style={{ fontSize: '1.3rem' }}>{mf.name}</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {catalog.models.filter((m) => m.manufacturer_id === mf.id).map((m) => {
                  const vs = catalog.variants.filter((v) => v.model_id === m.id);
                  const n = catalog.products.filter((p) => p.fitments.some((f) => f.status !== 'incompatible' && vs.some((v) => v.id === f.variant_id))).length;
                  return (
                    <li key={m.id} style={{ borderTop: '1px solid var(--grey-200)' }}>
                      <Link to={`/motorcycles/${mf.slug}/${m.slug}`} className="spread" style={{ padding: '12px 0', textDecoration: 'none' }}>
                        <span><b>{m.name}</b> <span className="small muted">{[...new Set([...vs].sort(variantOrder).map(variantSpec))].join(', ')}</span></span>
                        <span className="small muted">{n} part{n === 1 ? '' : 's'}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

export function Categories() {
  const { catalog } = useStore();
  useSeo({ ...seo.categories(), path: '/categories' });
  return (
    <>
      <PageHead title="Categories" crumbs={[{ label: 'Home', to: '/' }, { label: 'Categories' }]} sub="Browse parts by system." />
      <div className="container" style={{ padding: '36px 20px 72px' }}>
        <section className="cat-diagram" aria-label="Find a category by tapping the motorcycle"><BikeDiagram compact /></section>
        <h2 className="cat-list-title">All categories</h2>
        <div className="cat-cards">
          {catalog.categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order).map((c) => {
            const n = catalog.products.filter((p) => p.category_id === c.id && !p.archived).length;
            const photo = categoryPhotoProps(c.slug, c.name, '(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw');
            return (
              <Link key={c.id} to={`/category/${c.slug}`} className="cat-card">
                <span className="cat-card-photo">
                  {photo ? <img {...photo} loading="lazy" /> : <Icon name={c.icon} size={40} strokeWidth={1.2} />}
                </span>
                <span className="cat-card-body">
                  <span className="cat-card-icon"><Icon name={c.icon} size={20} /></span>
                  <h3>{c.name}</h3>
                  {c.description && <p>{c.description}</p>}
                  <span className="cat-card-count">{n ? `${n} part${n === 1 ? '' : 's'}` : 'Coming soon'}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </>
  );
}
