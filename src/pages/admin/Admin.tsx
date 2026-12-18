import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth, useStore } from '../../state/store';
import { Icon } from '../../components/Icon';
import { Spinner } from '../../components/ui';
import { formatDay, formatKsh, ORDER_STATUS_LABEL } from '../../lib/format';
import { useSeo } from '../../lib/seo';
import type { Catalog, Order } from '../../types';
import AdminOrders, { toFulfil } from './AdminOrders';
import AdminProducts from './AdminProducts';
import AdminInventory from './AdminInventory';
import AdminBikes from './AdminBikes';
import AdminSettings from './AdminSettings';
import AdminImport from './AdminImport';
import AdminBookings from './AdminBookings';
import AdminStockAlerts from './AdminStockAlerts';

interface AdminCtx { catalog: Catalog; orders: Order[]; refresh: () => Promise<void>; loading: boolean }
const Ctx = createContext<AdminCtx | null>(null);
export const useAdmin = () => useContext(Ctx)!;

const NAV: [string, string, string][] = [
  ['', 'Overview', 'chart'],
  ['orders', 'Orders', 'list'],
  ['bookings', 'Bookings', 'calendar'],
  ['stock-requests', 'Stock requests', 'bell'],
  ['products', 'Products', 'box'],
  ['inventory', 'Inventory', 'store'],
  ['motorcycles', 'Motorcycles & Fitment', 'bike'],
  ['import', 'CSV Import', 'upload'],
  ['settings', 'Settings', 'settings'],
];

function Overview() {
  const { orders, catalog } = useAdmin();
  const paid = orders.filter((o) => o.payment_status === 'paid');
  const sales = paid.reduce((s, o) => s + o.total, 0);
  const pending = orders.filter(toFulfil);
  const completed = orders.filter((o) => o.status === 'delivered');
  const attention = orders.filter((o) => o.needs_attention);
  const low = catalog.products.filter((p) => !p.archived && p.stock <= p.low_stock_threshold).sort((a, b) => a.stock - b.stock);

  const days = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (13 - i));
    const next = new Date(d); next.setDate(d.getDate() + 1);
    const total = paid.filter((o) => { const t = new Date(o.created_at); return t >= d && t < next; }).reduce((s, o) => s + o.total, 0);
    return { d, total };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.total));

  const best = new Map<string, { name: string; qty: number; revenue: number }>();
  paid.forEach((o) => o.items.forEach((it) => {
    const b = best.get(it.product_id) ?? { name: it.name, qty: 0, revenue: 0 };
    b.qty += it.quantity; b.revenue += it.quantity * it.unit_price; best.set(it.product_id, b);
  }));
  const bestList = [...best.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);

  return (
    <>
      <h1>Overview</h1>
      {attention.length > 0 && (
        <div className="form-error" style={{ marginBottom: 16 }}>
          <b>{attention.length} order{attention.length > 1 ? 's need' : ' needs'} attention.</b> <Link to="/admin/orders?attention=1">Review</Link>
        </div>
      )}
      <div className="stats">
        <div className="stat"><div className="k">Total sales</div><div className="v">{formatKsh(sales)}</div><div className="xsmall muted">Paid orders</div></div>
        <div className="stat"><div className="k">Total orders</div><div className="v">{orders.length}</div><div className="xsmall muted">{paid.length} paid</div></div>
        <div className="stat"><div className="k">Pending fulfilment</div><div className="v">{pending.length}</div><div className="xsmall muted"><Link to="/admin/orders?view=open">View</Link></div></div>
        <div className="stat"><div className="k">Completed</div><div className="v">{completed.length}</div><div className="xsmall muted">Delivered / collected</div></div>
      </div>
      <div className="admin-grid">
        <section className="panel">
          <div className="spread"><h2>Revenue, last 14 days</h2><span className="small muted">{formatKsh(days.reduce((s, d) => s + d.total, 0))}</span></div>
          <div className="bars" role="img" aria-label="Daily revenue bar chart">
            {days.map((d, i) => <div key={i} className={`bar${i === 13 ? ' today' : ''}`} style={{ height: `${(d.total / maxDay) * 100}%` }} title={`${formatDay(d.d.toISOString())}: ${formatKsh(d.total)}`} />)}
          </div>
          <div className="bars-labels">{days.map((d, i) => <span key={i}>{i % 2 === 1 ? d.d.getDate() : ''}</span>)}</div>
        </section>
        <section className="panel">
          <h2>Best-selling products</h2>
          {bestList.length ? (
            <table className="table"><tbody>{bestList.map((b) => <tr key={b.name}><td className="small">{b.name}</td><td className="num small">{b.qty} sold</td><td className="num small">{formatKsh(b.revenue)}</td></tr>)}</tbody></table>
          ) : <p className="muted small">No paid orders yet.</p>}
        </section>
        <section className="panel">
          <div className="spread"><h2>Low stock</h2><Link to="/admin/inventory" className="small">Manage inventory</Link></div>
          {low.length ? (
            <table className="table"><thead><tr><th>Product</th><th className="num">Stock</th><th className="num">Alert at</th></tr></thead>
              <tbody>{low.slice(0, 8).map((p) => <tr key={p.id}><td className="small">{p.name}<div className="xsmall muted">{p.sku}</div></td><td className="num"><span className={`tag ${p.stock === 0 ? 'tag-bad' : 'tag-warn'}`}>{p.stock}</span></td><td className="num small">{p.low_stock_threshold}</td></tr>)}</tbody></table>
          ) : <p className="muted small">All products are above their low-stock threshold.</p>}
        </section>
        <section className="panel">
          <div className="spread"><h2>Recent orders</h2><Link to="/admin/orders" className="small">All orders</Link></div>
          {orders.length ? (
            <table className="table"><tbody>{orders.slice(0, 6).map((o) => <tr key={o.id}><td className="small"><b>{o.reference}</b><div className="xsmall muted">{o.customer_name}</div></td><td><span className="tag tag-info">{ORDER_STATUS_LABEL[o.status]}</span></td><td className="num small">{formatKsh(o.total)}</td></tr>)}</tbody></table>
          ) : <p className="muted small">No orders yet.</p>}
        </section>
      </div>
    </>
  );
}

export default function Admin() {
  const { user, ready } = useAuth();
  const store = useStore();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useSeo({ title: 'Admin Dashboard', noindex: true });

  const refresh = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([api.getCatalog({ includeArchived: true }), api.admin.listOrders()]);
      setCatalog(c); setOrders(o); setError(null);
      store.reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load admin data.'); }
    finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (user?.isAdmin) refresh(); }, [user, refresh]);
  const value = useMemo(() => (catalog ? { catalog, orders, refresh, loading } : null), [catalog, orders, refresh, loading]);

  if (!ready) return <div style={{ padding: 80 }}><Spinner /></div>;
  if (!user) return <Navigate to="/account?next=/admin" replace />;
  if (!user.isAdmin) return (
    <div className="container section"><div className="empty"><h3>Administrator access required</h3><p>Your account ({user.email}) is not an administrator.</p><Link to="/" className="btn btn-navy">Back to shop</Link></div></div>
  );

  const nav = NAV.map(([to, label, icon]) => <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end={!to}><Icon name={icon} size={18} /> {label}</NavLink>);

  return (
    <div className="admin">
      <aside className="admin-side">
        <Link to="/" className="admin-brand"><img src="/brand/zephyr-tai-logo.jpeg" alt="Zephyr Tai" /></Link>
        {nav}
        <div style={{ marginTop: 'auto', fontSize: '0.8rem', padding: '0 12px' }}>
          <div style={{ color: '#fff' }}>{user.name}</div>
          <div className="xsmall">{user.email}</div>
          <button className="btn-text xsmall" style={{ color: 'var(--gold-light)', marginTop: 6 }} onClick={() => api.signOut()}>Sign out</button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <nav className="admin-mobile-nav">{NAV.map(([to, label]) => <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end={!to}>{label}</NavLink>)}</nav>
        <div className="admin-top">
          <span className="small muted">Zephyr Tai admin</span>
          {api.mode === 'demo' && <span className="tag tag-warn">Demo mode: changes are saved only in this browser</span>}
          <Link to="/" className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }}>View store</Link>
        </div>
        <main className="admin-main">
          {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}
          {!value ? <Spinner /> : (
            <Ctx.Provider value={value}>
              <Routes>
                <Route index element={<Overview />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="bookings" element={<AdminBookings />} />
                <Route path="stock-requests" element={<AdminStockAlerts />} />
                <Route path="products" element={<AdminProducts />} />
                <Route path="inventory" element={<AdminInventory />} />
                <Route path="motorcycles" element={<AdminBikes />} />
                <Route path="import" element={<AdminImport />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Routes>
            </Ctx.Provider>
          )}
        </main>
      </div>
    </div>
  );
}
