import { useEffect } from 'react';

const SITE = (import.meta.env.VITE_SITE_URL as string | undefined) ?? '';

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.content = value;
}

// Demo builds (no live database) must never be indexed — matches scripts/prerender.mjs.
const DEMO = !import.meta.env.VITE_SUPABASE_URL;

/**
 * Sets title, description, canonical URL, Open Graph tags and optional JSON-LD structured data for the current page.
 * Pass `skip` while the page's data is still loading, so the prerendered tags stay in place until the real values are known.
 */
export function useSeo(opts: { title: string; description?: string; path?: string; image?: string; jsonLd?: object | null; noindex?: boolean; skip?: boolean }) {
  const { title, description, path, image, jsonLd, skip } = opts;
  const noindex = opts.noindex || DEMO;
  const ld = jsonLd ? JSON.stringify(jsonLd) : '';
  useEffect(() => {
    if (skip) return;
    const full = title.includes('Zephyr Tai') ? title : `${title} | Zephyr Tai`;
    document.title = full;
    if (description) { setMeta('name', 'description', description); setMeta('property', 'og:description', description); }
    setMeta('property', 'og:title', full);
    setMeta('property', 'og:type', 'website');
    setMeta('name', 'robots', noindex ? 'noindex,nofollow' : 'index,follow');
    if (image) setMeta('property', 'og:image', image);
    const url = (SITE || location.origin) + (path ?? location.pathname);
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = url;
    setMeta('property', 'og:url', url);
    let script = document.getElementById('ld-json') as HTMLScriptElement | null;
    if (ld) {
      if (!script) { script = document.createElement('script'); script.type = 'application/ld+json'; script.id = 'ld-json'; document.head.appendChild(script); }
      script.textContent = ld;
    } else script?.remove();
  }, [title, description, path, image, ld, noindex, skip]);
}

export const siteUrl = () => SITE || location.origin;
