import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../state/store';
import { REPAIR_SERVICES } from '../lib/repairs';
import { rememberOrderPhone } from '../pages/Order';
import { Spinner } from './ui';
import type { BookingKind, BookingSlot } from '../types';

export const FLEET_SERVICES = ['Servicing and repairs for our fleet', 'Parts supply for our fleet', 'Both servicing and parts'];

/** Today in the shop's time zone, as YYYY-MM-DD for the date picker. */
const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/**
 * Booking request for a repair, or a fleet enquiry. Saved for our team, who call or WhatsApp to confirm a
 * time; the customer gets a booking reference and a page that shows when it is confirmed.
 */
export function BookingForm({ kind, service: initialService = '', bike: initialBike = '' }: { kind: BookingKind; service?: string; bike?: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [company, setCompany] = useState('');
  const [size, setSize] = useState('');
  const [service, setService] = useState(initialService);
  const [bike, setBike] = useState(initialBike);
  const [problem, setProblem] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<BookingSlot>('any');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Keep the chosen service in step when "Book this repair" is pressed on a service card.
  const [lastInit, setLastInit] = useState(initialService);
  if (initialService !== lastInit) { setLastInit(initialService); setService(initialService); }

  const fleet = kind === 'fleet';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const b = await api.createBooking({
        kind, customer_name: name, phone, company: fleet ? company : null, fleet_size: fleet ? Number(size) || null : null,
        bike, service, problem, preferred_date: date || null, preferred_slot: slot,
      });
      rememberOrderPhone(b.reference, b.phone);
      navigate(`/booking/${b.reference}`, { state: { justBooked: true } });
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <form className="stack booking-form" onSubmit={submit}>
      <div className="form-2">
        <div className="field"><label htmlFor="b-name">Your name</label><input id="b-name" className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="b-phone">Phone number</label><input id="b-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" required value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      </div>
      {fleet && (
        <div className="form-2">
          <div className="field"><label htmlFor="b-company">Business name (optional)</label><input id="b-company" className="input" autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} /></div>
          <div className="field"><label htmlFor="b-size">Number of motorcycles</label><input id="b-size" className="input" type="number" inputMode="numeric" min={1} required value={size} onChange={(e) => setSize(e.target.value)} /></div>
        </div>
      )}
      <div className="field">
        <label htmlFor="b-service">{fleet ? 'What do you need?' : 'Service'}</label>
        <select id="b-service" className="select" value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">{fleet ? 'Not sure yet' : 'Not sure, please advise'}</option>
          {(fleet ? FLEET_SERVICES : REPAIR_SERVICES.map((s) => s.title)).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="b-bike">{fleet ? 'Motorcycle makes and models in your fleet' : 'Motorcycle make and model'}</label>
        <input id="b-bike" className="input" required={!fleet} placeholder={fleet ? 'e.g. 12 Spiro Ekon, 4 Bajaj Boxer' : 'e.g. Spiro Ekon 450M1 or Bajaj Boxer BM150'} value={bike} onChange={(e) => setBike(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="b-problem">{fleet ? 'Tell us about your fleet (optional)' : "What's wrong?"}</label>
        <textarea id="b-problem" className="textarea" placeholder={fleet ? 'e.g. delivery bikes, about 120 km a day each, want monthly servicing' : 'e.g. Won\'t charge, loses power on hills, brakes squeal'} value={problem} onChange={(e) => setProblem(e.target.value)} />
      </div>
      <div className="form-2">
        <div className="field"><label htmlFor="b-date">{fleet ? 'Good day to talk (optional)' : 'Preferred day (optional)'}</label><input id="b-date" className="input" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field">
          <label htmlFor="b-slot">Time of day</label>
          <select id="b-slot" className="select" value={slot} onChange={(e) => setSlot(e.target.value as BookingSlot)}>
            <option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option>
          </select>
        </div>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? <><Spinner small /> Sending…</> : fleet ? 'Send fleet enquiry' : 'Request booking'}</button>
      <p className="xsmall muted" style={{ margin: 0 }}>{fleet ? 'Our team will call or WhatsApp you to talk about your fleet.' : 'This is a request. Our team will call or WhatsApp you to confirm the time.'}</p>
    </form>
  );
}
