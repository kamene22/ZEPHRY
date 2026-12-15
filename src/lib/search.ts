import type { Catalog, Product } from '../types';
import { variantSpec } from './fitment';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const compact = (s: string) => norm(s).replace(/[^a-z0-9]/g, '');

/** Builds a searchable text index per product (name, SKU, part/OEM numbers, brand, category, compatible bikes). */
export function buildIndex(c: Catalog) {
  const brand = new Map(c.brands.map((b) => [b.id, b.name]));
  const cat = new Map(c.categories.map((x) => [x.id, x.name]));
  const sub = new Map(c.subcategories.map((x) => [x.id, x.name]));
  const model = new Map(c.models.map((m) => [m.id, m]));
  const mf = new Map(c.manufacturers.map((m) => [m.id, m.name]));
  const variant = new Map(c.variants.map((v) => [v.id, v]));
  const idx = new Map<string, { text: string; codes: string[]; name: string }>();
  for (const p of c.products) {
    const bikes = p.fitments.filter((f) => f.status !== 'incompatible').map((f) => {
      const v = variant.get(f.variant_id); const m = v && model.get(v.model_id);
      return m ? `${mf.get(m.manufacturer_id)} ${m.name} ${variantSpec(v!)}${v!.powertrain === 'electric' ? ' ev e-bike electric' : ''}` : '';
    });
    idx.set(p.id, {
      name: norm(p.name),
      text: norm([p.name, p.sku, p.part_number, p.oem_number, brand.get(p.brand_id ?? ''), cat.get(p.category_id), sub.get(p.subcategory_id ?? ''), p.classification === 'oem' ? 'oem genuine original' : p.classification === 'aftermarket' ? 'aftermarket' : '', ...bikes, p.description].filter(Boolean).join(' ')),
      codes: [p.sku, p.part_number, p.oem_number].filter(Boolean).map((x) => compact(x!)),
    });
  }
  return idx;
}

/** Returns a relevance score (0 = no match). All query words must match. */
export function score(p: Product, q: string, idx: ReturnType<typeof buildIndex>): number {
  const e = idx.get(p.id);
  if (!e) return 0;
  const qc = compact(q);
  if (qc.length >= 3 && e.codes.some((c) => c === qc)) return 1000;
  let s = 0;
  if (qc.length >= 3 && e.codes.some((c) => c.includes(qc))) s += 300;
  const words = norm(q).split(/\s+/).filter(Boolean);
  for (const w of words) {
    const stem = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
    if (!e.text.includes(stem)) return s >= 300 ? s : 0;
    s += e.name.includes(stem) ? 20 : 5;
    if (e.name.startsWith(stem)) s += 10;
  }
  return s;
}
