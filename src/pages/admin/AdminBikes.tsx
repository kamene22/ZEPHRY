import { useState } from 'react';
import { api, type RefTable } from '../../lib/api';
import { useAdmin } from './Admin';
import { Modal } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { slugify } from '../../lib/format';
import { variantSpec, yearRange } from '../../lib/fitment';
import { FitmentEditor } from './AdminProducts';
import type { Product, Variant } from '../../types';

export function useSaver() {
  const { refresh } = useAdmin();
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try { await fn(); await refresh(); return true; } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); return false; }
  };
  const del = (table: RefTable, id: string, label: string) => { if (confirm(`Delete ${label}?`)) run(() => api.admin.remove(table, id)); };
  return { err, run, del };
}

function VariantProducts({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  const { catalog } = useAdmin();
  const [fitting, setFitting] = useState<Product | null>(null);
  const rows = catalog.products.filter((p) => p.fitments.some((f) => f.variant_id === variant.id));
  const model = catalog.models.find((m) => m.id === variant.model_id);
  return (
    <Modal title={`Parts for ${model?.name} ${variantSpec(variant)} (${yearRange(variant)})`} onClose={onClose}>
      {rows.length ? (
        <table className="table"><tbody>{rows.map((p) => {
          const f = p.fitments.find((x) => x.variant_id === variant.id)!;
          return <tr key={p.id}><td className="small">{p.name}<div className="xsmall muted">{p.sku}</div></td>
            <td><span className={`tag ${f.status === 'confirmed' ? 'tag-ok' : f.status === 'unverified' ? 'tag-warn' : 'tag-bad'}`}>{f.status}</span></td>
            <td><button className="btn-text xsmall" onClick={() => setFitting(p)}>Edit fitment</button></td></tr>;
        })}</tbody></table>
      ) : <p className="muted">No fitment records for this motorcycle yet. Open a product's “Fitment” editor to add one.</p>}
      {fitting && <FitmentEditor product={fitting} onClose={() => setFitting(null)} />}
    </Modal>
  );
}

export default function AdminBikes() {
  const { catalog } = useAdmin();
  const { err, run, del } = useSaver();
  const [mfName, setMfName] = useState('');
  const [model, setModel] = useState({ manufacturer_id: '', name: '', popular: false });
  const [variant, setVariant] = useState({ model_id: '', powertrain: 'petrol' as 'petrol' | 'electric', engine_cc: '', motor_kw: '', year_from: '', year_to: '', label: '' });
  const [viewing, setViewing] = useState<Variant | null>(null);

  return (
    <>
      <h1>Motorcycles &amp; Fitment</h1>
      <p className="muted small">The motorcycle catalogue drives the “Find parts for my bike” selector. A <b>variant</b> is a model + engine capacity (or electric motor) + year range. Fitment records link products to variants.</p>
      {err && <div className="form-error" style={{ marginBottom: 14 }}>{err}</div>}

      <div className="admin-grid" style={{ gridTemplateColumns: undefined }}>
        <section className="panel">
          <h2>Add</h2>
          <form className="row" style={{ marginBottom: 14, flexWrap: 'nowrap' }} onSubmit={async (e) => { e.preventDefault(); if (mfName.trim() && await run(() => api.admin.upsert('manufacturers', { name: mfName.trim(), slug: slugify(mfName), sort_order: catalog.manufacturers.length + 1 }))) setMfName(''); }}>
            <input className="input" placeholder="New manufacturer, e.g. Suzuki" value={mfName} onChange={(e) => setMfName(e.target.value)} />
            <button className="btn btn-outline">Add manufacturer</button>
          </form>
          <form className="grid-2" style={{ marginBottom: 14 }} onSubmit={async (e) => { e.preventDefault(); if (model.manufacturer_id && model.name.trim() && await run(() => api.admin.upsert('motorcycle_models', { ...model, name: model.name.trim(), slug: slugify(model.name) }))) setModel({ ...model, name: '' }); }}>
            <select className="select" value={model.manufacturer_id} onChange={(e) => setModel({ ...model, manufacturer_id: e.target.value })}>
              <option value="">Manufacturer…</option>{catalog.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <input className="input" placeholder="Model name, e.g. Boxer BM150" value={model.name} onChange={(e) => setModel({ ...model, name: e.target.value })} />
            <label className="check small"><input type="checkbox" checked={model.popular} onChange={(e) => setModel({ ...model, popular: e.target.checked })} /> Show as popular model on homepage</label>
            <button className="btn btn-outline">Add model</button>
          </form>
          <form className="grid-2" onSubmit={async (e) => {
            e.preventDefault();
            const ev = variant.powertrain === 'electric';
            const yf = Number(variant.year_from), yt = variant.year_to ? Number(variant.year_to) : null, cc = Number(variant.engine_cc);
            const kw = variant.motor_kw ? Number(variant.motor_kw) : null;
            if (!variant.model_id || !yf || (!ev && !cc)) return;
            if (await run(() => api.admin.upsert('motorcycle_variants', { model_id: variant.model_id, powertrain: variant.powertrain, engine_cc: ev ? null : cc, motor_kw: ev ? kw : null, year_from: yf, year_to: yt, label: variant.label || null })))
              setVariant({ ...variant, engine_cc: '', motor_kw: '', year_from: '', year_to: '', label: '' });
          }}>
            <select className="select" value={variant.model_id} onChange={(e) => setVariant({ ...variant, model_id: e.target.value })}>
              <option value="">Model…</option>
              {catalog.models.map((m) => <option key={m.id} value={m.id}>{catalog.manufacturers.find((x) => x.id === m.manufacturer_id)?.name} {m.name}</option>)}
            </select>
            <select className="select" aria-label="Powertrain" value={variant.powertrain} onChange={(e) => setVariant({ ...variant, powertrain: e.target.value as 'petrol' | 'electric' })}>
              <option value="petrol">Petrol</option><option value="electric">Electric</option>
            </select>
            {variant.powertrain === 'electric'
              ? <input className="input" type="number" step="0.1" placeholder="Motor kW (optional)" value={variant.motor_kw} onChange={(e) => setVariant({ ...variant, motor_kw: e.target.value })} />
              : <input className="input" type="number" placeholder="Engine cc" value={variant.engine_cc} onChange={(e) => setVariant({ ...variant, engine_cc: e.target.value })} />}
            <input className="input" type="number" placeholder="Year from" value={variant.year_from} onChange={(e) => setVariant({ ...variant, year_from: e.target.value })} />
            <input className="input" type="number" placeholder="Year to (blank = current)" value={variant.year_to} onChange={(e) => setVariant({ ...variant, year_to: e.target.value })} />
            <input className="input" placeholder="Label (optional), e.g. Disc brake version" value={variant.label} onChange={(e) => setVariant({ ...variant, label: e.target.value })} />
            <button className="btn btn-outline">Add variant</button>
          </form>
        </section>

        <section>
          {catalog.manufacturers.map((mf) => (
            <div className="panel" key={mf.id} style={{ marginBottom: 14 }}>
              <div className="spread"><h2 style={{ margin: 0 }}>{mf.name}</h2><button className="btn-text xsmall" style={{ color: 'var(--bad)' }} onClick={() => del('manufacturers', mf.id, mf.name)}>Delete</button></div>
              {catalog.models.filter((m) => m.manufacturer_id === mf.id).map((m) => (
                <div key={m.id} style={{ borderTop: '1px solid var(--grey-200)', paddingTop: 10, marginTop: 10 }}>
                  <div className="spread">
                    <b>{m.name}</b>
                    <span className="row" style={{ gap: 10 }}>
                      <label className="check xsmall"><input type="checkbox" checked={m.popular} onChange={(e) => run(() => api.admin.upsert('motorcycle_models', { ...m, popular: e.target.checked }))} /> Popular</label>
                      <button className="btn-text xsmall" style={{ color: 'var(--bad)' }} onClick={() => del('motorcycle_models', m.id, m.name)}>Delete</button>
                    </span>
                  </div>
                  <table className="table" style={{ marginTop: 6 }}><tbody>
                    {catalog.variants.filter((v) => v.model_id === m.id).map((v) => {
                      const n = catalog.products.filter((p) => p.fitments.some((f) => f.variant_id === v.id)).length;
                      return (
                        <tr key={v.id}>
                          <td className="small">{variantSpec(v)} · {yearRange(v)}{v.label && <span className="muted"> · {v.label}</span>}</td>
                          <td className="small"><button className="btn-text xsmall" onClick={() => setViewing(v)}>{n} part{n === 1 ? '' : 's'}</button></td>
                          <td className="num"><button className="icon-btn" aria-label="Delete variant" onClick={() => del('motorcycle_variants', v.id, `${m.name} ${variantSpec(v)}`)}><Icon name="trash" size={16} /></button></td>
                        </tr>
                      );
                    })}
                  </tbody></table>
                </div>
              ))}
            </div>
          ))}
        </section>
      </div>
      {viewing && <VariantProducts variant={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
