import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useStore } from '../../state/store';
import { useAdmin } from './Admin';
import { useSaver } from './AdminBikes';
import { Icon } from '../../components/Icon';
import { slugify } from '../../lib/format';
import type { BusinessSettings, CollectionLocation, DeliveryZone, Testimonial } from '../../types';
import { socialUrl } from '../../lib/social';

const FIELDS: [keyof BusinessSettings, string, 'text' | 'area'][] = [
  ['business_name', 'Business name', 'text'], ['tagline', 'Tagline', 'text'], ['address', 'Address', 'area'],
  ['phone', 'Phone number', 'text'], ['whatsapp', 'WhatsApp number (e.g. 2547XXXXXXXX)', 'text'], ['email', 'Email', 'text'],
  ['opening_hours', 'Opening hours', 'text'], ['about', 'About text', 'area'], ['delivery_info', 'Delivery information', 'area'], ['returns_policy', 'Returns & refund policy', 'area'],
  ['instagram', 'Instagram page link (leave empty to hide)', 'text'], ['facebook', 'Facebook page link (leave empty to hide)', 'text'],
];

function Business() {
  const { settings } = useStore();
  const { run, err } = useSaver();
  const [b, setB] = useState<BusinessSettings>(settings.business);
  const [saved, setSaved] = useState(false);
  useEffect(() => setB(settings.business), [settings.business]);
  return (
    <section className="panel">
      <h2>Business information</h2>
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        // Editing a placeholder field marks it as confirmed.
        const placeholders = b.placeholders.filter((k) => b[k as keyof BusinessSettings] === settings.business[k as keyof BusinessSettings]);
        if (await run(() => api.admin.saveBusinessSettings({ ...b, placeholders }))) { setSaved(true); setTimeout(() => setSaved(false), 2500); }
      }}>
        {FIELDS.map(([k, label, type]) => (
          <div className="field" key={k}>
            <label>{label}{b.placeholders.includes(k) && <span className="tbc">Placeholder, to confirm</span>}</label>
            {type === 'area'
              ? <textarea className="textarea" style={{ minHeight: 72 }} value={String(b[k])} onChange={(e) => setB({ ...b, [k]: e.target.value })} />
              : <input className="input" value={k === 'instagram' || k === 'facebook' ? socialUrl(b, k) : String(b[k] ?? '')} onChange={(e) => setB({ ...b, [k]: e.target.value })} />}
          </div>
        ))}
        <div className="row"><button className="btn btn-navy">Save business information</button>{saved && <span className="tag tag-ok">Saved</span>}</div>
      </form>
    </section>
  );
}

function ListEditor<T extends { id: string }>({ title, table, rows, blank, cols, hint }: {
  title: string; table: 'collection_locations' | 'delivery_locations' | 'testimonials'; rows: T[]; blank: Omit<T, 'id'>;
  cols: { key: keyof T; label: string; type?: 'number' | 'bool' | 'area' }[]; hint?: string;
}) {
  const { run, del, err } = useSaver();
  const [draft, setDraft] = useState<Record<string, Partial<T>>>({});
  const val = (r: T, k: keyof T) => (draft[r.id]?.[k] ?? r[k]) as unknown;
  const input = (key: string, k: keyof T, v: unknown, type: string | undefined, on: (v: unknown) => void) =>
    type === 'bool' ? <input type="checkbox" checked={!!v} onChange={(e) => on(e.target.checked)} />
      : type === 'area' ? <textarea className="textarea" style={{ minHeight: 60 }} value={String(v ?? '')} onChange={(e) => on(e.target.value)} />
      : <input key={key} className="input" type={type === 'number' ? 'number' : 'text'} value={String(v ?? '')} onChange={(e) => on(type === 'number' ? Number(e.target.value) : e.target.value)} aria-label={String(k)} />;
  const [nw, setNw] = useState<Omit<T, 'id'>>(blank);

  return (
    <section className="panel">
      <h2>{title}</h2>
      {hint && <p className="small muted">{hint}</p>}
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="table-wrap"><table className="table">
        <thead><tr>{cols.map((c) => <th key={String(c.key)}>{c.label}</th>)}<th></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {cols.map((c) => <td key={String(c.key)}>{input(r.id + String(c.key), c.key, val(r, c.key), c.type, (v) => setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], [c.key]: v } })))}</td>)}
              <td style={{ whiteSpace: 'nowrap' }}>
                {draft[r.id] && <button className="btn btn-navy btn-sm" onClick={async () => { if (await run(() => api.admin.upsert(table, { ...r, ...draft[r.id] }))) setDraft((d) => { const n = { ...d }; delete n[r.id]; return n; }); }}>Save</button>}
                <button className="icon-btn" aria-label="Delete" onClick={() => del(table, r.id, 'this row')}><Icon name="trash" size={16} /></button>
              </td>
            </tr>
          ))}
          <tr>
            {cols.map((c) => <td key={String(c.key)}>{input('new' + String(c.key), c.key, (nw as Record<string, unknown>)[c.key as string], c.type, (v) => setNw({ ...nw, [c.key]: v }))}</td>)}
            <td><button className="btn btn-outline btn-sm" onClick={async () => { if (await run(() => api.admin.upsert(table, nw as unknown as T))) setNw(blank); }}>Add</button></td>
          </tr>
        </tbody>
      </table></div>
    </section>
  );
}

function Taxonomy() {
  const { catalog } = useAdmin();
  const { run, del, err } = useSaver();
  const [cat, setCat] = useState('');
  const [sub, setSub] = useState({ category_id: '', name: '' });
  const [brand, setBrand] = useState('');
  return (
    <section className="panel">
      <h2>Categories &amp; brands</h2>
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <p className="small muted">Inactive categories are hidden from the shop. Categories with no products show as “Coming soon”.</p>
      <table className="table"><tbody>
        {catalog.categories.map((c) => (
          <tr key={c.id}>
            <td className="small"><b>{c.name}</b><div className="xsmall muted">{catalog.subcategories.filter((s) => s.category_id === c.id).map((s) => s.name).join(', ') || 'No subcategories'}</div></td>
            <td><label className="check xsmall"><input type="checkbox" checked={c.active} onChange={(e) => run(() => api.admin.upsert('product_categories', { ...c, active: e.target.checked }))} /> Active</label></td>
            <td className="num"><button className="icon-btn" aria-label="Delete category" onClick={() => del('product_categories', c.id, c.name)}><Icon name="trash" size={16} /></button></td>
          </tr>
        ))}
      </tbody></table>
      <div className="grid-2" style={{ marginTop: 14 }}>
        <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={async (e) => { e.preventDefault(); if (cat.trim() && await run(() => api.admin.upsert('product_categories', { name: cat.trim(), slug: slugify(cat), icon: 'box', description: null, sort_order: catalog.categories.length + 1, active: true }))) setCat(''); }}>
          <input className="input" placeholder="New category" value={cat} onChange={(e) => setCat(e.target.value)} /><button className="btn btn-outline btn-sm">Add</button>
        </form>
        <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={async (e) => { e.preventDefault(); if (sub.category_id && sub.name.trim() && await run(() => api.admin.upsert('product_subcategories', { ...sub, slug: slugify(sub.name) }))) setSub({ ...sub, name: '' }); }}>
          <select className="select" value={sub.category_id} onChange={(e) => setSub({ ...sub, category_id: e.target.value })}><option value="">Category…</option>{catalog.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input className="input" placeholder="Subcategory" value={sub.name} onChange={(e) => setSub({ ...sub, name: e.target.value })} /><button className="btn btn-outline btn-sm">Add</button>
        </form>
      </div>
      <h3 style={{ marginTop: 20 }}>Brands</h3>
      <div className="chips" style={{ marginBottom: 10 }}>{catalog.brands.map((b) => <span key={b.id} className="chip">{b.name} <button className="btn-text x" aria-label={`Delete ${b.name}`} onClick={() => del('brands', b.id, b.name)}>×</button></span>)}</div>
      <form className="row" style={{ flexWrap: 'nowrap', maxWidth: 420 }} onSubmit={async (e) => { e.preventDefault(); if (brand.trim() && await run(() => api.admin.upsert('brands', { name: brand.trim(), slug: slugify(brand) }))) setBrand(''); }}>
        <input className="input" placeholder="New brand" value={brand} onChange={(e) => setBrand(e.target.value)} /><button className="btn btn-outline btn-sm">Add brand</button>
      </form>
    </section>
  );
}

export default function AdminSettings() {
  const { settings } = useStore();
  const [testimonials, setTestimonials] = useState<Testimonial[]>(settings.testimonials);
  useEffect(() => setTestimonials(settings.testimonials), [settings.testimonials]);
  return (
    <>
      <h1>Settings</h1>
      <div className="stack" style={{ gap: 20 }}>
        <Business />
        <ListEditor<CollectionLocation> title="Collection locations" table="collection_locations" rows={settings.collectionLocations}
          blank={{ name: '', address: '', instructions: '', hours: '', active: true }}
          cols={[{ key: 'name', label: 'Name' }, { key: 'address', label: 'Address', type: 'area' }, { key: 'hours', label: 'Hours' }, { key: 'instructions', label: 'Instructions', type: 'area' }, { key: 'active', label: 'Active', type: 'bool' }]} />
        <ListEditor<DeliveryZone> title="Delivery areas & fees" table="delivery_locations" rows={settings.deliveryZones}
          hint="Fees shown at checkout and charged with the order. Current amounts are placeholders until you confirm them."
          blank={{ county: '', area: '', fee: 0, notes: null, active: true }}
          cols={[{ key: 'county', label: 'County' }, { key: 'area', label: 'Town / area' }, { key: 'fee', label: 'Fee (KSh)', type: 'number' }, { key: 'notes', label: 'Notes' }, { key: 'active', label: 'Active', type: 'bool' }]} />
        <ListEditor<Testimonial> title="Customer testimonials" table="testimonials" rows={testimonials}
          hint="Only add real customer feedback, with the customer's permission. Published testimonials appear on the homepage."
          blank={{ quote: '', author: '', context: null, published: false }}
          cols={[{ key: 'quote', label: 'Quote', type: 'area' }, { key: 'author', label: 'Name' }, { key: 'context', label: 'e.g. Boda rider, Thika' }, { key: 'published', label: 'Published', type: 'bool' }]} />
        <Taxonomy />
        <section className="panel">
          <h2>Payments (M-Pesa)</h2>
          <p className="small">Mode: <b>{settings.paymentMode === 'demo' ? 'Demo (simulated, no Daraja connection)' : settings.paymentMode === 'sandbox' ? 'Daraja sandbox (test)' : 'Production'}</b></p>
          <p className="small muted">For security, Daraja credentials (consumer key/secret, passkey, shortcode) are stored only as server-side secrets in Supabase and can't be viewed or edited here. See DEPLOYMENT.md for how to set them and switch from sandbox to production.</p>
          {api.mode === 'demo' && api.admin.resetDemo && (
            <button className="btn btn-outline btn-sm" onClick={async () => { if (confirm('Reset all demo data in this browser (products, orders, settings)?')) { await api.admin.resetDemo!(); location.reload(); } }}>Reset demo data</button>
          )}
        </section>
      </div>
    </>
  );
}
