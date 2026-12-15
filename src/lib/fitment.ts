import type { Catalog, Compatibility, GarageBike, Manufacturer, MotoModel, Product, Variant } from '../types';

/**
 * Compatibility is only ever derived from structured fitment records.
 * - confirmed: a verified fitment record exists for the bike's variant and year.
 * - possible:  a record exists but is marked unverified.
 * - not:       an explicit "incompatible" record, or the product's fitment list is marked complete and the bike is absent.
 * - unknown:   no data either way. Never assumed to fit.
 */
export function compatibilityFor(product: Product, bike: GarageBike | null, variants: Variant[]): Compatibility | null {
  if (!bike) return null;
  const variant = variants.find((v) => v.id === bike.variant_id);
  const f = product.fitments.find((x) => x.variant_id === bike.variant_id);
  const yearOk = variant ? bike.year >= variant.year_from && (variant.year_to == null || bike.year <= variant.year_to) : false;
  if (f) {
    if (f.status === 'incompatible') return 'not';
    if (f.status === 'confirmed' && yearOk) return 'confirmed';
    return 'possible';
  }
  return product.fitment_complete ? 'not' : 'unknown';
}

export const COMPAT_LABEL: Record<Compatibility, string> = {
  confirmed: 'Confirmed fit',
  possible: 'May fit, verification required',
  not: 'Not compatible',
  unknown: 'Fitment information unavailable',
};

export interface VariantInfo { variant: Variant; model: MotoModel; manufacturer: Manufacturer }

export function variantInfo(variantId: string, c: Pick<Catalog, 'variants' | 'models' | 'manufacturers'>): VariantInfo | null {
  const variant = c.variants.find((v) => v.id === variantId);
  if (!variant) return null;
  const model = c.models.find((m) => m.id === variant.model_id);
  if (!model) return null;
  const manufacturer = c.manufacturers.find((m) => m.id === model.manufacturer_id);
  if (!manufacturer) return null;
  return { variant, model, manufacturer };
}

export const yearRange = (v: Variant) => `${v.year_from}–${v.year_to ?? 'present'}`;

/** "150cc" for petrol bikes; "Electric · 4.5 kW" (or just "Electric") for electric ones. */
export const variantSpec = (v: Variant) =>
  v.powertrain === 'electric' ? `Electric${v.motor_kw ? ` · ${v.motor_kw} kW` : ''}` : `${v.engine_cc}cc`;

/** Groups variants by engine/motor for the selectors. Electric options sort first. */
export const variantKey = (v: Variant) => (v.powertrain === 'electric' ? `ev-${v.motor_kw ?? ''}` : `cc-${v.engine_cc}`);
export const variantOrder = (a: Variant, b: Variant) =>
  Number(a.powertrain !== 'electric') - Number(b.powertrain !== 'electric') || (a.engine_cc ?? a.motor_kw ?? 0) - (b.engine_cc ?? b.motor_kw ?? 0);

export function bikeLabel(bike: GarageBike, c: Pick<Catalog, 'variants' | 'models' | 'manufacturers'>): string {
  const info = variantInfo(bike.variant_id, c);
  if (!info) return 'Unknown motorcycle';
  return `${info.manufacturer.name} ${info.model.name} ${variantSpec(info.variant)} (${bike.year})`;
}

/** Years available for a variant, capped at the current year. */
export function variantYears(v: Variant): number[] {
  const end = v.year_to ?? new Date().getFullYear();
  const out: number[] = [];
  for (let y = end; y >= v.year_from; y--) out.push(y);
  return out;
}

/** Variant ids for a manufacturer / model / cc ('ev' = any electric) selection — used for filtering the shop. */
export function matchingVariantIds(
  c: Pick<Catalog, 'variants' | 'models'>,
  f: { manufacturerId?: string; modelId?: string; cc?: number | 'ev'; year?: number },
): Set<string> | null {
  if (!f.manufacturerId && !f.modelId && !f.cc && !f.year) return null;
  const modelIds = new Set(
    c.models.filter((m) => (!f.manufacturerId || m.manufacturer_id === f.manufacturerId) && (!f.modelId || m.id === f.modelId)).map((m) => m.id),
  );
  return new Set(
    c.variants
      .filter(
        (v) =>
          modelIds.has(v.model_id) &&
          (!f.cc || (f.cc === 'ev' ? v.powertrain === 'electric' : v.engine_cc === f.cc)) &&
          (!f.year || (f.year >= v.year_from && (v.year_to == null || f.year <= v.year_to))),
      )
      .map((v) => v.id),
  );
}
