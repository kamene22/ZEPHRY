// Files live in public/photos/<name>-<width>.webp; sources are listed in PHOTO-CREDITS.md.
// `shop-*` photos are Zephyr Tai's own (workshop and shop entrance, taken December 2026).
// The rest are licence-free stock photos (Unsplash License): illustrative only, NOT Zephyr Tai's stock,
// staff or premises. Replace them with the business's own photos when available.
// `pos` is the object-position that keeps the subject in frame when a slot crops the photo.

export interface PhotoInfo { widths: [large: number, small: number]; alt: string; pos?: string }

export const PHOTOS = {
  'hero-electric': { widths: [1920, 900], alt: 'Electric motorcycle in a dark studio' },
  'bike-electric': { widths: [1200, 640], alt: 'Electric motorcycle, side view' },
  'bike-petrol': { widths: [1200, 640], alt: 'Riders on a petrol motorcycle on a Kenyan road' },
  'repair-ev-charging': { widths: [1200, 640], alt: 'Electric scooter connected to a wall charger' },
  'repair-ev-motor': { widths: [1200, 640], alt: 'Handlebar controls and display of an electric two-wheeler' },
  'parts-brakes': { widths: [1200, 640], alt: 'Motorcycle front disc brake' },
  'about-riders': { widths: [1600, 800], alt: 'Two riders on a motorcycle on a dirt road' },
  'about-rider': { widths: [1200, 640], alt: 'Motorcycle rider waiting at a roadside stage' },
  'hero-ride': { widths: [1600, 620], alt: 'Two riders on motorcycles at sunset' },
  // Zephyr Tai's own photos
  'shop-front': { widths: [370, 370], alt: 'The Zephyr Tai entrance at night, Rehema College House', pos: '50% 55%' },
  'shop-technician': { widths: [576, 400], alt: 'A Zephyr Tai technician working on a delivery motorcycle in our workshop', pos: '50% 32%' },
  'shop-floor': { widths: [546, 400], alt: 'Motorcycles in for work on our workshop floor', pos: '50% 72%' },
  'shop-brake': { widths: [576, 400], alt: 'Fitting a front brake lever in our workshop', pos: '50% 38%' },
  'shop-wheel': { widths: [576, 400], alt: "Working on a motorcycle's rear wheel in our workshop", pos: '45% 50%' },
  'shop-wiring': { widths: [1024, 640], alt: 'Checking the wiring under a motorcycle seat in our workshop' },
  // Banners: three of our own workshop shots side by side (the middle one is what phones show)
  'shop-banner-repairs': { widths: [1600, 800], alt: 'Zephyr Tai technicians at work on motorcycles in our workshop', pos: '50% 30%' },
  'shop-banner-fleet': { widths: [1600, 800], alt: 'Delivery motorcycles in for work at the Zephyr Tai workshop', pos: '50% 40%' },
  'shop-banner-about': { widths: [1600, 800], alt: 'Inside the Zephyr Tai workshop, Nairobi CBD', pos: '50% 30%' },
  'shop-throttle': { widths: [1200, 640], alt: 'Throttle grip and ride-mode switch of a motorcycle in our workshop', pos: '40% 50%' },
} satisfies Record<string, PhotoInfo>;

export type PhotoName = keyof typeof PHOTOS;

/** src / srcSet for a photo; `sizes` tells the browser how wide it is drawn. */
export function photoProps(name: PhotoName, sizes = '100vw') {
  const { widths: [lg, sm], alt, pos } = PHOTOS[name] as PhotoInfo;
  const srcSet = lg === sm ? `/photos/${name}-${sm}.webp ${sm}w` : `/photos/${name}-${sm}.webp ${sm}w, /photos/${name}-${lg}.webp ${lg}w`;
  return { src: `/photos/${name}-${sm}.webp`, srcSet, sizes, alt, ...(pos ? { style: { objectPosition: pos } } : {}) };
}

// Category banners: public/photos/categories/<category slug>-<960|480>.webp (16:10).
// Keyed by category slug; a category without a photo here shows its icon instead.
export const CATEGORY_PHOTOS = new Set([
  'ev-motors-controllers', 'ev-charging-wiring', 'engine-parts', 'braking-systems', 'chains-sprockets', 'electrical-components',
  'batteries', 'suspension', 'filters-lubricants', 'cables-controls', 'wheels-tyres', 'steering-frame', 'bodywork-accessories', 'clutch-components', 'lighting',
]);

export function categoryPhotoProps(slug: string, name: string, sizes = '(max-width: 700px) 50vw, 25vw') {
  if (!CATEGORY_PHOTOS.has(slug)) return null;
  const base = `/photos/categories/${slug}`;
  return { src: `${base}-480.webp`, srcSet: `${base}-480.webp 480w, ${base}-960.webp 960w`, sizes, alt: `${name}, illustrative photo` };
}


// ── Slideshows ──────────────────────────────────────────────────────────
export interface Slide { src: string; srcSet: string; alt: string; pos?: string }

const CATEGORY_ALT: Record<string, string> = {
  'ev-motors-controllers': 'Electric motor windings', 'ev-charging-wiring': 'Electric scooter at a wall charger',
  'engine-parts': 'Motorcycle engine casing', 'braking-systems': 'Motorcycle disc brake and calliper',
  'chains-sprockets': 'Motorcycle chain and rear sprocket', 'electrical-components': 'Coloured motorcycle wiring',
  batteries: 'Motorcycle battery and terminals', suspension: 'Motorcycle rear shock absorber', 'filters-lubricants': 'Workshop shelf with oils and lubricants',
  'cables-controls': 'Motorcycle handlebar controls and cables', 'wheels-tyres': 'Motorcycle front wheel and tyre',
  'steering-frame': 'Electric motorcycle, side view', 'bodywork-accessories': 'Motorcycle mirror and bodywork',
  'clutch-components': 'Motorcycle clutch lever', lighting: 'Motorcycle headlight',
};

/** One slide: a named stock photo, or `cat:<category slug>` for a category photo. Illustrative only. */
export function slide(key: PhotoName | `cat:${string}`): Slide {
  if (key.startsWith('cat:')) {
    const slug = key.slice(4), base = `/photos/categories/${slug}`;
    return { src: `${base}-480.webp`, srcSet: `${base}-480.webp 480w, ${base}-960.webp 960w`, alt: `${CATEGORY_ALT[slug] ?? slug}, illustrative photo` };
  }
  const { src, srcSet, alt } = photoProps(key as PhotoName);
  return { src, srcSet, alt, pos: (PHOTOS[key as PhotoName] as PhotoInfo).pos };
}
export const slides = (...keys: (PhotoName | `cat:${string}`)[]) => keys.map(slide);
