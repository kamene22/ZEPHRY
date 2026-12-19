import type { BusinessSettings } from '../types';

/** Zephyr Tai's social media pages (confirmed December 2026). Used when the saved settings predate these fields. */
export const DEFAULT_SOCIAL = {
  instagram: 'https://www.instagram.com/zephyrtai.ke/',
  facebook: 'https://www.facebook.com/profile.php?id=61593548168963',
} as const;

export type SocialKey = keyof typeof DEFAULT_SOCIAL;

export interface SocialLink { key: SocialKey; label: string; handle: string; url: string }

/** The page URL from settings; a field never saved falls back to the default, an emptied one hides the link. */
export const socialUrl = (b: BusinessSettings, key: SocialKey) => (b[key] ?? DEFAULT_SOCIAL[key]).trim();

/** Instagram handle from its URL ("@zephyrtai.ke"); Facebook pages are shown by name. */
function handleFor(key: SocialKey, url: string, name: string) {
  if (key === 'instagram') {
    const m = url.match(/instagram\.com\/([^/?#]+)/i);
    if (m) return `@${m[1]}`;
  }
  return name;
}

export function socialLinks(b: BusinessSettings): SocialLink[] {
  return (['instagram', 'facebook'] as const)
    .map((key) => ({ key, url: socialUrl(b, key) }))
    .filter((x) => /^https?:\/\//i.test(x.url))
    .map(({ key, url }) => ({ key, url, label: key === 'instagram' ? 'Instagram' : 'Facebook', handle: handleFor(key, url, b.business_name) }));
}
