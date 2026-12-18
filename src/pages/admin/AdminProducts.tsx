import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ProductInput } from '../../lib/api';
import { useAdmin } from './Admin';
import { Modal, Spinner } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { formatKsh, slugify, uid } from '../../lib/format';
import { variantSpec, yearRange } from '../../lib/fitment';
import type { Fitment, FitmentStatus, Product, ProductImage, RelationKind } from '../../types';

const blank = (categoryId: string): ProductInput => ({
  slug: '', sku: '', name: '', brand_id: null, category_id: categoryId, subcategory_id: null, classification: 'aftermarket',
  oem_number: null, part_number: null, description: '', price: 0, warranty: null, featured: false, archived: false,
  fitment_complete: false, images: [], specs: [], fitments: [], relations: [], low_stock_threshold: 3, initial_stock: 0,
});

function ProductEditor({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { catalog, refresh } = useAdmin();
  const [p, setP] = useState<ProductInput>(() => (product ? { ...product } : blank(catalog.categories[0]?.id ?? '')));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [relPick, setRelPick] = useState('');
  const [relKind, setRelKind] = useState<RelationKind>('similar');
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setP((x) => ({ ...x, [k]: v }));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true); setErr(null);
    try {
      const imgs: ProductImage[] = [];
      for (const f of Array.from(files)) {
        if (!f.type.startsWith('image/')) continue;
        imgs.push({ id: uid(), url: await api.admin.uploadImage(f), alt: p.name, sort_order: p.images.length + imgs.length });
      }
      set('images', [...p.images, ...imgs]);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Upload failed'); } finally { setUploading(false); }
  };

  const save = async () => {
    setErr(null);
    if (!p.name.trim() || !p.sku.trim()) return setErr('Name and SKU are required.');
    if (!(p.price > 0)) return setErr('Enter a price greater than zero.');
    if (!p.category_id) return setErr('Choose a category.');
    setBusy(true);
    try { await api.admin.saveProduct({ ...p, images: p.images.map((im, i) => ({ ...im, alt: im.alt || p.name, sort_order: i })) }); await refresh(); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title={product ? `Edit ${product.sku}` : 'Add product'} onClose={onClose}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn btn-navy" onClick={save} disabled={busy || uploading}>{busy ? <Spinner small /> : 'Save product'}</button></>}>
      {err && <div className="form-error" style={{ marginBottom: 14 }}>{err}</div>}
      {product?.is_demo && <p className="notice warn small">Demo product. Replace its details with real data, or archive it.</p>}
      <div className="stack">
        <div className="field"><label>Product name</label><input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} /></div>
        <div className="grid-2">
          <div className="field"><label>SKU</label><input className="input" value={p.sku} onChange={(e) => set('sku', e.target.value.toUpperCase())} /></div>
          <div className="field"><label>Price (KSh)</label><input className="input" type="number" min={1} value={p.price || ''} onChange={(e) => set('price', Math.round(Number(e.target.value)))} /></div>
          <div className="field"><label>Part number</label><input className="input" value={p.part_number ?? ''} onChange={(e) => set('part_number', e.target.value || null)} /></div>
          <div className="field"><label>OEM reference number</label><input className="input" value={p.oem_number ?? ''} onChange={(e) => set('oem_number', e.target.value || null)} /></div>
          <div className="field"><label>Category</label>
            <select className="select" value={p.category_id} onChange={(e) => { set('category_id', e.target.value); set('subcategory_id', null); }}>
              {catalog.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div className="field"><label>Subcategory</label>
            <select className="select" value={p.subcategory_id ?? ''} onChange={(e) => set('subcategory_id', e.target.value || null)}>
              <option value="">None</option>
              {catalog.subcategories.filter((s) => s.category_id === p.category_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div className="field"><label>Brand</label>
            <select className="select" value={p.brand_id ?? ''} onChange={(e) => set('brand_id', e.target.value || null)}>
              <option value="">None</option>
              {catalog.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select><span className="hint">Add brands in Settings.</span></div>
          <div className="field"><label>Classification</label>
            <select className="select" value={p.classification} onChange={(e) => set('classification', e.target.value as ProductInput['classification'])}>
              <option value="unspecified">Not specified</option><option value="aftermarket">Aftermarket</option><option value="oem">OEM / Genuine</option>
            </select></div>
        </div>
        <div className="field"><label>Description</label><textarea className="textarea" value={p.description} onChange={(e) => set('description', e.target.value)} /></div>
        <div className="grid-2">
          <div className="field"><label>Warranty <span className="muted">(only if confirmed)</span></label><input className="input" value={p.warranty ?? ''} onChange={(e) => set('warranty', e.target.value || null)} /></div>
          <div className="field"><label>URL slug</label><input className="input" value={p.slug} placeholder={slugify(`${p.name}-${p.sku}`)} onChange={(e) => set('slug', slugify(e.target.value))} /></div>
          {!product && <div className="field"><label>Opening stock</label><input className="input" type="number" min={0} value={p.initial_stock ?? 0} onChange={(e) => set('initial_stock', Math.max(0, Math.floor(Number(e.target.value))))} /></div>}
          <div className="field"><label>Low-stock alert at</label><input className="input" type="number" min={0} value={p.low_stock_threshold} onChange={(e) => set('low_stock_threshold', Math.max(0, Math.floor(Number(e.target.value))))} /></div>
        </div>
        <div className="grid-2">
          <div className="field"><label>Fitting price (KSh) <span className="muted">(labour to fit one at our workshop; blank = not offered online)</span></label>
            <input className="input" type="number" min={0} value={p.fitting_price ?? ''} onChange={(e) => set('fitting_price', Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : null)} /></div>
        </div>
        <label className="check"><input type="checkbox" checked={p.featured} onChange={(e) => set('featured', e.target.checked)} /> Show on the homepage under "Picked by our team"</label>

        <div>
          <div className="label" style={{ marginBottom: 8 }}>Images</div>
          <div className="img-edit">
            {p.images.map((im, i) => (
              <div className="im" key={im.id}>
                <img src={im.url} alt={im.alt} />
                <button type="button" aria-label="Remove image" onClick={() => set('images', p.images.filter((x) => x.id !== im.id))}>×</button>
                {i === 0 && <span className="demo-flag" style={{ top: 'auto', bottom: 4, left: 4 }}>Main</span>}
              </div>
            ))}
            <label className="im" style={{ display: 'grid', placeItems: 'center', cursor: 'pointer', borderStyle: 'dashed' }}>
              {uploading ? <Spinner small /> : <Icon name="upload" />}
              <input type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
            </label>
          </div>
          <span className="hint">First image is the main photo. Use clear photos of the actual part on a plain background.</span>
        </div>

        <div>
          <div className="label" style={{ marginBottom: 8 }}>Technical specifications</div>
          {p.specs.map((s, i) => (
            <div className="row" key={i} style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
              <input className="input" placeholder="Label" value={s.label} onChange={(e) => set('specs', p.specs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input className="input" placeholder="Value" value={s.value} onChange={(e) => set('specs', p.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <button type="button" className="icon-btn" aria-label="Remove spec" onClick={() => set('specs', p.specs.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
            </div>
          ))}
          <button type="button" className="btn-text small" onClick={() => set('specs', [...p.specs, { label: '', value: '' }])}>+ Add specification</button>
        </div>

        <div>
          <div className="label" style={{ marginBottom: 8 }}>Related products</div>
          {p.relations.map((r, i) => {
            const rp = catalog.products.find((x) => x.id === r.related_id);
            return <div key={i} className="row small" style={{ marginBottom: 4 }}><span className="tag tag-info">{r.kind.replace('_', ' ')}</span> {rp?.name ?? 'Unknown'} <button type="button" className="btn-text xsmall" onClick={() => set('relations', p.relations.filter((_, j) => j !== i))}>remove</button></div>;
          })}
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <select className="select" value={relPick} onChange={(e) => setRelPick(e.target.value)}>
              <option value="">Choose product…</option>
              {catalog.products.filter((x) => x.id !== product?.id && !x.archived).map((x) => <option key={x.id} value={x.id}>{x.sku}: {x.name}</option>)}
            </select>
            <select className="select" style={{ maxWidth: 200 }} value={relKind} onChange={(e) => setRelKind(e.target.value as RelationKind)}>
              <option value="similar">Similar</option><option value="alternative">Alternative brand</option><option value="accessory">Accessory</option><option value="bought_together">Bought together</option>
            </select>
            <button type="button" className="btn btn-outline btn-sm" disabled={!relPick} onClick={() => { set('relations', [...p.relations.filter((r) => !(r.related_id === relPick && r.kind === relKind)), { related_id: relPick, kind: relKind }]); setRelPick(''); }}>Add</button>
          </div>
        </div>
        {!product && <p className="xsmall muted">After saving, set compatible motorcycles with the “Fitment” button.</p>}
      </div>
    </Modal>
  );
}

export function FitmentEditor({ product, onClose }: { product: Product; onClose: () => void }) {
  const { catalog, refresh } = useAdmin();
  const [rows, setRows] = useState<Record<string, Fitment>>(() => Object.fromEntries(product.fitments.map((f) => [f.variant_id, { ...f }])));
  const [complete, setComplete] = useState(product.fitment_complete);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const groups = catalog.manufacturers.map((mf) => ({
    mf, models: catalog.models.filter((m) => m.manufacturer_id === mf.id).map((m) => ({ m, variants: catalog.variants.filter((v) => v.model_id === m.id) })).filter((g) => g.variants.length),
  })).filter((g) => g.models.length && (!filter || g.mf.id === filter));

  const setStatus = (variantId: string, status: FitmentStatus | '') => setRows((r) => {
    const n = { ...r };
    if (!status) delete n[variantId]; else n[variantId] = { variant_id: variantId, status, notes: r[variantId]?.notes ?? null };
    return n;
  });

  const save = async () => {
    setBusy(true); setErr(null);
    try { await api.admin.saveFitments(product.id, Object.values(rows), complete); await refresh(); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Fitment: ${product.name}`} onClose={onClose}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn btn-navy" onClick={save} disabled={busy}>{busy ? <Spinner small /> : 'Save fitment'}</button></>}>
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <p className="small muted">Only mark <b>Confirmed</b> when the fitment has been verified (e.g. part number match or physical test). Customers see unverified fitments as “verification required”.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <select className="select" style={{ maxWidth: 220 }} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All manufacturers</option>{catalog.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <span className="small muted">{Object.keys(rows).length} fitment record(s)</span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Motorcycle</th><th>Engine</th><th>Years</th><th>Status</th><th>Notes</th></tr></thead>
          <tbody>
            {groups.flatMap(({ mf, models }) => models.flatMap(({ m, variants }) => variants.map((v) => {
              const r = rows[v.id];
              return (
                <tr key={v.id}>
                  <td className="small"><b>{mf.name}</b> {m.name}{v.label && <div className="xsmall muted">{v.label}</div>}</td>
                  <td className="small">{variantSpec(v)}</td>
                  <td className="small">{yearRange(v)}</td>
                  <td>
                    <select className="select" style={{ minHeight: 38, fontSize: '0.88rem', minWidth: 150 }} value={r?.status ?? ''} onChange={(e) => setStatus(v.id, e.target.value as FitmentStatus | '')}>
                      <option value="">No record</option><option value="confirmed">Confirmed</option><option value="unverified">Unverified</option><option value="incompatible">Does not fit</option>
                    </select>
                  </td>
                  <td><input className="input" style={{ minHeight: 38, fontSize: '0.88rem' }} disabled={!r} value={r?.notes ?? ''} onChange={(e) => setRows((x) => ({ ...x, [v.id]: { ...x[v.id], notes: e.target.value || null } }))} /></td>
                </tr>
              );
            })))}
          </tbody>
        </table>
      </div>
      <label className="check" style={{ marginTop: 14 }}><input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} />
        <span>This list is complete: motorcycles without a record should be shown as <b>not compatible</b>.</span></label>
      <p className="xsmall muted">Missing a motorcycle? Add it under <Link to="/admin/motorcycles">Motorcycles &amp; Fitment</Link>.</p>
    </Modal>
  );
}

export default function AdminProducts() {
  const { catalog, refresh } = useAdmin();
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [cat, setCat] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [fitting, setFitting] = useState<Product | null>(null);

  const list = useMemo(() => catalog.products.filter((p) =>
    (showArchived ? p.archived : !p.archived) && (!cat || p.category_id === cat) &&
    (!q || `${p.name} ${p.sku} ${p.oem_number ?? ''} ${p.part_number ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [catalog.products, showArchived, cat, q]);

  const missing = {
    images: catalog.products.filter((p) => !p.archived && !p.images.length).length,
    fitment: catalog.products.filter((p) => !p.archived && !p.fitments.length).length,
    demo: catalog.products.filter((p) => !p.archived && p.is_demo).length,
  };

  return (
    <>
      <div className="spread"><h1>Products</h1><button className="btn btn-gold" onClick={() => setEditing('new')}><Icon name="plus" size={18} /> Add product</button></div>
      <div className="row small" style={{ marginBottom: 14 }}>
        {missing.demo > 0 && <span className="tag tag-warn">{missing.demo} demo products to replace</span>}
        <span className="tag tag-info">{missing.images} without images</span>
        <span className="tag tag-info">{missing.fitment} without fitment data</span>
      </div>
      <div className="row" style={{ marginBottom: 16 }}>
        <input className="input" style={{ maxWidth: 300 }} placeholder="Search name, SKU, part no." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" style={{ maxWidth: 240 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>{catalog.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="check small"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived</label>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th>Fitment</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => {
              const conf = p.fitments.filter((f) => f.status === 'confirmed').length;
              return (
                <tr key={p.id}>
                  <td style={{ minWidth: 220 }}><b className="small">{p.name}</b>{p.featured && <span className="tag tag-gold" style={{ marginLeft: 6 }}>Team pick</span>}{p.fitting_price ? <span className="tag tag-info" style={{ marginLeft: 6 }}>Fitting {p.fitting_price}</span> : null}{p.is_demo && <span className="tag tag-warn" style={{ marginLeft: 6 }}>Demo</span>}
                    <div className="xsmall muted">{p.sku}{p.oem_number && ` · OEM ${p.oem_number}`} · {p.classification === 'oem' ? 'OEM' : p.classification === 'aftermarket' ? 'Aftermarket' : 'Type not specified'}{!p.images.length && ' · no image'}</div></td>
                  <td className="small">{catalog.categories.find((c) => c.id === p.category_id)?.name}</td>
                  <td className="num small">{formatKsh(p.price)}</td>
                  <td className="num"><span className={`tag ${p.stock === 0 ? 'tag-bad' : p.stock <= p.low_stock_threshold ? 'tag-warn' : 'tag-ok'}`}>{p.stock}</span></td>
                  <td className="small">{p.fitments.length ? `${conf} confirmed / ${p.fitments.length}` : <span className="muted">none</span>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => setEditing(p)}>Edit</button>{' '}
                    <button className="btn btn-outline btn-sm" onClick={() => setFitting(p)}>Fitment</button>{' '}
                    <button className="btn-text xsmall" onClick={async () => { await api.admin.setArchived(p.id, !p.archived); refresh(); }}>{p.archived ? 'Restore' : 'Archive'}</button>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 32 }}>No products.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <ProductEditor product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {fitting && <FitmentEditor product={fitting} onClose={() => setFitting(null)} />}
    </>
  );
}
