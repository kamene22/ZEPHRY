import type { ImportRow } from '../types';

/** RFC 4180-style CSV parser (quotes, escaped quotes, CRLF). First row is the header. */
export function parseCsv(text: string): ImportRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (!nonEmpty.length) return [];
  const header = nonEmpty[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return nonEmpty.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

export const CSV_TEMPLATE_COLUMNS = [
  'sku', 'name', 'category', 'subcategory', 'brand', 'classification', 'price', 'stock', 'low_stock_threshold',
  'oem_number', 'part_number', 'description', 'warranty', 'featured', 'fits', 'specs', 'fitting_price',
];

export const CSV_TEMPLATE = `${CSV_TEMPLATE_COLUMNS.join(',')}
ZT-BRK-001,Front brake pads,Braking Systems,Brake Pads,Your Brand,aftermarket,850,12,3,,BP-123,"Front disc brake pads.",,yes,"Bajaj|Boxer BM150|150|2016",Material=Semi-metallic;Position=Front
`;

/** "Make|Model|cc|year;Make|Model|cc|year" → fitment hints. For electric bikes put "ev" (or leave blank) in the cc slot. */
export function parseFits(s: string): { make: string; model: string; cc: number | null; year: number | null }[] {
  if (!s) return [];
  return s.split(';').map((part) => {
    const [make = '', model = '', cc = '', year = ''] = part.split('|').map((x) => x.trim());
    return { make, model, cc: /^\d+$/.test(cc) ? Number(cc) : null, year: /^\d{4}$/.test(year) ? Number(year) : null };
  }).filter((f) => f.make && f.model);
}

export function parseSpecs(s: string): { label: string; value: string }[] {
  if (!s) return [];
  return s.split(';').map((p) => {
    const i = p.indexOf('=');
    return i > 0 ? { label: p.slice(0, i).trim(), value: p.slice(i + 1).trim() } : null;
  }).filter((x): x is { label: string; value: string } => !!x && !!x.label);
}
