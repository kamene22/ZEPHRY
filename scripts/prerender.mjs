// Build-time prerender: runs after `vite build` (see package.json "build").
//
// Writes a ready-made HTML file for every public page — home, shop, categories, motorcycle models,
// motorcycle × category landing pages, products and info pages — each with its own <title>,
// description, canonical URL, Open Graph / Twitter tags (WhatsApp & Facebook link previews),
// JSON-LD, and readable page content. The React app then loads and takes over as usual.
// Also writes sitemap.xml and robots.txt, and app.html (the plain shell used for every other URL).
//
// Data: the live Supabase database when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set;
// otherwise the demo catalogue, in which case every page is marked noindex so sample data never
// reaches Google. Prices in previews are as at build time — rebuild after price changes (DEPLOYMENT.md).
//
// Requires Node 22.18+ (loads TypeScript files from src/ directly).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categoriesForModel, productJsonLd, productsForModel, seo } from '../src/lib/landing.ts';
import { REPAIR_SERVICES } from '../src/lib/repairs.ts';

const DIST = new URL('../dist/', import.meta.url);

// ── Environment (Vite reads .env files itself; this script has to) ──────────────────────────────
for (const f of ['.env', '.env.production', '.env.local', '.env.production.local']) {
  const p = new URL(`../${f}`, import.meta.url);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const SUPA_URL = process.env.VITE_SUPABASE_URL;
const SUPA_KEY = process.env.VITE_SUPABASE_ANON_KEY;
const LIVE = !!(SUPA_URL && SUPA_KEY);
let SITE = process.env.VITE_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
if (!SITE) { SITE = 'http://localhost:4173'; console.warn('⚠ VITE_SITE_URL not set, using http://localhost:4173 in canonical URLs and previews.'); }
SITE = SITE.replace(/\/$/, '');
const INDEX = LIVE; // demo data must never be indexed

// ── Data ───────────────────────────────────────────────────────────────────────────────────────
async function loadLive() {
  const get = async (table, query) => {
    const r = await fetch(`${SUPA_URL}/rest/v1/${table}?${query}`, { headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` } });
    if (!r.ok) throw new Error(`Supabase ${table}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const sel = (s) => `select=${encodeURIComponent(s)}`;
  const [manufacturers, models, variants, categories, subcategories, brands, rows, bs] = await Promise.all([
    get('motorcycle_manufacturers', `${sel('id,name,slug,sort_order')}&order=sort_order`),
    get('motorcycle_models', `${sel('id,manufacturer_id,name,slug,popular')}&order=name`),
    get('motorcycle_variants', `${sel('id,model_id,powertrain,engine_cc,motor_kw,year_from,year_to,label')}&order=engine_cc`),
    get('product_categories', `${sel('id,name,slug,icon,description,sort_order,active')}&order=sort_order`),
    get('product_subcategories', sel('id,category_id,name,slug')),
    get('brands', sel('id,name,slug')),
    get('products', `${sel('*,inventory(stock,low_stock_threshold),product_images(url,alt,sort_order),product_specifications(label,value,sort_order),product_fitments(variant_id,status,notes)')}&archived=eq.false&is_demo=eq.false&order=name`),
    get('business_settings', `${sel('settings')}&id=eq.1`),
  ]);
  const byOrder = (a, b) => a.sort_order - b.sort_order;
  const products = rows.map((r) => {
    const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
    return {
      ...r, price: Number(r.price), description: r.description ?? '',
      images: (r.product_images ?? []).sort(byOrder), specs: (r.product_specifications ?? []).sort(byOrder),
      fitments: r.product_fitments ?? [], relations: [], stock: inv?.stock ?? 0,
    };
  });
  return { catalog: { manufacturers, models, variants, categories, subcategories, brands, products }, business: bs[0]?.settings ?? {} };
}

async function loadDemo() {
  const D = await import('../src/lib/demoData.ts');
  return {
    catalog: { manufacturers: D.demoManufacturers, models: D.demoModels, variants: D.demoVariants, categories: D.demoCategories,
      subcategories: D.demoSubcategories, brands: D.demoBrands, products: D.catalogProducts.filter((p) => !p.archived) },
    business: D.demoBusiness,
  };
}

const { catalog, business } = LIVE ? await loadLive() : await loadDemo();
console.log(LIVE ? 'Prerendering from the live Supabase catalogue.' : '⚠ Supabase not configured, prerendering DEMO data, all pages marked noindex.');

// ── HTML helpers ───────────────────────────────────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ksh = (n) => `KSh ${Math.round(n).toLocaleString('en-KE')}`;
const abs = (u) => (/^https?:\/\//.test(u) ? u : `${SITE}${u.startsWith('/') ? '' : '/'}${u}`);
const fullTitle = (t) => (t.includes('Zephyr Tai') ? t : `${t} | Zephyr Tai`);
const placeholder = new Set(business.placeholders ?? []);
const real = (k) => (business[k] && !placeholder.has(k) ? business[k] : undefined);

const OG_DEFAULT = { url: `${SITE}/brand/og-default.jpg`, width: 1200, height: 630, alt: 'Zephyr Tai: motorcycle spare parts that fit your bike, Nairobi CBD' };

const mfById = new Map(catalog.manufacturers.map((m) => [m.id, m]));
const catById = new Map(catalog.categories.map((c) => [c.id, c]));
const brandById = new Map(catalog.brands.map((b) => [b.id, b]));
const modelById = new Map(catalog.models.map((m) => [m.id, m]));
const variantById = new Map(catalog.variants.map((v) => [v.id, v]));
const activeCats = catalog.categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order);
const modelPath = (m) => `/motorcycles/${mfById.get(m.manufacturer_id).slug}/${m.slug}`;
const modelName = (m) => `${mfById.get(m.manufacturer_id).name} ${m.name}`;

const template = readFileSync(new URL('index.html', DIST), 'utf8');
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty #root. Has it already been prerendered? Run vite build first.');

function headTags({ title, description, path, image, jsonLd, noindex, extra = [] }) {
  const url = `${SITE}${path}`;
  const img = image ? { url: abs(image.url), alt: image.alt || title } : OG_DEFAULT;
  const robots = noindex || !INDEX ? 'noindex,nofollow' : 'index,follow';
  const tags = [
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:site_name" content="Zephyr Tai" />`,
    `<meta property="og:locale" content="en_KE" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(fullTitle(title))}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(img.url)}" />`,
    `<meta property="og:image:alt" content="${esc(img.alt)}" />`,
    ...(img.width ? [`<meta property="og:image:width" content="${img.width}" />`, `<meta property="og:image:height" content="${img.height}" />`] : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...extra,
  ];
  if (jsonLd) tags.push(`<script type="application/ld+json" id="ld-json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`);
  return tags.map((t) => `    ${t}`).join('\n');
}

const NAV = [['/', 'Home'], ['/shop', 'Shop Parts'], ['/repairs', 'Repairs'], ['/fleet', 'Fleet Services'], ['/motorcycles', 'Motorcycle Models'], ['/categories', 'Categories'], ['/about', 'About Us'], ['/contact', 'Contact']];
const shell = (content) => `
<header class="header"><div class="container"><div class="header-inner">
<a href="/" class="logo" aria-label="Zephyr Tai home"><img src="/brand/zephyr-tai-logo.jpeg" alt="Zephyr Tai logo: Vision Drives Prosperity" width="60" height="48" style="mix-blend-mode:multiply" /></a>
<nav class="nav" aria-label="Main">${NAV.map(([h, l]) => `<a href="${h}">${l}</a>`).join('')}</nav>
</div></div></header>
<main id="main">${content}</main>
<footer class="footer"><div class="container"><p>${esc(business.business_name ?? 'Zephyr Tai')}, ${esc(business.address ?? '')}</p>
<p>${activeCats.map((c) => `<a href="/category/${c.slug}">${esc(c.name)}</a>`).join(' · ')}</p></div></footer>`;

const crumbsHtml = (items) => `<nav aria-label="Breadcrumb" class="crumbs">${items.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span>${esc(label)}</span>`)).join(' / ')}</nav>`;
const pageHead = (title, sub, crumbs) => `<header class="page-head"><div class="container">${crumbs ? crumbsHtml(crumbs) : ''}<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></header>`;
const productList = (ps) => (ps.length
  ? `<ul class="prerender-list">${ps.map((p) => `<li><a href="/parts/${p.slug}">${esc(p.name)}</a>: ${ksh(p.price)}${p.stock > 0 ? '' : ' (out of stock)'}</li>`).join('')}</ul>`
  : '<p>No parts listed yet.</p>');
const section = (inner) => `<div class="container section">${inner}</div>`;

// ── Pages ──────────────────────────────────────────────────────────────────────────────────────
const pages = []; // { path, seo, image?, jsonLd?, noindex?, extra?, body }
const add = (p) => pages.push(p);

const popular = catalog.models.filter((m) => m.popular);
add({
  path: '/', seo: seo.home(),
  jsonLd: {
    '@context': 'https://schema.org', '@type': 'AutoPartsStore', name: 'Zephyr Tai', url: SITE, image: `${SITE}/brand/zephyr-tai-logo.jpeg`,
    slogan: real('tagline'), telephone: real('phone'), email: real('email'),
    address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
    currenciesAccepted: 'KES', paymentAccepted: 'M-Pesa',
  },
  body: `<section class="hero"><div class="container hero-inner"><div>
<h1>The Right Parts. The Right Fit. Every Ride.</h1>
<p>Spare parts and repairs for electric and petrol motorcycles, with clear compatibility information and M-Pesa payment.</p>
<p><a href="/shop" class="btn btn-gold">Explore Our Parts</a> <a href="/repairs" class="btn">Book a repair</a></p></div></div></section>
${section(`<h2>Shop by Category</h2><ul class="prerender-list">${activeCats.map((c) => `<li><a href="/category/${c.slug}">${esc(c.name)}</a></li>`).join('')}</ul>
<h2>Popular Motorcycle Models</h2><ul class="prerender-list">${popular.map((m) => `<li><a href="${modelPath(m)}">${esc(modelName(m))} spare parts</a></li>`).join('')}</ul>
<h2>Featured Parts</h2>${productList(catalog.products.filter((p) => p.featured).slice(0, 8))}`)}`,
});

add({ path: '/shop', seo: seo.shop(), body: pageHead('Shop Motorcycle Parts', 'Search by part name, SKU, OEM number, motorcycle or category.', [['Home', '/'], ['Shop']]) + section(productList(catalog.products)) });

add({
  path: '/categories', seo: seo.categories(),
  body: pageHead('Categories', 'Browse parts by system.', [['Home', '/'], ['Categories']])
    + section(`<ul class="prerender-list">${activeCats.map((c) => `<li><a href="/category/${c.slug}">${esc(c.name)}</a>${c.description ? `: ${esc(c.description)}` : ''}</li>`).join('')}</ul>`),
});
for (const c of activeCats) {
  const ps = catalog.products.filter((p) => p.category_id === c.id);
  add({ path: `/category/${c.slug}`, seo: seo.category(c), body: pageHead(c.name, c.description, [['Home', '/'], ['Shop', '/shop'], [c.name]]) + section(productList(ps)) });
}

const modelsWithVariants = catalog.models.filter((m) => catalog.variants.some((v) => v.model_id === m.id) && mfById.has(m.manufacturer_id));
add({
  path: '/motorcycles', seo: seo.motorcycles(),
  body: pageHead('Motorcycle Models', 'Choose your motorcycle to see parts with fitment records for it.', [['Home', '/'], ['Motorcycle Models']])
    + section(catalog.manufacturers.map((mf) => {
      const ms = modelsWithVariants.filter((m) => m.manufacturer_id === mf.id);
      return ms.length ? `<h2>${esc(mf.name)}</h2><ul class="prerender-list">${ms.map((m) => `<li><a href="${modelPath(m)}">${esc(modelName(m))}</a></li>`).join('')}</ul>` : '';
    }).join('')),
});
let comboCount = 0;
for (const m of modelsWithVariants) {
  const mf = mfById.get(m.manufacturer_id);
  const name = modelName(m);
  const cats = categoriesForModel(catalog, m.id);
  const ps = productsForModel(catalog, m.id);
  const catLinks = cats.length ? `<h2>${esc(name)} parts by category</h2><ul class="prerender-list">${cats.map(({ category: c, count }) => `<li><a href="${modelPath(m)}/${c.slug}">${esc(c.name)} for ${esc(name)}</a> (${count})</li>`).join('')}</ul>` : '';
  add({
    path: modelPath(m), seo: seo.model(mf, m), noindex: ps.length === 0,
    body: pageHead(`${name} Spare Parts`, `Parts with fitment records for the ${name}. Always check the fitment status on each product for your engine size and year.`, [['Home', '/'], ['Shop', '/shop'], [name]])
      + section(catLinks + `<h2>All ${esc(name)} parts</h2>` + productList(ps)),
  });
  for (const { category: c } of cats) {
    comboCount++;
    add({
      path: `${modelPath(m)}/${c.slug}`, seo: seo.modelCategory(mf, m, c),
      body: pageHead(`${c.name} for ${name}`, `${c.name} with fitment records for the ${name}. Always check the fitment status on each product for your engine size and year.`, [['Home', '/'], ['Shop', '/shop'], [name, modelPath(m)], [c.name]])
        + section(productList(ps.filter((p) => p.category_id === c.id)) + catLinks),
    });
  }
}

const STATUS = { confirmed: 'Confirmed fit', unverified: 'Fitment not yet verified', incompatible: 'Does not fit' };
for (const p of catalog.products) {
  const brand = p.brand_id ? brandById.get(p.brand_id) : null;
  const cat = catById.get(p.category_id);
  const fits = p.fitments.map((f) => {
    const v = variantById.get(f.variant_id); const m = v && modelById.get(v.model_id);
    return m && mfById.has(m.manufacturer_id) ? `<li><a href="${modelPath(m)}">${esc(modelName(m))}</a> ${v.powertrain === 'electric' ? `Electric${v.motor_kw ? ` ${Number(v.motor_kw)} kW` : ''}` : `${v.engine_cc}cc`}, ${v.year_from}–${v.year_to ?? 'present'}: ${STATUS[f.status] ?? esc(f.status)}</li>` : '';
  }).join('');
  add({
    path: `/parts/${p.slug}`, seo: seo.product(p, brand), image: p.images[0], jsonLd: productJsonLd(p, SITE, brand, cat),
    extra: [`<meta property="product:price:amount" content="${p.price}" />`, `<meta property="product:price:currency" content="KES" />`],
    body: `<div class="container" style="padding-top:18px">${crumbsHtml([['Home', '/'], ['Shop', '/shop'], ...(cat ? [[cat.name, `/category/${cat.slug}`]] : []), [p.name]])}</div>`
      + section(`<h1>${esc(p.name)}</h1>
<p><strong>${ksh(p.price)}</strong> · ${p.stock > 0 ? 'In stock' : 'Out of stock'} · SKU ${esc(p.sku)}${brand ? ` · ${esc(brand.name)}` : ''}${p.oem_number ? ` · OEM ${esc(p.oem_number)}` : ''}</p>
<p>${esc(p.description)}</p>
${p.specs.length ? `<h2>Specifications</h2><table>${p.specs.map((s) => `<tr><th>${esc(s.label)}</th><td>${esc(s.value)}</td></tr>`).join('')}</table>` : ''}
${fits ? `<h2>Motorcycle compatibility</h2><ul class="prerender-list">${fits}</ul>` : ''}`),
  });
}

add({
  path: '/repairs', seo: seo.repairs(),
  jsonLd: {
    '@context': 'https://schema.org', '@type': 'MotorcycleRepair', name: 'Zephyr Tai', url: `${SITE}/repairs`, image: `${SITE}/photos/shop-banner-repairs-1600.webp`,
    telephone: real('phone'),
    address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Repair services', itemListElement: REPAIR_SERVICES.map((r) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: r.title, description: r.text } })) },
  },
  body: pageHead('Motorcycle Repairs', 'Electric and petrol motorcycle repairs in Nairobi CBD. Request a booking online or on WhatsApp, and we confirm the time with you.', [['Home', '/'], ['Repairs']])
    + section(`<ul class="prerender-list">${REPAIR_SERVICES.map((r) => `<li><b>${esc(r.title)}</b>: ${esc(r.text)}</li>`).join('')}</ul><p>${esc(business.address ?? '')}</p>`),
});

add({
  path: '/fleet', seo: seo.fleet(),
  body: pageHead('Fleet servicing and parts supply', 'For businesses running several motorcycles: delivery, boda, rental and company fleets.', [['Home', '/'], ['Fleet services']])
    + section(`<ul class="prerender-list"><li><b>Servicing and repairs</b>: routine servicing and repairs for your motorcycles, electric or petrol.</li><li><b>Parts supply</b>: spare parts for the bikes in your fleet.</li></ul><p>${esc(business.address ?? '')}</p>`),
});

for (const [path, s, sub] of [
  ['/about', seo.about(), business.about],
  ['/contact', seo.contact(), 'The fastest way to reach us is WhatsApp. Send a photo of the part you need and we\'ll help identify it.'],
  ['/garage', seo.garage(), 'Save your motorcycle to see which parts have confirmed fitment.'],
]) add({ path, seo: s, body: pageHead(s.title, sub, [['Home', '/'], [s.title]]) + section(`<p>${esc(business.address ?? '')}</p>`) });

// ── Write files ────────────────────────────────────────────────────────────────────────────────
// Each page goes to <path>.html (served at <path> by Vercel's cleanUrls); "/" goes to index.html.
// app.html is the untouched shell for every other URL (cart, checkout, orders, search, admin).
writeFileSync(new URL('app.html', DIST), template.replace('</head>', () => [
  ...(INDEX ? [] : ['<meta name="robots" content="noindex,nofollow" />']),
  '<meta property="og:site_name" content="Zephyr Tai" />',
  '<meta property="og:locale" content="en_KE" />',
  '<meta property="og:title" content="Zephyr Tai | Electric &amp; Petrol Motorcycle Parts and Repairs, Nairobi" />',
  `<meta property="og:image" content="${esc(OG_DEFAULT.url)}" />`,
  `<meta property="og:image:width" content="${OG_DEFAULT.width}" />`,
  `<meta property="og:image:height" content="${OG_DEFAULT.height}" />`,
  '<meta name="twitter:card" content="summary_large_image" />',
].map((t) => `    ${t}`).join('\n') + '\n  </head>'));

const render = (pg) => template
  // (function replacers, so a "$" in product text is never read as a replacement pattern)
  .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(fullTitle(pg.seo.title))}</title>`)
  .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${esc(pg.seo.description)}" />`)
  .replace('</head>', () => `${headTags({ ...pg.seo, path: pg.path, image: pg.image, jsonLd: pg.jsonLd, noindex: pg.noindex, extra: pg.extra })}\n  </head>`)
  .replace('<div id="root"></div>', () => `<div id="root">${shell(pg.body)}</div>`);

const seen = new Set();
for (const pg of pages) {
  if (seen.has(pg.path)) throw new Error(`Duplicate page path ${pg.path}`);
  seen.add(pg.path);
  const file = fileURLToPath(pg.path === '/' ? new URL('index.html', DIST) : new URL(`.${pg.path}.html`, DIST));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, render(pg));
}

// ── sitemap.xml & robots.txt ───────────────────────────────────────────────────────────────────
const indexable = pages.filter((p) => !p.noindex);
const lastmod = (pg) => {
  const p = pg.path.startsWith('/parts/') && catalog.products.find((x) => `/parts/${x.slug}` === pg.path);
  return p?.updated_at ? `<lastmod>${p.updated_at.slice(0, 10)}</lastmod>` : '';
};
writeFileSync(new URL('sitemap.xml', DIST), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable.map((p) => `  <url><loc>${esc(SITE + (p.path === '/' ? '/' : p.path))}</loc>${lastmod(p)}</url>`).join('\n')}
</urlset>
`);
writeFileSync(new URL('robots.txt', DIST), INDEX
  ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /checkout\nDisallow: /cart\nDisallow: /account\nDisallow: /order/\n\nSitemap: ${SITE}/sitemap.xml\n`
  : `# Demo build (no live database configured): keep sample data out of search engines.\nUser-agent: *\nDisallow: /\n`);

console.log(`Prerendered ${pages.length} pages (${catalog.products.length} products, ${modelsWithVariants.length} models, ${comboCount} model×category pages) → dist/. Sitemap: ${indexable.length} URLs. Site: ${SITE}${INDEX ? '' : ' [noindex]'}`);
