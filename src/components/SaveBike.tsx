import { useState } from 'react';
import { useGarage, useStore } from '../state/store';
import { variantOrder, variantSpec, variantYears } from '../lib/fitment';

/**
 * "This is my bike" for one model: opens a small year (and engine) picker, then saves the bike to
 * My garage and makes it the active bike. Shows nothing when the model has no variants.
 */
export function SaveBike({ modelId, label = 'This is my bike', className = 'btn btn-outline btn-sm', onSaved }: {
  modelId: string; label?: string; className?: string; onSaved?: () => void;
}) {
  const { catalog } = useStore();
  const { addBike } = useGarage();
  const [open, setOpen] = useState(false);
  const vs = catalog.variants.filter((v) => v.model_id === modelId).sort(variantOrder);
  const [variantId, setVariantId] = useState(vs[0]?.id ?? '');
  const v = vs.find((x) => x.id === variantId) ?? vs[0];
  if (!v) return null;
  if (!open) return <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form className="mx-save" onSubmit={(e) => {
      e.preventDefault();
      const year = Number(new FormData(e.currentTarget).get('year'));
      addBike({ variant_id: v.id, year, nickname: null, registration: null });
      setOpen(false);
      onSaved?.();
    }}>
      {vs.length > 1 && (
        <select className="select" aria-label="Engine or motor" value={v.id} onChange={(e) => setVariantId(e.target.value)}>
          {vs.map((y) => <option key={y.id} value={y.id}>{variantSpec(y)}</option>)}
        </select>
      )}
      <select name="year" className="select" aria-label="Year">{variantYears(v).map((y) => <option key={y}>{y}</option>)}</select>
      <button className="btn btn-gold btn-sm">Save</button>
      <button type="button" className="btn-text" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}
