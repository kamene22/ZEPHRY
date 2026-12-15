import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../state/store';
import { PageHead, Spinner } from '../components/ui';
import { formatDate, formatKsh, normaliseKenyanPhone, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '../lib/format';
import { useSeo } from '../lib/seo';
import { rememberOrderPhone } from './Order';
import { DEMO_ADMIN } from '../lib/api/demo';
import type { Order } from '../types';

function TrackForm() {
  const navigate = useNavigate();
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="panel stack" onSubmit={(e) => {
      e.preventDefault();
      const n = normaliseKenyanPhone(phone);
      if (!ref.trim() || !n) { setErr('Enter your order reference and the phone number used at checkout.'); return; }
      rememberOrderPhone(ref.trim().toUpperCase(), n);
      navigate(`/order/${ref.trim().toUpperCase()}`);
    }}>
      <h2>Track an order</h2>
      <p className="small muted" style={{ margin: 0 }}>No account needed.</p>
      {err && <div className="form-error">{err}</div>}
      <div className="field"><label htmlFor="t-ref">Order reference</label><input id="t-ref" className="input" placeholder="ZT-261208-XXXXX" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
      <div className="field"><label htmlFor="t-phone">Phone number</label><input id="t-phone" className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <button className="btn btn-navy">Track order</button>
    </form>
  );
}

function AuthForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sp] = useSearchParams();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      if (mode === 'in') {
        const u = await api.signIn(email, password);
        navigate(sp.get('next') ?? (u.isAdmin ? '/admin' : '/account'), { replace: true });
      } else {
        const u = await api.signUp({ email, password, name, phone });
        if (!u) setInfo('Check your email to confirm your account, then sign in.');
        else navigate(sp.get('next') ?? '/account', { replace: true });
      }
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  };

  return (
    <form className="panel stack" onSubmit={submit}>
      <div className="row" style={{ gap: 0, borderBottom: '1px solid var(--grey-200)' }}>
        {(['in', 'up'] as const).map((m) => (
          <button type="button" key={m} onClick={() => setMode(m)} className="btn-text"
            style={{ padding: '10px 16px', textDecoration: 'none', borderBottom: mode === m ? '2px solid var(--gold)' : '2px solid transparent', color: mode === m ? 'var(--navy)' : 'var(--muted)' }}>
            {m === 'in' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>
      <p className="small muted" style={{ margin: 0 }}>An account is optional. It saves your motorcycles and order history.</p>
      {err && <div className="form-error" role="alert">{err}</div>}
      {info && <div className="form-ok">{info}</div>}
      {mode === 'up' && (
        <div className="grid-2">
          <div className="field"><label htmlFor="a-name">Full name</label><input id="a-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
          <div className="field"><label htmlFor="a-phone">Phone</label><input id="a-phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" /></div>
        </div>
      )}
      <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
      <div className="field"><label htmlFor="a-pw">Password</label><input id="a-pw" className="input" type="password" required minLength={mode === 'up' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></div>
      <button className="btn btn-navy" disabled={busy}>{busy ? <Spinner small /> : mode === 'in' ? 'Sign in' : 'Create account'}</button>
      {api.mode === 'demo' && mode === 'in' && (
        <p className="xsmall muted" style={{ margin: 0 }}>Demo mode: staff can try the admin dashboard with the demo admin login listed in README.md.{' '}
          <button type="button" className="btn-text xsmall" onClick={() => { setEmail(DEMO_ADMIN.email); setPassword(DEMO_ADMIN.password); }}>Fill demo admin login</button></p>
      )}
    </form>
  );
}

export default function Account() {
  const { user, ready } = useAuth();
  const [orders, setOrders] = useState<Order[] | null>(null);
  useSeo({ title: 'My account and orders', noindex: true });
  useEffect(() => { if (user) api.myOrders().then(setOrders).catch(() => setOrders([])); else setOrders(null); }, [user]);

  if (!ready) return <div className="container" style={{ padding: 80 }}><Spinner /></div>;

  if (!user) return (
    <>
      <PageHead title="My account" crumbs={[{ label: 'Home', to: '/' }, { label: 'Account' }]} sub="Sign in to see your orders, or track any order with its reference and phone number." />
      <div className="container two-col" style={{ gridTemplateColumns: undefined }}>
        <AuthForm />
        <TrackForm />
      </div>
    </>
  );

  return (
    <>
      <PageHead title={`Hello, ${user.name.split(' ')[0] || 'there'}`} crumbs={[{ label: 'Home', to: '/' }, { label: 'My account' }]}>
        <div className="row" style={{ marginTop: 12 }}>
          <Link to="/garage" className="btn btn-outline btn-sm">My garage</Link>
          {user.isAdmin && <Link to="/admin" className="btn btn-gold btn-sm">Admin dashboard</Link>}
          <button className="btn-text small" onClick={() => api.signOut()}>Sign out</button>
        </div>
      </PageHead>
      <div className="container two-col">
        <section>
          <h2 style={{ fontSize: '1.35rem' }}>My orders</h2>
          {orders === null ? <Spinner /> : orders.length === 0 ? (
            <div className="empty"><h3>No orders yet</h3><p>Orders placed while signed in, or with your phone number, appear here.</p><Link to="/shop" className="btn btn-navy">Shop parts</Link></div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Order</th><th>Date</th><th>Status</th><th>Payment</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td><Link to={`/order/${o.reference}`} onClick={() => rememberOrderPhone(o.reference, o.phone)}><b>{o.reference}</b></Link></td>
                      <td className="small">{formatDate(o.created_at)}</td>
                      <td><span className="tag tag-info">{ORDER_STATUS_LABEL[o.status]}</span></td>
                      <td><span className={`tag ${o.payment_status === 'paid' ? 'tag-ok' : o.payment_status === 'failed' || o.payment_status === 'cancelled' ? 'tag-bad' : 'tag-warn'}`}>{PAYMENT_STATUS_LABEL[o.payment_status]}</span></td>
                      <td className="num">{formatKsh(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <TrackForm />
      </div>
    </>
  );
}
