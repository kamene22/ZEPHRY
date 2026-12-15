import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { bikeLabel, variantInfo } from '../lib/fitment';
import { productsForModel } from '../lib/landing';
import { waLink, waMessages } from '../lib/whatsapp';
import { Icon, WhatsAppIcon } from './Icon';
import type { Powertrain } from '../types';

/*
 * "Tap the part you need": a line drawing of an electric or a petrol commuter motorcycle.
 * The outline draws itself in when it scrolls into view (and again when you switch bike type).
 * Each hotspot is a button: the part glows gold and the panel offers that category's parts.
 * Riders who don't know a part's name can point at it instead. All drawing is in a 600×360 space;
 * colours come from CSS (.bd-*), so the same art works on any background.
 */

const R = { x: 150, y: 262 }; // rear axle
const F = { x: 470, y: 262 }; // front axle

const spokes = (c: { x: number; y: number }, r0: number, r1: number, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.3;
    return <line key={i} x1={c.x + r0 * Math.cos(a)} y1={c.y + r0 * Math.sin(a)} x2={c.x + r1 * Math.cos(a)} y2={c.y + r1 * Math.sin(a)} />;
  });
const holes = (c: { x: number; y: number }, r: number, n: number, d: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return <circle key={i} cx={c.x + r * Math.cos(a)} cy={c.y + r * Math.sin(a)} r={d} />;
  });

interface Spot { key: string; slug: string; label: string; at: [number, number]; art: ReactNode }
interface Bike { frame: ReactNode; spots: Spot[] }

// Parts both bikes share.
const frontTyre = <circle cx={F.x} cy={F.y} r="74" strokeWidth="9" />;
const rearTyre = <circle cx={R.x} cy={R.y} r="74" strokeWidth="9" />;
const tyres: Spot = { key: 'tyres', slug: 'wheels-tyres', label: 'Wheels & tyres', at: [F.x + 52, F.y + 52], art: <g>{frontTyre}{rearTyre}</g> };
const mirror: Spot = {
  key: 'mirror', slug: 'bodywork-accessories', label: 'Mirrors & bodywork', at: [430, 66],
  art: <g><path d="M440 92 L432 72" /><ellipse cx="430" cy="66" rx="9" ry="6" /></g>,
};
const headlight = (extra?: ReactNode): Spot => ({
  key: 'light', slug: 'lighting', label: 'Lights', at: [458, 128],
  art: <g><ellipse cx="458" cy="128" rx="11" ry="16" /><path d="M462 118 A9 12 0 0 1 462 138" />{extra}</g>,
});
const frontBrake: Spot = {
  key: 'brakes', slug: 'braking-systems', label: 'Brakes', at: [F.x, F.y],
  art: <g><circle cx={F.x} cy={F.y} r="30" />{holes(F, 20, 8, 2)}<circle cx={F.x} cy={F.y} r="8" /><rect x="490" y="230" width="15" height="28" rx="5" /></g>,
};

function wheelsAndForks() {
  return (
    <>
      <g strokeWidth="2.2"><circle cx={F.x} cy={F.y} r="56" />{spokes(F, 32, 56, 5)}</g>
      <g strokeWidth="2.2"><circle cx={R.x} cy={R.y} r="56" />{spokes(R, 30, 56, 5)}</g>
      <path d="M96 214 Q150 172 214 204" />
      <path d="M416 214 Q470 176 522 206" />
      <path d="M466 258 L428 128 M478 254 L440 124" strokeWidth="4" />
      <rect x="424" y="108" width="20" height="28" rx="5" />
      <path d="M420 100 L455 88" strokeWidth="3.5" />
    </>
  );
}

const ELECTRIC: Bike = {
  frame: (
    <g>
      {wheelsAndForks()}
      <path d="M436 130 L360 146 L292 156" strokeWidth="5" />
      <path d="M432 140 L330 214 L270 226" strokeWidth="5" />
      <path d="M270 226 L150 262" strokeWidth="6" />
      <path d="M292 156 L262 150 L200 144 L132 150" strokeWidth="3.5" />
      <rect x="196" y="126" width="134" height="18" rx="9" />
      <rect x="118" y="143" width="16" height="10" rx="3" />
      <rect x="276" y="210" width="30" height="16" rx="3" />
      <circle cx="270" cy="226" r="6" />
    </g>
  ),
  spots: [
    headlight(),
    {
      key: 'battery', slug: 'ev-charging-wiring', label: 'Battery, charging & wiring', at: [352, 180],
      art: <g><rect x="300" y="152" width="104" height="56" rx="8" /><path d="M316 152 v-7 h12 v7 M376 152 v-7 h12 v7" /><path d="M357 164 L344 183 H354 L348 198 L363 177 H353 Z" /></g>,
    },
    {
      key: 'motor', slug: 'ev-motors-controllers', label: 'Hub motor & controller', at: [R.x, R.y],
      art: <g><circle cx={R.x} cy={R.y} r="30" /><circle cx={R.x} cy={R.y} r="12" />{holes(R, 21, 6, 2.4)}<path d="M452 89 L468 83" strokeWidth="7" /></g>,
    },
    frontBrake,
    {
      key: 'shock', slug: 'suspension', label: 'Suspension', at: [228, 194],
      art: <g><path d="M240 150 L234.8 167.6 L239.9 174.9 L227 176.2 L236.8 185.4 L221.9 186.7 L233.7 196 L218.7 197.3 L230.6 206.5 L215.6 207.9 L227.5 217.1 L219.2 220.4 L214 238" /><circle cx="240" cy="150" r="5" /><circle cx="214" cy="238" r="5" /></g>,
    },
    tyres,
    mirror,
  ],
};

const PETROL: Bike = {
  frame: (
    <g>
      {wheelsAndForks()}
      <path d="M452 89 L468 83" strokeWidth="7" />
      {/* frame, fuel tank, seat, tail */}
      <path d="M436 138 L392 222" strokeWidth="5" />
      <path d="M304 150 C 322 126, 398 118, 432 130 L 424 164 C 392 172, 336 172, 308 166 Z" />
      <path d="M356 132 L362 128 L374 128" strokeWidth="2" />
      <path d="M302 160 L200 150 L132 150" strokeWidth="3.5" />
      <rect x="180" y="134" width="126" height="16" rx="8" />
      <path d="M300 262 L150 262" strokeWidth="6" />
      {/* engine block with cylinder fins */}
      <path d="M290 222 L392 222 L402 262 L382 288 L302 288 L284 262 Z" />
      <path d="M350 222 L392 222 L412 178 L372 170 Z" />
      <path d="M360 206 L400 212 M366 194 L405 200 M371 182 L409 188" strokeWidth="1.8" />
      {/* exhaust + silencer */}
      <path d="M384 286 C360 304, 300 306, 252 298" strokeWidth="4" />
      <rect x="146" y="286" width="108" height="18" rx="9" />
    </g>
  ),
  spots: [
    headlight(<rect x="118" y="143" width="16" height="10" rx="3" />),
    {
      key: 'engine', slug: 'engine-parts', label: 'Engine', at: [318, 252],
      art: <g><path d="M296 230 L340 230 L346 252 L340 270 L300 270 Z" /><circle cx="318" cy="250" r="7" /></g>,
    },
    {
      key: 'clutch', slug: 'clutch-components', label: 'Clutch', at: [364, 256],
      art: <g><circle cx="364" cy="256" r="17" /><circle cx="364" cy="256" r="6" />{holes({ x: 364, y: 256 }, 12, 5, 1.6)}</g>,
    },
    {
      key: 'chain', slug: 'chains-sprockets', label: 'Chain & sprockets', at: [228, 246],
      art: <g><circle cx={R.x} cy={R.y} r="24" /><circle cx="300" cy="262" r="10" /><path d="M150 238 L300 252 M150 286 L300 272" strokeDasharray="4 3" /></g>,
    },
    frontBrake,
    {
      key: 'shock', slug: 'suspension', label: 'Suspension', at: [224, 196],
      art: <g><path d="M236 152 L231 168 L236 175 L224 177 L233 185 L219 187 L230 195 L216 197 L227 205 L213 207 L224 215 L216 218 L212 240" /><circle cx="236" cy="152" r="5" /><circle cx="212" cy="240" r="5" /></g>,
    },
    {
      key: 'battery', slug: 'batteries', label: 'Battery', at: [256, 180],
      art: <g><rect x="244" y="160" width="44" height="38" rx="4" /><path d="M254 172 h8 M258 168 v8 M272 172 h8" /></g>,
    },
    {
      key: 'filter', slug: 'filters-lubricants', label: 'Oil & filters', at: [300, 196],
      art: <g><rect x="292" y="176" width="22" height="38" rx="6" /><path d="M296 186 h14 M296 194 h14 M296 202 h14" strokeWidth="1.6" /></g>,
    },
    {
      key: 'cables', slug: 'cables-controls', label: 'Cables & levers', at: [404, 150],
      art: <g><path d="M418 104 L432 114" strokeWidth="3.5" /><path d="M426 110 C 404 130, 400 160, 386 216" strokeWidth="1.8" /></g>,
    },
    {
      key: 'electrical', slug: 'electrical-components', label: 'Electrical', at: [216, 168],
      art: <g><rect x="196" y="160" width="30" height="18" rx="3" /><path d="M202 178 v8 M212 178 v8 M220 178 v8" strokeWidth="1.6" /></g>,
    },
    tyres,
    mirror,
  ],
};

const DRAWABLE = 'path, circle, rect, ellipse, line';

export function BikeDiagram({ compact }: { compact?: boolean }) {
  const { catalog, settings } = useStore();
  const { activeBike } = useGarage();
  const bike = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;
  const [mode, setMode] = useState<Powertrain>(bike?.variant.powertrain ?? 'electric');
  const [active, setActive] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  // A saved bike of the other type switches the diagram to match it.
  useEffect(() => { if (bike) setMode(bike.variant.powertrain); }, [bike?.variant.powertrain]); // eslint-disable-line react-hooks/exhaustive-deps

  const def = mode === 'electric' ? ELECTRIC : PETROL;
  const forBike = useMemo(() => (bike && bike.variant.powertrain === mode ? productsForModel(catalog, bike.model.id) : null), [catalog, bike, mode]);
  const info = useMemo(() => {
    const spot = def.spots.find((s) => s.key === active);
    if (!spot) return null;
    const cat = catalog.categories.find((c) => c.slug === spot.slug && c.active);
    const all = cat ? catalog.products.filter((p) => p.category_id === cat.id && !p.archived).length : 0;
    const mine = cat && forBike ? forBike.filter((p) => p.category_id === cat.id).length : 0;
    const to = !cat ? '/categories' : bike && mine ? `/motorcycles/${bike.manufacturer.slug}/${bike.model.slug}/${cat.slug}` : `/category/${cat.slug}`;
    return { spot, cat, all, mine, to };
  }, [active, def, catalog, forBike, bike]);

  // Draw-in: every outline gets pathLength=1 so one dash can sweep its whole length.
  useEffect(() => {
    const svg = svgRef.current, wrap = wrapRef.current;
    if (!svg || !wrap) return;
    const els = [...svg.querySelectorAll<SVGGeometryElement>(DRAWABLE)];
    els.forEach((el, i) => { el.setAttribute('pathLength', '1'); el.style.setProperty('--d', String(Math.min(i, 60) * 22)); });
    let t = 0;
    const draw = () => {
      wrap.classList.remove('drawn', 'done');
      void wrap.offsetWidth; // restart the transition
      wrap.classList.add('drawn');
      t = window.setTimeout(() => wrap.classList.add('done'), Math.min(els.length, 60) * 22 + 1300);
    };
    if (seen.current) { draw(); return () => clearTimeout(t); }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.current = true; draw(); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(wrap);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [mode]);

  const pick = (key: string) => setActive((k) => (k === key ? null : key));
  const onKey = (e: KeyboardEvent, key: string) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(key); } };
  const wa = waLink(settings.business.whatsapp, waMessages.photoHelp(activeBike ? bikeLabel(activeBike, catalog) : undefined));

  return (
    <div className={`bd${compact ? ' bd-compact' : ''}`}>
      <div className="bd-stage">
        <div className="bd-toggle" role="radiogroup" aria-label="Motorcycle type">
          {(['electric', 'petrol'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''}
              onClick={() => { setMode(m); setActive(null); }}>
              <Icon name={m === 'electric' ? 'bolt' : 'engine'} size={16} /> {m === 'electric' ? 'Electric' : 'Petrol'}
            </button>
          ))}
        </div>
        <div className="bd-draw" ref={wrapRef}>
          <svg ref={svgRef} key={mode} viewBox="0 0 600 360" className={`bd-svg${active ? ' has-active' : ''}`} role="group"
            aria-label={`${mode === 'electric' ? 'Electric' : 'Petrol'} motorcycle diagram. Choose a part to see matching spare parts.`}>
            <ellipse cx="310" cy="344" rx="250" ry="7" className="bd-shadow" />
            <g className="bd-frame">{def.frame}</g>
            {def.spots.map((s) => (
              <g key={s.key} className={`bd-part${active === s.key ? ' on' : ''}`} role="button" tabIndex={0}
                aria-label={s.label} aria-pressed={active === s.key} onClick={() => pick(s.key)} onKeyDown={(e) => onKey(e, s.key)}>
                {s.art}
                <circle className="bd-hit" cx={s.at[0]} cy={s.at[1]} r="24" />
                <circle className="bd-dot" cx={s.at[0]} cy={s.at[1]} r="6" />
              </g>
            ))}
          </svg>
        </div>
      </div>

      <div className="bd-panel" aria-live="polite">
        {info ? (
          <>
            <span className="bd-panel-icon"><Icon name={info.cat?.icon ?? 'box'} size={26} /></span>
            <h3>{info.spot.label}</h3>
            {info.cat?.description && <p className="muted">{info.cat.description}</p>}
            <p className="bd-count">
              {info.mine ? <><b>{info.mine}</b> part{info.mine === 1 ? '' : 's'} listed for your {bike!.manufacturer.name} {bike!.model.name}</>
                : info.all ? <><b>{info.all}</b> part{info.all === 1 ? '' : 's'} in {info.cat!.name}</> : 'No parts listed here yet. Ask us on WhatsApp.'}
            </p>
            <div className="row" style={{ gap: 10 }}>
              <Link to={info.to} className="btn btn-gold">Shop {info.spot.label.toLowerCase()}</Link>
              <a href={wa} className="btn btn-outline" target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Send a photo</a>
            </div>
          </>
        ) : (
          <>
            <h3>Tap it on the motorcycle.</h3>
            <p className="muted">Choose electric or petrol, then tap a gold dot to see matching parts.</p>
          </>
        )}
        <div className="chips bd-chips" aria-label="Parts">
          {def.spots.map((s) => (
            <button key={s.key} type="button" className={`chip${active === s.key ? ' on' : ''}`} aria-pressed={active === s.key} onClick={() => pick(s.key)}>{s.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
