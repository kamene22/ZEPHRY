import type { Catalog, Product } from '../types';
import { variantSpec } from './fitment';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const compact = (s: string) => norm(s).replace(/[^a-z0-9]/g, '');

/**
 * Other names riders use for the same part (English variants, everyday names and common Swahili words).
 * Each group is matched both ways: searching any word finds parts named with any other word in its group.
 */
const SYNONYM_GROUPS = [
  ['tyre', 'tire', 'tairi'], ['tube', 'tubeless'], ['fender', 'mudguard'],
  ['indicator', 'signal', 'blinker', 'winker', 'turn'], ['headlight', 'headlamp', 'head light', 'head lamp'], ['lamp', 'light', 'taa'],
  ['bulb', 'globe'], ['mirror', 'rearview', 'kioo'], ['shock', 'absorber', 'suspension', 'shocks'],
  ['brake', 'breki'], ['pad', 'pads'], ['shoe', 'liner', 'lining'], ['chain', 'mnyororo'],
  ['footrest', 'footpeg', 'foot rest', 'peg'], ['battery', 'betri'], ['charger', 'charging'], ['horn', 'honi'],
  ['seat', 'kiti'], ['stand', 'kickstand'], ['handlebar', 'handle'], ['cable', 'wire'], ['throttle', 'accelerator'],
  ['speedometer', 'display', 'dashboard', 'meter'], ['carburetor', 'carburettor', 'carb'], ['aluminum', 'aluminium'],
  ['rim', 'wheel'], ['bearing', 'bearings'], ['seal', 'sealing', 'gasket'],
].map((g) => g.map(norm));
const SYNONYMS = new Map<string, string[]>();
for (const g of SYNONYM_GROUPS) for (const w of g) SYNONYMS.set(w, [...new Set([...(SYNONYMS.get(w) ?? []), ...g])]);

/** True when a and b differ by at most `max` edits (insert, delete or change a letter). */
function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** Builds a searchable text index per product (name, SKU, part/OEM numbers, brand, category, compatible bikes). */
export function buildIndex(c: Catalog) {
  const brand = new Map(c.brands.map((b) => [b.id, b.name]));
  const cat = new Map(c.categories.map((x) => [x.id, x.name]));
  const sub = new Map(c.subcategories.map((x) => [x.id, x.name]));
  const model = new Map(c.models.map((m) => [m.id, m]));
  const mf = new Map(c.manufacturers.map((m) => [m.id, m.name]));
  const variant = new Map(c.variants.map((v) => [v.id, v]));
  const idx = new Map<string, { text: string; codes: string[]; name: string; words: string[] }>();
  for (const p of c.products) {
    const bikes = p.fitments.filter((f) => f.status !== 'incompatible').map((f) => {
      const v = variant.get(f.variant_id); const m = v && model.get(v.model_id);
      return m ? `${mf.get(m.manufacturer_id)} ${m.name} ${variantSpec(v!)}${v!.powertrain === 'electric' ? ' ev e-bike electric' : ''}` : '';
    });
    const text = norm([p.name, p.sku, p.part_number, p.oem_number, brand.get(p.brand_id ?? ''), cat.get(p.category_id), sub.get(p.subcategory_id ?? ''), p.classification === 'oem' ? 'oem genuine original' : p.classification === 'aftermarket' ? 'aftermarket' : '', ...bikes, p.description].filter(Boolean).join(' '));
    idx.set(p.id, {
      name: norm(p.name), text, words: [...new Set(text.split(/[^a-z0-9]+/).filter((w) => w.length >= 3))],
      codes: [p.sku, p.part_number, p.oem_number].filter(Boolean).map((x) => compact(x!)),
    });
  }
  return idx;
}

/**
 * Returns a relevance score (0 = no match). Every query word must match: exactly, by another name for the
 * same part (SYNONYM_GROUPS), or, for words of 5+ letters, with a small typo ("sprokect", "brakes").
 */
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
    if (e.text.includes(stem)) {
      s += e.name.includes(stem) ? 20 : 5;
      if (e.name.startsWith(stem)) s += 10;
      continue;
    }
    const alt = (SYNONYMS.get(w) ?? SYNONYMS.get(stem) ?? []).find((a) => e.text.includes(a));
    if (alt) { s += e.name.includes(alt) ? 14 : 4; continue; }
    // Typos only in words (never in sizes or part numbers), and only in longer words where a slip can't make another word.
    const max = /\d/.test(stem) ? 0 : stem.length >= 8 ? 2 : stem.length >= 5 ? 1 : 0;
    if (max && e.words.some((t) => near(stem, t.slice(0, stem.length + max), max) || near(stem, t, max))) { s += 3; continue; }
    return s >= 300 ? s : 0;
  }
  return s;
}
