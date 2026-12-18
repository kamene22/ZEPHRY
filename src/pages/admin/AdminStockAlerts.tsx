import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAdmin } from './Admin';
import { WhatsAppIcon } from '../../components/Icon';
import { Spinner } from '../../components/ui';
import { displayPhone, formatDate, formatKsh } from '../../lib/format';
import { waLink } from '../../lib/whatsapp';
import type { StockAlert } from '../../types';

/** Customers waiting for out-of-stock parts. When a part is restocked, staff message each one and mark it done. */
export default function AdminStockAlerts() {
  const { catalog } = useAdmin();
  const [list, setList] = useState<StockAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.admin.listStockAlerts().then(setList).catch((e) => setError((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <div className="form-error">{error}</div>;
  if (!list) return <Spinner />;

  const site = typeof window !== 'undefined' ? window.location.origin : '';
  const waiting = list.filter((a) => !a.notified_at);
  const groups = [...new Set(waiting.map((a) => a.product_id))].map((id) => ({ p: catalog.products.find((x) => x.id === id), alerts: waiting.filter((a) => a.product_id === id) }))
    .filter((g) => g.p).sort((a, b) => Number(b.p!.stock > 0) - Number(a.p!.stock > 0) || b.alerts.length - a.alerts.length);
  const done = async (id: string) => { await api.admin.markAlertNotified(id); load(); };

  return (
    <>
      <div className="spread"><h1>Back-in-stock requests</h1><span className="small muted">{waiting.length} waiting</span></div>
      <p className="muted">Customers asked to be told when these parts are back. Parts now in stock are listed first: message each customer, then mark them as told.</p>
      {!groups.length ? <div className="empty"><h3>Nobody is waiting</h3><p>Requests from out-of-stock product pages appear here.</p></div> : groups.map(({ p, alerts }) => (
        <section key={p!.id} className="panel" style={{ marginBottom: 12 }}>
          <div className="spread">
            <div><b>{p!.name}</b> <span className="xsmall muted">SKU {p!.sku}</span><br />
              {p!.stock > 0 ? <span className="tag tag-ok">Back in stock: {p!.stock}</span> : <span className="tag tag-bad">Still out of stock</span>}</div>
            <Link to="/admin/inventory" className="btn-text small">Inventory</Link>
          </div>
          <table className="table" style={{ marginTop: 10 }}><tbody>
            {alerts.map((a) => (
              <tr key={a.id}>
                <td className="small">{a.customer_name ?? 'No name'}<div className="xsmall muted">{displayPhone(a.phone)}, asked {formatDate(a.created_at)}</div></td>
                <td className="num">
                  {p!.stock > 0 && <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(a.phone, `Hello${a.customer_name ? ` ${a.customer_name}` : ''}, this is Zephyr Tai. ${p!.name} is back in stock at ${formatKsh(p!.price)}.\n${site}/parts/${p!.slug}`)}><WhatsAppIcon size={16} /> Message</a>}{' '}
                  <button className="btn btn-outline btn-sm" onClick={() => done(a.id)}>Mark as told</button>
                </td>
              </tr>
            ))}
          </tbody></table>
        </section>
      ))}
    </>
  );
}
