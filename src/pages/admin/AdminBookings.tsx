import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useStore } from '../../state/store';
import { WhatsAppIcon } from '../../components/Icon';
import { Spinner } from '../../components/ui';
import { displayPhone, formatDate } from '../../lib/format';
import { waLink } from '../../lib/whatsapp';
import { BOOKING_STATUS_LABEL, whenText } from '../Booking';
import type { Booking, BookingStatus } from '../../types';

const SLOT = { morning: 'morning', afternoon: 'afternoon', any: 'any time' } as const;
const TAG: Record<BookingStatus, string> = { requested: 'tag-warn', confirmed: 'tag-ok', completed: 'tag-info', cancelled: 'tag-bad' };

/** The message staff send when they confirm. Nothing is sent automatically: it opens in WhatsApp for staff to send. */
function confirmMessage(b: Booking, address: string, site: string) {
  const when = b.confirmed_for ? whenText(b.confirmed_for) : '';
  return b.kind === 'fleet'
    ? `Hello ${b.customer_name}, this is Zephyr Tai about your fleet enquiry ${b.reference}. We'll talk on ${when}.\nDetails: ${site}/booking/${b.reference}`
    : `Hello ${b.customer_name}, this is Zephyr Tai. Your booking ${b.reference} is confirmed for ${when}.\nPlease bring your motorcycle to ${address}.\nDetails: ${site}/booking/${b.reference}`;
}

function Detail({ b, onSaved }: { b: Booking; onSaved: () => void }) {
  const { settings } = useStore();
  const [when, setWhen] = useState(b.confirmed_for ? new Date(new Date(b.confirmed_for).getTime() + 3 * 3600_000).toISOString().slice(0, 16) : (b.preferred_date ? `${b.preferred_date}T${b.preferred_slot === 'afternoon' ? '14:00' : '09:00'}` : ''));
  const [note, setNote] = useState(b.staff_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const site = typeof window !== 'undefined' ? window.location.origin : '';

  const save = async (status: BookingStatus) => {
    setBusy(true); setError(null);
    try {
      // The picker gives Nairobi local time; store it with the +03:00 offset.
      await api.admin.updateBooking(b.id, status, status === 'confirmed' && when ? `${when}:00+03:00` : null, note || null);
      onSaved();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="booking-detail">
      <dl className="booking-facts">
        <dt>Customer</dt><dd>{b.customer_name}, <a href={`tel:+${b.phone}`}>{displayPhone(b.phone)}</a></dd>
        {b.kind === 'fleet' && <><dt>Business</dt><dd>{b.company || 'Not given'}{b.fleet_size ? `, ${b.fleet_size} motorcycles` : ''}</dd></>}
        <dt>{b.kind === 'fleet' ? 'Fleet' : 'Motorcycle'}</dt><dd>{b.bike || 'Not given'}</dd>
        <dt>Service</dt><dd>{b.service || 'Not sure'}</dd>
        {b.problem && <><dt>Details</dt><dd style={{ whiteSpace: 'pre-line' }}>{b.problem}</dd></>}
        <dt>Preferred</dt><dd>{b.preferred_date ?? 'Any day'}, {SLOT[b.preferred_slot]}</dd>
      </dl>
      <div className="form-2">
        <div className="field"><label htmlFor={`w-${b.id}`}>Agreed date and time</label><input id={`w-${b.id}`} className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <div className="field"><label htmlFor={`n-${b.id}`}>Note for the customer (optional)</label><input id={`n-${b.id}`} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Ask for Peter at the counter" /></div>
      </div>
      {error && <div className="form-error small">{error}</div>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        {b.status !== 'completed' && <button className="btn btn-navy btn-sm" disabled={busy || !when} onClick={() => save('confirmed')}>{b.status === 'confirmed' ? 'Change time' : 'Confirm this time'}</button>}
        {b.status === 'confirmed' && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => save('completed')}>Mark completed</button>}
        {b.status !== 'cancelled' && b.status !== 'completed' && <button className="btn-text small" style={{ color: 'var(--bad)' }} disabled={busy} onClick={() => confirm('Cancel this booking?') && save('cancelled')}>Cancel booking</button>}
        {busy && <Spinner small />}
      </div>
      {b.status === 'confirmed' && b.confirmed_for && (
        <a className="btn btn-wa btn-sm" style={{ marginTop: 12 }} target="_blank" rel="noopener" href={waLink(b.phone, confirmMessage(b, settings.business.address, site))}><WhatsAppIcon size={16} /> Send the confirmation on WhatsApp</a>
      )}
      {b.status === 'requested' && <p className="xsmall muted" style={{ marginTop: 10 }}>Call or WhatsApp the customer to agree a time, then confirm it here. Their booking page then shows the time.</p>}
    </div>
  );
}

export default function AdminBookings() {
  const [list, setList] = useState<Booking[] | null>(null);
  const [view, setView] = useState<'open' | 'all'>('open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.admin.listBookings().then(setList).catch((e) => setError((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="form-error">{error}</div>;
  if (!list) return <Spinner />;
  const shown = list.filter((b) => view === 'all' || b.status === 'requested' || b.status === 'confirmed');
  const waiting = list.filter((b) => b.status === 'requested').length;

  return (
    <>
      <div className="spread"><h1>Bookings</h1><span className="small muted">{waiting} waiting for a call back</span></div>
      <div className="chips" style={{ marginBottom: 14 }}>
        <button className={`chip${view === 'open' ? ' on' : ''}`} onClick={() => setView('open')}>To handle</button>
        <button className={`chip${view === 'all' ? ' on' : ''}`} onClick={() => setView('all')}>All</button>
      </div>
      {!shown.length ? <div className="empty"><h3>No bookings to handle</h3><p>Repair bookings and fleet enquiries from the website appear here.</p></div> : (
        <div className="stack" style={{ gap: 10 }}>
          {shown.map((b) => (
            <section key={b.id} className="panel booking-row">
              <button className="booking-row-head" onClick={() => setOpenId(openId === b.id ? null : b.id)} aria-expanded={openId === b.id}>
                <span><b>{b.customer_name}</b> <span className="xsmall muted">{b.reference}</span><br />
                  <span className="small muted">{b.kind === 'fleet' ? `Fleet enquiry${b.fleet_size ? `, ${b.fleet_size} motorcycles` : ''}` : `${b.service || 'Repair'}, ${b.bike}`}</span></span>
                <span style={{ textAlign: 'right' }}><span className={`tag ${TAG[b.status]}`}>{BOOKING_STATUS_LABEL[b.status]}</span><br />
                  <span className="xsmall muted">{b.confirmed_for && b.status === 'confirmed' ? whenText(b.confirmed_for) : formatDate(b.created_at)}</span></span>
              </button>
              {openId === b.id && <Detail b={b} onSaved={load} />}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
