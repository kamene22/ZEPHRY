import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../state/store';
import { Icon } from './Icon';
import { Spinner } from './ui';
import { displayPhone, normaliseKenyanPhone } from '../lib/format';
import type { Product } from '../types';

/** "Tell me when it's back": saves the request for our team, who message the customer when the part is restocked. */
export function StockAlertForm({ product }: { product: Product }) {
  const { user } = useAuth();
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [name, setName] = useState(user?.name ?? '');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (state === 'done') return (
    <div className="stock-alert is-done" role="status">
      <Icon name="check" size={20} />
      <p><b>We'll let you know.</b> When {product.name} is back in stock our team will message you on {displayPhone(normaliseKenyanPhone(phone) ?? phone)}.</p>
    </div>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setState('busy');
    try { await api.requestStockAlert(product.id, phone, name || null); setState('done'); }
    catch (err) { setError((err as Error).message); setState('idle'); }
  };

  return (
    <form className="stock-alert" onSubmit={submit}>
      <h2>Tell me when it's back</h2>
      <p className="small muted">Leave your number and our team will message you when this part is back in stock.</p>
      <div className="stock-alert-fields">
        <label className="field"><span>Name (optional)</span><input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Phone number</span><input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" required value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      </div>
      {error && <div className="form-error small" role="alert">{error}</div>}
      <button type="submit" className="btn btn-navy" disabled={state === 'busy'}>{state === 'busy' ? <><Spinner small /> Saving…</> : 'Notify me'}</button>
    </form>
  );
}
