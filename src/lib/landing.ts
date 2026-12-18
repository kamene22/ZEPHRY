// Page titles, descriptions and landing-page logic shared by the app (useSeo) and the
// build-time prerender script (scripts/prerender.mjs), so link previews match the live page.
// Keep this file free of runtime imports: Node loads it directly during the build.
import type { Brand, Catalog, Category, Manufacturer, MotoModel, Product } from '../types';

export type PageSeo = { title: string; description: string };

const ksh = (n: number) => `KSh ${Math.round(n).toLocaleString('en-KE')}`;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Products that have a non-"incompatible" fitment record for any variant of this model. */
export function productsForModel(catalog: Pick<Catalog, 'variants' | 'products'>, modelId: string): Product[] {
  const vids = new Set(catalog.variants.filter((v) => v.model_id === modelId).map((v) => v.id));
  return catalog.products.filter((p) => !p.archived && p.fitments.some((f) => f.status !== 'incompatible' && vids.has(f.variant_id)));
}

/** Active categories that have at least one part listed for this model, with counts — the model × category landing pages. */
export function categoriesForModel(catalog: Pick<Catalog, 'variants' | 'products' | 'categories'>, modelId: string): { category: Category; count: number }[] {
  const ps = productsForModel(catalog, modelId);
  return catalog.categories
    .filter((c) => c.active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((category) => ({ category, count: ps.filter((p) => p.category_id === category.id).length }))
    .filter((x) => x.count > 0);
}

export const seo = {
  home: (): PageSeo => ({
    title: 'Zephyr Tai | Electric & Petrol Motorcycle Parts and Repairs, Nairobi',
    description: 'Spare parts and repairs for electric and petrol motorcycles in Nairobi CBD. Check fitment for your bike, pay with M-Pesa, collect or get delivery.',
  }),
  shop: (): PageSeo => ({
    title: 'Shop Motorcycle Spare Parts in Kenya',
    description: 'Browse motorcycle spare parts by category, brand and motorcycle. Check fitment and stock, pay with M-Pesa.',
  }),
  category: (c: Category): PageSeo => ({
    title: `${c.name}: Motorcycle Parts in Kenya`,
    description: c.description ?? `${c.name} for motorcycles in Kenya. Check fitment for your bike, see availability and pay with M-Pesa.`,
  }),
  model: (mf: Manufacturer, m: MotoModel): PageSeo => ({
    title: `${mf.name} ${m.name} Spare Parts in Kenya`,
    description: `Spare parts for the ${mf.name} ${m.name} with fitment information, M-Pesa payment and collection in Nairobi CBD or delivery.`,
  }),
  modelCategory: (mf: Manufacturer, m: MotoModel, c: Category): PageSeo => ({
    title: `${c.name} for ${mf.name} ${m.name} in Kenya`,
    description: `${c.name} for the ${mf.name} ${m.name}. Check fitment for your engine size and year, see availability, pay with M-Pesa and collect in Nairobi CBD or get delivery.`,
  }),
  product: (p: Product, brand?: Brand | null): PageSeo => ({
    title: `${p.name}${brand ? ` (${brand.name})` : ''}`,
    description: clip(`${p.name}. ${ksh(p.price)}. SKU ${p.sku}. ${p.description}`, 200),
  }),
  motorcycles: (): PageSeo => ({ title: 'Motorcycle Models: Spare Parts by Bike', description: 'Find spare parts for Bajaj, TVS, Honda and Yamaha motorcycles in Kenya.' }),
  categories: (): PageSeo => ({ title: 'Motorcycle Part Categories', description: 'Brakes, chains and sprockets, electrical, batteries, suspension, filters, cables, tyres and more.' }),
  fleet: (): PageSeo => ({
    title: 'Fleet Servicing and Parts Supply',
    description: 'Servicing, repairs and spare parts supply for business motorcycle fleets, electric and petrol, from Zephyr Tai in Nairobi CBD.',
  }),
  about: (): PageSeo => ({ title: 'About Zephyr Tai', description: 'Zephyr Tai supplies spare parts and repairs for electric and petrol motorcycles at Rehema College House, Nairobi CBD.' }),
  contact: (): PageSeo => ({ title: 'Contact & Customer Support', description: 'Contact Zephyr Tai on WhatsApp or by phone, or visit Rehema College House, Nairobi CBD.' }),
  repairs: (): PageSeo => ({
    title: 'Electric & Petrol Motorcycle Repairs in Nairobi',
    description: 'Book electric motorcycle battery, charging, motor and controller repairs, general servicing and petrol engine repairs at Zephyr Tai, Nairobi CBD.',
  }),
  garage: (): PageSeo => ({ title: 'My Garage: Motorcycle Compatibility', description: 'Save your motorcycles and find spare parts with confirmed fitment.' }),
};

/** schema.org Product data for a product page. */
export function productJsonLd(p: Product, site: string, brand?: Brand | null, category?: Category | null) {
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku, mpn: p.part_number ?? p.oem_number ?? undefined,
    description: p.description, brand: brand ? { '@type': 'Brand', name: brand.name } : undefined, category: category?.name,
    image: p.images.map((i) => i.url),
    offers: {
      '@type': 'Offer', priceCurrency: 'KES', price: p.price, url: `${site}/parts/${p.slug}`,
      availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: 'Zephyr Tai' },
    },
  };
}
