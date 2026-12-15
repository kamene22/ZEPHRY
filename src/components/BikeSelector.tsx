import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { variantKey, variantOrder, variantSpec, variantYears } from '../lib/fitment';
import { Icon } from './Icon';

/** Manufacturer → Model → Engine / motor → Year. Saves the motorcycle to My Garage and opens compatible parts. */
export function BikeSelector({ onDone, compact, stay, submitLabel = 'Find compatible parts' }: { onDone?: () => void; compact?: boolean; stay?: boolean; submitLabel?: string }) {
  const { catalog } = useStore();
  const { addBike } = useGarage();
  const navigate = useNavigate();
  const [mf, setMf] = useState('');
  const [model, setModel] = useState('');
  const [cc, setCc] = useState('');
  const [year, setYear] = useState('');

  // Only offer manufacturers/models that actually have variants configured.
  const modelsWithVariants = useMemo(() => new Set(catalog.variants.map((v) => v.model_id)), [catalog.variants]);
  const mfOptions = catalog.manufacturers.filter((m) => catalog.models.some((md) => md.manufacturer_id === m.id && modelsWithVariants.has(md.id)));
  const modelOptions = catalog.models.filter((m) => m.manufacturer_id === mf && modelsWithVariants.has(m.id));
  const variants = catalog.variants.filter((v) => v.model_id === model);
  const ccOptions = [...new Map([...variants].sort(variantOrder).map((v) => [variantKey(v), variantSpec(v)])).entries()];
  const ccVariants = variants.filter((v) => variantKey(v) === cc);
  const years = [...new Set(ccVariants.flatMap(variantYears))].sort((a, b) => b - a);
  const variant = ccVariants.find((v) => year && Number(year) >= v.year_from && (v.year_to == null || Number(year) <= v.year_to));

  const pickModel = (id: string) => {
    setModel(id);
    const vs = catalog.variants.filter((v) => v.model_id === id);
    const keys = [...new Set(vs.map(variantKey))];
    setCc(keys.length === 1 ? keys[0] : '');
    setYear('');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!variant) return;
    addBike({ variant_id: variant.id, year: Number(year), nickname: null, registration: null });
    onDone?.();
    if (!stay) navigate('/shop?fit=1');
  };

  const label = (n: number, t: string) => <label htmlFor={`bs-${n}`}>{!compact && <span className="step-num">{n}</span>}{t}</label>;

  return (
    <form onSubmit={submit} className="selector-fields" style={compact ? { gridTemplateColumns: '1fr' } : undefined}>
      <div className="field">
        {label(1, 'Manufacturer')}
        <select id="bs-1" className="select" value={mf} onChange={(e) => { setMf(e.target.value); setModel(''); setCc(''); setYear(''); }}>
          <option value="">Select make</option>
          {mfOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="field">
        {label(2, 'Model')}
        <select id="bs-2" className="select" value={model} disabled={!mf} onChange={(e) => pickModel(e.target.value)}>
          <option value="">Select model</option>
          {modelOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="field">
        {label(3, 'Engine / motor')}
        <select id="bs-3" className="select" value={cc} disabled={!model} onChange={(e) => { setCc(e.target.value); setYear(''); }}>
          <option value="">Select engine</option>
          {ccOptions.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="field">
        {label(4, 'Year')}
        <select id="bs-4" className="select" value={year} disabled={!cc} onChange={(e) => setYear(e.target.value)}>
          <option value="">Select year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <button type="submit" className="btn btn-gold" disabled={!variant} style={{ alignSelf: 'end' }}>
        <Icon name="search" size={18} /> {submitLabel}
      </button>
    </form>
  );
}
