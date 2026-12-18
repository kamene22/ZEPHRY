import type { Catalog, Product } from '../types';

/**
 * Related parts worked out from the catalogue when staff have not linked any: parts of the same type
 * (subcategory, else category) that fit the same motorcycles, in-stock first. Nothing is invented: it
 * only uses the category and fitment records already on each product.
 */
export function similarParts(p: Product, c: Catalog, n = 4): Product[] {
  const models = (x: Product) => new Set(x.fitments.filter((f) => f.status !== 'incompatible')
    .map((f) => c.variants.find((v) => v.id === f.variant_id)?.model_id).filter(Boolean));
  const mine = models(p);
  const sameType = (x: Product) => (p.subcategory_id ? x.subcategory_id === p.subcategory_id : x.category_id === p.category_id);
  return c.products
    .filter((x) => x.id !== p.id && !x.archived && sameType(x))
    .map((x) => {
      const shared = [...models(x)].filter((m) => mine.has(m)).length;
      return { x, score: (shared ? 4 : 0) + (x.stock > 0 ? 2 : 0) + (x.images.length ? 1 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.x.name.localeCompare(b.x.name))
    .slice(0, n).map((r) => r.x);
}

/** Other kinds of part listed for a motorcycle model (used for "More parts for your bike"). */
export function moreForModel(p: Product, c: Catalog, modelId: string, n = 4): Product[] {
  const variants = new Set(c.variants.filter((v) => v.model_id === modelId).map((v) => v.id));
  return c.products
    .filter((x) => x.id !== p.id && !x.archived && x.category_id !== p.category_id && x.stock > 0
      && x.fitments.some((f) => f.status !== 'incompatible' && variants.has(f.variant_id)))
    .sort((a, b) => Number(b.fitments.some((f) => f.status === 'confirmed')) - Number(a.fitments.some((f) => f.status === 'confirmed')) || a.name.localeCompare(b.name))
    .slice(0, n);
}
