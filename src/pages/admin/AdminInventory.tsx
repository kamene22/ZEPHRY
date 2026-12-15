import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAdmin } from './Admin';
import { Modal, Spinner } from '../../components/ui';
import { formatDate } from '../../lib/format';
import type { InventoryReason, InventoryTransaction, Product } from '../../types';

const REASONS: [InventoryReason, string][] = [['restock', 'Restock / goods received'], ['adjustment', 'Stock count adjustment'], ['correction', 'Correction'], ['return', 'Customer return']];

function Adjust({ product, onClose }: { product: Product; onClose: () => void }) {
  const { refresh } = useAdmin();
  const [mode, setMode] = useState<'add' | 'remove' | 'set'>('add');
  const [n, setN] = useState('');
  const [reason, setReason] = useState<InventoryReason>('restock');
  const [note, setNote] = useState('');
  const [threshold, setThreshold] = useState(String(product.low_stock_threshold));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [history, setHistory] = useState<InventoryTransaction[] | null>(null);
  useEffect(() => { api.admin.inventoryHistory(product.id).then(setHistory).catch(() => setHistory([])); }, [product.id]);

  const value = Math.floor(Number(n));
  const change = mode === 'add' ? value : mode === 'remove' ? -value : value - product.stock;

  const save = async () => {
    setErr(null); setBusy(true);
    try {
      if (n !== '' && change !== 0) await api.admin.adjustStock(product.id, change, mode === 'set' ? 'adjustment' : reason, note || null);
      if (Number(threshold) !== product.low_stock_threshold) await api.admin.setLowStockThreshold(product.id, Number(threshold));
      await refresh(); onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Stock: ${product.sku}`} onClose={onClose}
      footer={<><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn btn-navy" onClick={save} disabled={busy}>{busy ? <Spinner small /> : 'Save'}</button></>}>
      <p><b>{product.name}</b><br /><span className="muted">Current stock: <b>{product.stock}</b></span></p>
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="chips" style={{ marginBottom: 12 }}>
        {(['add', 'remove', 'set'] as const).map((m) => <button key={m} className={`chip${mode === m ? ' on' : ''}`} onClick={() => setMode(m)}>{m === 'add' ? 'Add stock' : m === 'remove' ? 'Remove stock' : 'Set exact count'}</button>)}
      </div>
      <div className="grid-2">
        <div className="field"><label>{mode === 'set' ? 'Counted quantity' : 'Quantity'}</label><input className="input" type="number" min={0} value={n} onChange={(e) => setN(e.target.value)} />
          {n !== '' && <span className="hint">New stock: {product.stock + change}</span>}</div>
        {mode !== 'set' && <div className="field"><label>Reason</label><select className="select" value={reason} onChange={(e) => setReason(e.target.value as InventoryReason)}>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
        <div className="field"><label>Note</label><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. supplier invoice no." /></div>
        <div className="field"><label>Low-stock alert at</label><input className="input" type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} /></div>
      </div>
      <h3 style={{ marginTop: 20 }}>History</h3>
      {history === null ? <Spinner small /> : history.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Date</th><th>Reason</th><th className="num">Change</th><th className="num">Balance</th><th>By / note</th></tr></thead>
          <tbody>{history.map((t) => <tr key={t.id}><td className="xsmall">{formatDate(t.created_at)}</td><td className="small">{t.reason}</td><td className="num" style={{ color: t.change < 0 ? 'var(--bad)' : 'var(--ok)' }}>{t.change > 0 ? `+${t.change}` : t.change}</td><td className="num">{t.balance_after}</td><td className="xsmall muted">{t.actor}{t.note && ` · ${t.note}`}</td></tr>)}</tbody>
        </table></div>
      ) : <p className="muted small">No stock movements recorded.</p>}
    </Modal>
  );
}

export default function AdminInventory() {
  const { catalog } = useAdmin();
  const [q, setQ] = useState('');
  const [view, setView] = useState<'all' | 'low' | 'out'>('all');
  const [adj, setAdj] = useState<Product | null>(null);
  const list = catalog.products.filter((p) => !p.archived &&
    (view === 'all' || (view === 'out' ? p.stock === 0 : p.stock <= p.low_stock_threshold)) &&
    (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => a.stock - b.stock);

  return (
    <>
      <h1>Inventory</h1>
      <p className="muted small">Stock is deducted automatically when M-Pesa payment is confirmed, and returned if a paid order is cancelled. Customers can't add more than the available stock to their cart.</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <input className="input" style={{ maxWidth: 300 }} placeholder="Search name or SKU" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">{([['all', 'All'], ['low', 'Low stock'], ['out', 'Out of stock']] as const).map(([k, l]) => <button key={k} className={`chip${view === k ? ' on' : ''}`} onClick={() => setView(k)}>{l}</button>)}</div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th className="num">In stock</th><th className="num">Alert at</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td className="small"><b>{p.name}</b><div className="xsmall muted">{p.sku}</div></td>
                <td className="num"><b>{p.stock}</b></td>
                <td className="num small">{p.low_stock_threshold}</td>
                <td>{p.stock === 0 ? <span className="tag tag-bad">Out of stock</span> : p.stock <= p.low_stock_threshold ? <span className="tag tag-warn">Low</span> : <span className="tag tag-ok">OK</span>}</td>
                <td><button className="btn btn-outline btn-sm" onClick={() => setAdj(p)}>Adjust / history</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adj && <Adjust product={adj} onClose={() => setAdj(null)} />}
    </>
  );
}
