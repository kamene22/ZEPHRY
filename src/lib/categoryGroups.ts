import type { Category } from '../types';

/**
 * Part categories grouped by the system of the motorcycle they belong to, electric drive first
 * (the shop's speciality). Keyed by category slug; a category not listed here (added later in admin)
 * falls into "Other parts", so nothing disappears.
 */
export const CATEGORY_GROUPS = [
  { key: 'electric', title: 'Electric drive', blurb: 'Hub motors, controllers, batteries, chargers and power wiring.',
    slugs: ['ev-motors-controllers', 'batteries', 'ev-charging-wiring'] },
  { key: 'engine', title: 'Engine and drivetrain', blurb: 'Engine internals, clutch, chains, sprockets, filters and oil.',
    slugs: ['engine-parts', 'clutch-components', 'chains-sprockets', 'filters-lubricants'] },
  { key: 'chassis', title: 'Brakes, wheels and chassis', blurb: 'Stopping, rolling, suspension and the frame that holds it together.',
    slugs: ['braking-systems', 'wheels-tyres', 'suspension', 'steering-frame'] },
  { key: 'electrics', title: 'Electrics, lighting and controls', blurb: 'Switches, lights, displays and the cables you ride with.',
    slugs: ['electrical-components', 'lighting', 'cables-controls'] },
  { key: 'body', title: 'Bodywork', blurb: 'Panels, mudguards, mirrors and accessories.',
    slugs: ['bodywork-accessories'] },
] as const;

export interface CategoryGroup { key: string; title: string; blurb: string; categories: Category[] }

/** Active categories in their groups, in group order; empty groups are left out. */
export function groupCategories(categories: Category[]): CategoryGroup[] {
  const active = categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order);
  const used = new Set<string>();
  const groups: CategoryGroup[] = CATEGORY_GROUPS.map((g) => {
    const cs = g.slugs.map((s) => active.find((c) => c.slug === s)).filter((c): c is Category => !!c);
    cs.forEach((c) => used.add(c.id));
    return { key: g.key, title: g.title, blurb: g.blurb, categories: cs };
  });
  const rest = active.filter((c) => !used.has(c.id));
  if (rest.length) groups.push({ key: 'other', title: 'Other parts', blurb: '', categories: rest });
  return groups.filter((g) => g.categories.length);
}
