# Going live — step by step

You need three accounts, all created by you (Zephyr Tai): **Supabase** (database), **Safaricom Daraja** (M-Pesa),
**Vercel** (hosting). Plus a domain name.

## 1. Supabase project

1. Create a project at supabase.com (region: closest to Kenya, e.g. `eu-west` / Frankfurt).
2. Install the CLI and link the project:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```
3. Create the database schema:
   ```powershell
   npx supabase db push
   ```
   This also applies `20261209000000_electric_motorcycles.sql` (electric/petrol powertrain and motor power on
   motorcycle variants). On an existing database, run `npx supabase db push` again after updating the code.
4. Load the catalogue: run `node scripts/generate-seed.mjs`, then paste the contents of `supabase/seed.sql` into
   Supabase Dashboard → SQL Editor and run it. It holds the motorcycle makes, models, categories, delivery areas and
   the products imported from Odoo (see README → “Products: imported from Odoo”). Upload `public/photos/products/`
   with the site (it is part of the build).
5. Auth settings (Dashboard → Authentication): set Site URL to your domain; keep email confirmation on.

## 2. First administrator

1. Create an account on the website (/account → Create account).
2. In Supabase SQL editor, promote it to owner:
   ```sql
   insert into admin_users (user_id, role)
   select id, 'owner' from auth.users where email = 'owner-email@your-domain';
   ```
3. Additional staff: they create accounts, then run the same insert with `role = 'staff'`.

## 3. M-Pesa (Daraja) — sandbox first

1. Register at developer.safaricom.co.ke, create an app with **M-Pesa Express**, note the Consumer Key/Secret.
   Sandbox shortcode `174379` and its passkey are on the Daraja test credentials page.
2. Generate a random callback token (any long random string) and set the secrets:
   ```powershell
   npx supabase secrets set MPESA_ENV=sandbox MPESA_CONSUMER_KEY=... MPESA_CONSUMER_SECRET=... MPESA_SHORTCODE=174379 MPESA_PASSKEY=... MPESA_CALLBACK_TOKEN=<random> MPESA_CALLBACK_URL=https://<project-ref>.supabase.co/functions/v1/mpesa-callback ALLOWED_ORIGIN=https://your-domain
   ```
3. Deploy the functions:
   ```powershell
   npx supabase functions deploy mpesa-stk-push
   npx supabase functions deploy mpesa-query
   npx supabase functions deploy mpesa-callback --no-verify-jwt
   ```
4. Test on the live site with the sandbox — orders should move from *Processing* to *Paid* after the callback.

### Switching to production M-Pesa
1. Complete Safaricom's Go-Live process for your Paybill or Till.
2. Set `MPESA_ENV=production`, production key/secret, your shortcode and passkey.
   For a **Till (Buy Goods)** also set `MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline` and `MPESA_PARTY_B=<till number>`.
3. In SQL: `update business_settings set payment_mode = 'production' where id = 1;` (removes the test-mode notice).
4. Redeploy the three functions.

## 4. Hosting on Vercel

1. Push this folder to a GitHub repository, import it in Vercel (framework: Vite).
2. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Supabase → Settings → API, the **anon** key only),
   `VITE_SITE_URL=https://your-domain`.
   `VITE_SITE_URL` is used in every link preview, canonical URL and the sitemap — set it to the final domain.
3. Build command: `npm run build` (the default) · Output: `dist` · Node.js version: 22.x or newer (22.18+).
4. Add your domain in Vercel → Domains, then redeploy so previews and the sitemap use it.

## 5. Link previews, Google and keeping pages up to date

`npm run build` ends with `scripts/prerender.mjs`, which writes a ready-made HTML page for every product, category,
motorcycle model and motorcycle × category combination (e.g. `/motorcycles/bajaj/boxer-bm150/braking-systems`), plus
`sitemap.xml` and `robots.txt`. That is what WhatsApp, Facebook and Google read when a link is shared or crawled:
the part name, price and photo (or the branded `public/brand/og-default.jpg` when a product has no photo yet).

- **Without** Supabase variables the build uses demo data and marks every page `noindex` (robots.txt blocks all),
  so the demo site never appears in Google. **With** them, pages are indexable.
- **Previews show the catalogue as at the last build.** After adding products or changing prices, redeploy
  (Vercel → Deployments → Redeploy). To automate it: Vercel → Settings → Git → *Deploy Hooks*, create a hook, and
  call it on a schedule — e.g. a daily GitHub Action (`curl -X POST <hook-url>`) — or from a Supabase database
  webhook on the `products` table. The live site itself always shows current prices and stock; only previews lag.
- Check locally: `npm run build && npm run serve:dist`, then open http://localhost:4173 (serves `dist` like Vercel).
- Test a preview: paste a product URL into https://developers.facebook.com/tools/debug/ (WhatsApp uses the same tags;
  WhatsApp caches previews, so test with a link not shared before).
- Regenerate the preview image after a rebrand: `.\scripts\make-og-image.ps1 -LogoPath public\brand\zephyr-tai-logo.jpeg -Out public\brand\og-default.jpg`.

**Free Google listings (do these once the real catalogue is live):**
1. **Google Search Console** — add the domain, submit `https://your-domain/sitemap.xml`.
2. **Google Business Profile** — create the listing for Rehema College House (ground floor, University Way /
   Koinange Street), category "Motorcycle parts store", with the same name, phone and hours as the website.
   This is what puts the shop on Google Maps for "motorcycle spare parts near me".
3. **Google Merchant Center** — add the website and enable free listings; product pages already carry the
   price, currency and availability data Google reads.

## 6. Before launch checklist

- [ ] Real email and opening hours in Admin → Settings (placeholder tags gone). Phone and WhatsApp are set to 0792 148 890
- [ ] Real delivery areas and fees; returns policy; privacy policy and terms reviewed (Kenya Data Protection Act 2019)
- [ ] Latest Odoo export imported; everything in `CATALOGUE-REVIEW.csv` fixed (hidden products priced and un-archived; KSh 1,000 placeholder prices confirmed)
- [ ] Which Spiro / Ampersand models each part fits confirmed (Admin → Products → Fitment)
- [ ] Motorcycle catalogue (models, engine sizes, year ranges) checked; fitments verified and marked *Confirmed*
- [ ] Sandbox payment tested end-to-end, then production credentials set
- [ ] Stock photos in `public/photos/` replaced with Zephyr Tai's own photos where possible (see `PHOTO-CREDITS.md`)
- [ ] Repair services in `src/lib/repairs.ts` confirmed; drop-off arrangements agreed for WhatsApp bookings
- [ ] Electric models (Spiro, Ampersand) checked: year ranges, motor power, and which parts fit
- [ ] Google Search Console sitemap submitted; Google Business Profile created (section 5)
- [ ] A product link shared on WhatsApp shows the right name, price and image

## Notes & known limits

- The storefront loads the full catalogue in one request and searches in the browser — fast for a few thousand
  products. Beyond ~5,000 products, move search to the `products_search_idx` full-text index server-side.
- Public pages are pre-built at deploy time (section 5); cart, checkout, orders, account, search results and admin
  are rendered in the browser only (they are private or per-visitor and should not be indexed).
- Order notifications are one-click WhatsApp messages sent by staff from the order screen. Automatic SMS
  (e.g. Africa's Talking) can be added later as a Supabase database webhook on `order_events`.
- Guest carts are stored in the browser. The `shopping_carts` tables exist for server-side carts if needed later.
