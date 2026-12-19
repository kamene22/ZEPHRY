import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { MapLink, PageHead, Spinner } from '../components/ui';
import { displayPhone, formatDate, telHref } from '../lib/format';
import { waLink } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';
import type { Booking, BookingStatus } from '../types';

const recalled = (ref: string): string | null => { try { return JSON.parse(localStorage.getItem('zt-order-phones') ?? '{}')[ref] ?? null; } catch { return null; } };
const SLOT = { morning: 'morning', afternoon: 'afternoon', any: 'any time' } as const;
export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = { requested: 'Waiting for confirmation', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' });
export const whenText = (iso: string) => new Date(iso).toLocaleString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Nairobi' });

export default function BookingPage() {
  const { reference = '' } = useParams();
  const loc = useLocation() as { state?: { justBooked?: boolean } };
  const { settings } = useStore();
  const b = settings.business;
  const [phone, setPhone] = useState<string | null>(() => recalled(reference));
  const [phoneInput, setPhoneInput] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [state, setState] = useState<'loading' | 'idle' | 'notfound'>('loading');
  useSeo({ title: `Booking ${reference}`, noindex: true });

  useEffect(() => {
    if (!phone) { setState('idle'); return; }
    setState('loading');
    api.getBooking(reference, phone).then((x) => { setBooking(x); setState(x ? 'idle' : 'notfound'); });
  }, [reference, phone]);

  if (state === 'loading') return <div className="container" style={{ padding: 80 }}><Spinner /></div>;
  if (!booking) return (
    <>
      <PageHead title="Find your booking" crumbs={[{ label: 'Home', to: '/' }, { label: `Booking ${reference}` }]} />
      <div className="container section" style={{ maxWidth: 520 }}>
        <form className="panel stack" onSubmit={(e) => { e.preventDefault(); setPhone(phoneInput); }}>
          {state === 'notfound' && <div className="form-error">We couldn't find booking {reference} with that phone number.</div>}
          <p className="muted" style={{ margin: 0 }}>Enter the phone number you used when booking.</p>
          <div className="field"><label htmlFor="bk-phone">Phone number</label><input id="bk-phone" className="input" type="tel" required value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} placeholder="0712 345 678" /></div>
          <button className="btn btn-navy" type="submit">Show my booking</button>
        </form>
      </div>
    </>
  );

  const fleet = booking.kind === 'fleet';
  const title = booking.status === 'confirmed' ? 'Your booking is confirmed'
    : booking.status === 'requested' ? (fleet ? 'Thank you, we have your enquiry' : 'Thank you, booking requested')
    : booking.status === 'completed' ? 'Booking completed' : 'Booking cancelled';
  const ask = waLink(b.whatsapp, `Hello Zephyr Tai, I'm asking about my ${fleet ? 'fleet enquiry' : 'booking'} ${booking.reference}.`);

  return (
    <>
      <PageHead title={title} crumbs={[{ label: 'Home', to: '/' }, { label: fleet ? 'Fleet services' : 'Repairs', to: fleet ? '/fleet' : '/repairs' }, { label: booking.reference }]}>
        <div className="row" style={{ marginTop: 10 }}><span className="small muted">{fleet ? 'Enquiry' : 'Booking'} reference</span> <span className="ref">{booking.reference}</span></div>
      </PageHead>
      <div className="container two-col">
        <div className="stack" style={{ gap: 20 }}>
          {booking.status === 'requested' && (
            <section className="panel" style={{ borderTop: '3px solid var(--gold)' }} aria-live="polite">
              <h2>{fleet ? 'What happens next' : 'Not confirmed yet'}</h2>
              <p>{fleet
                ? <>Our team will call or WhatsApp you on <b>{displayPhone(booking.phone)}</b> to talk about your fleet.</>
                : <>Our team will call or WhatsApp you on <b>{displayPhone(booking.phone)}</b> to agree a time. Please wait for us to confirm before you bring your motorcycle in.</>}</p>
              <p className="small muted" style={{ margin: 0 }}>This page shows the confirmed time once we have agreed it. {loc.state?.justBooked ? 'Keep your reference handy.' : ''}</p>
            </section>
          )}
          {booking.status === 'confirmed' && booking.confirmed_for && (
            <section className="panel booking-confirmed">
              <Icon name="calendar" size={26} />
              <div>
                <h2>{whenText(booking.confirmed_for)}</h2>
                <p style={{ margin: 0 }}>{fleet ? 'We will meet or call you at this time.' : <>Bring your motorcycle to <b><MapLink address={b.address} /></b>.</>}</p>
              </div>
            </section>
          )}
          {booking.status === 'cancelled' && <div className="notice">This booking was cancelled. To book again, <Link to={fleet ? '/fleet' : '/repairs#book'}>send a new request</Link> or call us.</div>}
          {booking.staff_note && booking.status !== 'requested' && <div className="notice">{booking.staff_note}</div>}

          <section className="panel">
            <h2>Your request</h2>
            <dl className="booking-facts">
              {fleet && booking.company && <><dt>Business</dt><dd>{booking.company}</dd></>}
              {fleet && booking.fleet_size && <><dt>Motorcycles</dt><dd>{booking.fleet_size}</dd></>}
              <dt>{fleet ? 'Fleet' : 'Motorcycle'}</dt><dd>{booking.bike || 'Not given'}</dd>
              <dt>{fleet ? 'Interested in' : 'Service'}</dt><dd>{booking.service || 'Not sure, please advise'}</dd>
              {booking.problem && <><dt>{fleet ? 'Details' : 'Problem'}</dt><dd style={{ whiteSpace: 'pre-line' }}>{booking.problem}</dd></>}
              <dt>Preferred</dt><dd>{booking.preferred_date ? `${day(booking.preferred_date)}, ${SLOT[booking.preferred_slot]}` : `Any day, ${SLOT[booking.preferred_slot]}`}</dd>
              <dt>Sent</dt><dd>{formatDate(booking.created_at)}</dd>
            </dl>
          </section>
        </div>
        <aside className="stack" style={{ gap: 18 }}>
          <div className="panel">
            <h3>Status</h3>
            <p><span className={`tag ${booking.status === 'confirmed' || booking.status === 'completed' ? 'tag-ok' : booking.status === 'cancelled' ? 'tag-bad' : 'tag-warn'}`}>{BOOKING_STATUS_LABEL[booking.status]}</span></p>
            <a className="btn btn-outline btn-block" href={ask} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Ask on WhatsApp</a>
            <a className="btn-text small" style={{ display: 'block', marginTop: 10 }} href={telHref(b.phone)}>Or call {displayPhone(b.phone)}</a>
          </div>
          {!fleet && (
            <div className="panel">
              <h3>Where to bring it</h3>
              <p className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><Icon name="pin" /> <MapLink address={b.address} /></p>
              <p className="row" style={{ margin: 0 }}><Icon name="clock" /> <span>{b.opening_hours}</span></p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
