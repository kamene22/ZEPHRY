import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { BikeSelector } from '../components/BikeSelector';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { PageHead } from '../components/ui';
import { bikeLabel, compatibilityFor } from '../lib/fitment';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';
import { seo } from '../lib/landing';

export default function Garage() {
  const { catalog, settings } = useStore();
  const { bikes, activeBike, setActive, removeBike, updateBike } = useGarage();
  const [editing, setEditing] = useState<string | null>(null);
  const [reg, setReg] = useState('');
  const [nick, setNick] = useState('');
  useSeo({ ...seo.garage(), path: '/garage' });

  const counts = (bikeId: string) => {
    const b = bikes.find((x) => x.id === bikeId)!;
    let confirmed = 0, possible = 0;
    for (const p of catalog.products) {
      const c = compatibilityFor(p, b, catalog.variants);
      if (c === 'confirmed') confirmed++; else if (c === 'possible') possible++;
    }
    return { confirmed, possible };
  };

  return (
    <>
      <PageHead title="My garage" crumbs={[{ label: 'Home', to: '/' }, { label: 'My garage' }]}
        sub="Save your motorcycles to see which parts fit. Your garage is saved on this device, and to your account when you sign in." />
      <div className="container" style={{ padding: '32px 20px 72px' }}>
        {bikes.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: '1.35rem' }}>Your motorcycles</h2>
            <div className="garage-list">
              {bikes.map((b) => {
                const { confirmed, possible } = counts(b.id);
                const on = activeBike?.id === b.id;
                return (
                  <div key={b.id} className={`bike-card${on ? ' on' : ''}`}>
                    <div className="bike-icon"><Icon name="bike" /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ color: 'var(--navy)', fontFamily: 'var(--font-head)', fontSize: '1.08rem' }}>{b.nickname || bikeLabel(b, catalog)}</strong>
                      {b.nickname && <div className="small muted">{bikeLabel(b, catalog)}</div>}
                      {b.registration && <div className="xsmall muted">Reg. {b.registration}</div>}
                      <div className="xsmall" style={{ marginTop: 4 }}><span className="tag tag-ok">{confirmed} confirmed</span> <span className="tag tag-warn">{possible} to verify</span></div>
                      {editing === b.id ? (
                        <div className="stack" style={{ marginTop: 10 }}>
                          <input className="input" placeholder="Nickname (optional)" value={nick} onChange={(e) => setNick(e.target.value)} />
                          <input className="input" placeholder="Registration, e.g. KMxx 123A (optional)" value={reg} onChange={(e) => setReg(e.target.value.toUpperCase())} />
                          <div className="row"><button className="btn btn-navy btn-sm" onClick={() => { updateBike(b.id, { nickname: nick.trim() || null, registration: reg.trim() || null }); setEditing(null); }}>Save</button><button className="btn-text small" onClick={() => setEditing(null)}>Cancel</button></div>
                        </div>
                      ) : (
                        <div className="row" style={{ marginTop: 10, gap: 14 }}>
                          {on ? <Link to="/shop?fit=1" className="btn btn-gold btn-sm">Shop parts</Link> : <button className="btn btn-outline btn-sm" onClick={() => setActive(b.id)}>Select</button>}
                          <button className="btn-text small" onClick={() => { setEditing(b.id); setNick(b.nickname ?? ''); setReg(b.registration ?? ''); }}>Edit details</button>
                          <button className="btn-text small" style={{ color: 'var(--bad)' }} onClick={() => removeBike(b.id)}>Remove</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="selector">
          <h2 style={{ fontSize: '1.35rem' }}>{bikes.length ? 'Add another motorcycle' : 'Add your motorcycle'}</h2>
          <p className="muted">We only show a part as a confirmed fit when our fitment records say so.</p>
          <BikeSelector submitLabel="Save & find parts" />
        </section>

        <section className="split" style={{ marginTop: 48, alignItems: 'start' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem' }}>How we show compatibility</h2>
            <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
              <li><span className="tag tag-ok"><Icon name="check" size={12} strokeWidth={2} /> Confirmed fit</span> <span className="small">Verified by our team for your model, engine and year.</span></li>
              <li><span className="tag tag-warn"><Icon name="alert" size={12} strokeWidth={2} /> May fit, verification required</span> <span className="small">A record exists but hasn't been verified yet. Ask us before buying.</span></li>
              <li><span className="tag tag-bad"><Icon name="x" size={12} strokeWidth={2} /> Not compatible</span> <span className="small">Our records say this part does not fit.</span></li>
              <li><span className="tag tag-info"><Icon name="info" size={12} strokeWidth={2} /> Fitment information unavailable</span> <span className="small">We don't have data for your bike yet.</span></li>
            </ul>
          </div>
          <div className="help-box">
            <span style={{ color: '#1c8a4c' }}><WhatsAppIcon size={26} /></span>
            <div>
              <p><b>Need help confirming fitment?</b> Send us a photo of your motorcycle or existing part.</p>
              <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(settings.business.whatsapp, waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined))}>Chat on WhatsApp</a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
