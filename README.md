# Zephyr Tai — Motorcycle Spare Parts Store

*Vision Drives Prosperity.*

A mobile-first e-commerce site for Zephyr Tai (Rehema College House, University Way / Koinange Street, Nairobi):
spare parts and repairs for **electric motorcycles first** (Ampersand, Spiro) and petrol motorcycles (Bajaj, TVS,
Honda, Yamaha). Find parts by motorcycle, check verified fitment, pay with M-Pesa, choose collection or delivery,
and book repairs on WhatsApp.

**Stack:** React 18 + TypeScript + Vite · Supabase (PostgreSQL, Auth, Storage, Edge Functions) · Safaricom Daraja (M-Pesa Express) · Vercel.

## Run it locally

```powershell
npm install
npm run dev
```

Open http://localhost:5173.

### Demo mode vs live mode

| | Demo mode (default) | Live mode |
|---|---|---|
| When | `VITE_SUPABASE_URL` not set | `.env.local` has Supabase URL + anon key |
| Data | Product catalogue (from Odoo) stored in **your browser** (localStorage); orders and payments are simulated | Supabase PostgreSQL |
| Payments | **Simulated** — a simulator button stands in for Safaricom's callback | Real Daraja STK Push (sandbox or production) |
| Banner | “Demo mode” banner on every page | None |

**Demo admin login** (demo mode only, does not exist in live mode): `admin@zephyrtai.demo` / `demo-admin`.
Open **/account**, use “Fill demo admin login”, then go to **/admin**. Admin → Settings → “Reset demo data” restores the imported catalogue.

## Products: imported from Odoo

The catalogue (names, SKUs, selling prices, stock, photos) comes from Zephyr Tai's Odoo product export. To refresh it:

1. Odoo → Inventory → Products → select all → Export, with the fields `id, is_favorite, name, default_code, list_price,
   standard_price, qty_available, image_1920` (CSV).
2. `python -I scripts/import-odoo.py "C:/path/to/Product (product.template).csv"`
   — writes `src/data/catalog.ts`, `public/photos/products/` and `CATALOGUE-REVIEW.csv`. **Cost prices are never copied.**
3. `node scripts/generate-seed.mjs` (Supabase seed), then `npm run build`.

The importer **hides** (archives) products with no selling price and lists them, with anything else to check, in
`CATALOGUE-REVIEW.csv`. Products priced at exactly KSh 1,000 with no cost in Odoo **are shown** at KSh 1,000 but listed
there too, because that price may be a placeholder. Fix those in Odoo and re-import, or set the
price and un-archive them in Admin → Products. Supplier notes such as “Kirinyaga” are removed from names. Categories are
assigned from words in the name (rules at the top of the script). Ampersand and Spiro parts are linked to the Ekon 450M1
and Alpha as **“Unverified — ask us”** until the team confirms which models each part fits. Odoo doesn't say whether a part
is OEM or aftermarket, so no such label is shown.

## ⚠️ What is placeholder / sample data

Nothing below is real business information. Replace it before launch:

| Item | Where to change |
|---|---|
| Motorcycle models' production year ranges and every fitment record | Admin → Motorcycles & Fitment |
| Email, opening hours (phone and WhatsApp are set: 0792 148 890) | Admin → Settings → Business information (marked “Placeholder, to confirm”) |
| Delivery areas and fees | Admin → Settings → Delivery areas & fees |
| Returns policy, privacy policy, terms | Admin → Settings (returns) · `src/pages/Info.tsx` (privacy/terms drafts) |
| Stock photos (homepage hero, Electric/Petrol cards, Repairs and About pages, category banners) — licence-free Unsplash images, **not** Zephyr Tai's own bikes, stock or workshop | Replace files in `public/photos/` (same names) or edit `src/lib/photos.ts`; sources in `PHOTO-CREDITS.md` |
| Repair services list (EV battery & charging, motor & controller, servicing, petrol engines) | `src/lib/repairs.ts` — no prices or turnaround times are shown |
| Spiro Ekon 450M1 / Ampersand Alpha year ranges and motor power | Admin → Motorcycles & Fitment |
| Product photos | Admin → Products → Edit → Images (placeholders say “Photo coming soon”) |

No testimonials, history, certifications, partnerships, warranties or delivery promises have been invented. The
testimonial section stays hidden until you publish real ones in Admin → Settings.

## Project structure

```
src/
  types.ts                 Domain model (mirrors the database)
  lib/api/                 Data layer: supabase.ts (live), demo.ts (browser demo), shared.ts (order pricing rules)
  lib/fitment.ts           Compatibility logic (confirmed / possible / not / unknown)
  lib/search.ts            Product search (name, SKU, part/OEM no., brand, category, motorcycle)
  lib/whatsapp.ts          Click-to-chat links with prefilled messages
  lib/landing.ts           Page titles/descriptions + motorcycle × category landing pages (shared with prerender)
  lib/reveal.ts, motion.css  Scroll-reveal, parallax, tilt and pointer-zoom on photos (all off for "reduce motion")
  lib/photos.ts            Stock photo list (public/photos/, credits in PHOTO-CREDITS.md)
  lib/repairs.ts           Repair services shown on the homepage and /repairs
  components/BikeExplorer  Scroll-linked motorcycle: gold parts lift off the bike into shop-by-system tiles
  components/BikeDiagram   Tap-a-part diagram (electric / petrol): the outline draws itself in; a tapped part glows gold and links to its category
  state/store.tsx          Catalogue, auth, cart (persisted), My Garage (persisted + synced when signed in)
  pages/                   Home, Shop, Product, Repairs, Garage, Cart, Checkout, Order, Account, About, Contact, policies
  pages/admin/             Dashboard, Orders, Products + Fitment, Inventory, Motorcycles, CSV Import, Settings
supabase/
  migrations/              Schema, row-level security, SQL functions (create_order, confirm_payment, adjust_stock…)
  functions/               Edge Functions: mpesa-stk-push, mpesa-callback, mpesa-query
  seed.sql                 Catalogue + reference data (generated by scripts/generate-seed.mjs)
scripts/
  import-odoo.py           Converts the Odoo product export into src/data/catalog.ts + product photos (see above)
  prerender.mjs            Runs at the end of `npm run build`: pre-built pages with link previews, sitemap, robots.txt
  serve-dist.mjs           `npm run serve:dist` — serve the built site locally the way Vercel does
  make-og-image.ps1        Regenerates the 1200×630 link-preview image
```

**Link previews & SEO:** every product, category and motorcycle page is pre-built at deploy time so WhatsApp,
Facebook and Google see the real title, price and image. Demo builds are marked noindex. See DEPLOYMENT.md §5.

## How the important rules are enforced

- **Fitment honesty** — a product only shows “Confirmed fit” when a `confirmed` fitment record exists for the
  customer's model + engine + year. Unverified records show “verification required”; no data shows “unavailable”.
  “Not compatible” is only shown for explicit records, or when an admin marks a product's fitment list complete.
- **Prices & totals** — computed in the database (`create_order`), never trusted from the browser.
- **Payment** — an order becomes *Paid* only inside `confirm_payment()`, called by the callback Edge Function after
  Safaricom's callback **and** an independent STK Query both report success and the amount matches.
- **Overselling** — the cart caps quantities at available stock; `create_order` re-checks stock; `confirm_payment`
  deducts stock under row locks, and `inventory.stock >= 0` is a database constraint. If stock ran out between
  ordering and payment, the order is flagged “needs attention” for staff.
- **Inventory history** — every stock change (order, restock, adjustment, import, cancellation return) is logged.
- **Secrets** — Daraja keys live only in Supabase Edge Function secrets. Nothing secret is in frontend code.

Deployment steps: see [DEPLOYMENT.md](DEPLOYMENT.md).
