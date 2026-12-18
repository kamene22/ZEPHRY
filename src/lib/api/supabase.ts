// LIVE backend: Supabase (PostgreSQL + Auth + Storage + Edge Functions).
// Row-level security in supabase/migrations decides what each caller may read or change.
// M-Pesa credentials live only in Edge Function secrets — never in this file.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Booking, BusinessSettings, Catalog, GarageBike, ImportReport, Order, Product, SessionUser, StoreSettings,
} from '../../types';
import { ApiError } from './shared';
import type { Api, ProductInput, RefTable } from './types';
import { normaliseKenyanPhone, slugify } from '../format';
import { parseFits, parseSpecs } from '../csv';

const TABLE_FIELDS: Record<RefTable, string> = {
  manufacturers: 'id,name,slug,sort_order',
  motorcycle_models: 'id,manufacturer_id,name,slug,popular',
  motorcycle_variants: 'id,model_id,powertrain,engine_cc,motor_kw,year_from,year_to,label',
  product_categories: 'id,name,slug,icon,description,sort_order,active',
  product_subcategories: 'id,category_id,name,slug',
  brands: 'id,name,slug',
  collection_locations: 'id,name,address,instructions,hours,active',
  delivery_locations: 'id,county,area,fee,notes,active',
  testimonials: 'id,quote,author,context,published',
};

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new ApiError(r.error.message);
  return r.data as T;
}

const PRODUCT_SELECT =
  '*, inventory(stock, low_stock_threshold), product_images(id,url,alt,sort_order), product_specifications(label,value,sort_order), product_fitments(variant_id,status,notes), product_relations!product_relations_product_id_fkey(related_id,kind)';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapProduct(r: any): Product {
  const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
  return {
    id: r.id, slug: r.slug, sku: r.sku, name: r.name, brand_id: r.brand_id, category_id: r.category_id, subcategory_id: r.subcategory_id,
    classification: r.classification, oem_number: r.oem_number, part_number: r.part_number, description: r.description ?? '',
    price: Number(r.price), warranty: r.warranty, featured: r.featured, archived: r.archived, fitment_complete: r.fitment_complete,
    is_demo: r.is_demo, created_at: r.created_at,
    images: (r.product_images ?? []).sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order),
    specs: (r.product_specifications ?? []).sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order)
      .map((s: { label: string; value: string }) => ({ label: s.label, value: s.value })),
    fitments: r.product_fitments ?? [],
    relations: r.product_relations ?? [],
    stock: inv?.stock ?? 0,
    low_stock_threshold: inv?.low_stock_threshold ?? 3,
    fitting_price: r.fitting_price == null ? null : Number(r.fitting_price),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrder(r: any): Order {
  return {
    ...r,
    subtotal: Number(r.subtotal), fitting_total: Number(r.fitting_total ?? 0), delivery_fee: Number(r.delivery_fee), total: Number(r.total),
    items: (r.order_items ?? r.items ?? []).map((i: { unit_price: number; fitting_fee?: number }) => ({ ...i, unit_price: Number(i.unit_price), fitting_fee: Number(i.fitting_fee ?? 0) })),
    history: (r.order_events ?? r.history ?? []).sort((a: { at: string }, b: { at: string }) => a.at.localeCompare(b.at)),
    payment_method: r.payment_method ?? 'mpesa',
    payments: (r.payments ?? []).map((p: { amount: number }) => ({ ...p, amount: Number(p.amount) })),
  } as Order;
}

const ORDER_SELECT = '*, order_items(product_id,name,sku,unit_price,quantity,fitment_note,fitting_fee), order_events(status,at,note), payments(id,order_id,amount,phone,status,checkout_request_id,mpesa_receipt,result_desc,created_at)';

export function createSupabaseApi(url: string, anonKey: string): Api {
  const sb: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: true } });

  async function session(): Promise<SessionUser | null> {
    const { data } = await sb.auth.getUser();
    const u = data.user;
    if (!u) return null;
    const [{ data: profile }, { data: admin }] = await Promise.all([
      sb.from('customer_profiles').select('full_name, phone').eq('user_id', u.id).maybeSingle(),
      sb.from('admin_users').select('user_id, role').eq('user_id', u.id).maybeSingle(),
    ]);
    return { id: u.id, email: u.email ?? '', name: profile?.full_name ?? u.email ?? '', phone: profile?.phone ?? null, isAdmin: !!admin };
  }

  async function fn<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let msg = error.message;
      try { const ctx = await (error as { context?: Response }).context?.json(); if (ctx?.error) msg = ctx.error; } catch { /* ignore */ }
      throw new ApiError(msg);
    }
    return data as T;
  }

  return {
    mode: 'live',

    async getCatalog(opts) {
      let pq = sb.from('products').select(PRODUCT_SELECT);
      if (!opts?.includeArchived) pq = pq.eq('archived', false);
      const [mf, md, vr, ct, sc, br, pr] = await Promise.all([
        sb.from('motorcycle_manufacturers').select(TABLE_FIELDS.manufacturers).order('sort_order'),
        sb.from('motorcycle_models').select(TABLE_FIELDS.motorcycle_models).order('name'),
        sb.from('motorcycle_variants').select(TABLE_FIELDS.motorcycle_variants).order('engine_cc'),
        sb.from('product_categories').select(TABLE_FIELDS.product_categories).order('sort_order'),
        sb.from('product_subcategories').select(TABLE_FIELDS.product_subcategories).order('name'),
        sb.from('brands').select(TABLE_FIELDS.brands).order('name'),
        pq.order('created_at', { ascending: false }),
      ]);
      return {
        manufacturers: must(mf), models: must(md),
        variants: (must(vr) as unknown as { motor_kw: unknown }[]).map((v) => ({ ...v, motor_kw: v.motor_kw == null ? null : Number(v.motor_kw) })), categories: must(ct), subcategories: must(sc), brands: must(br),
        products: must(pr).map(mapProduct),
      } as unknown as Catalog;
    },

    async getSettings(): Promise<StoreSettings> {
      const [bs, cl, dl, ts, pm] = await Promise.all([
        sb.from('business_settings').select('settings').eq('id', 1).single(),
        // Inactive rows are included so admins can re-enable them; checkout filters on `active`.
        sb.from('collection_locations').select(TABLE_FIELDS.collection_locations),
        sb.from('delivery_locations').select(TABLE_FIELDS.delivery_locations).order('county'),
        sb.from('testimonials').select(TABLE_FIELDS.testimonials), // RLS: public sees published only
        sb.from('business_settings').select('payment_mode').eq('id', 1).single(),
      ]);
      return {
        business: must(bs).settings as BusinessSettings,
        collectionLocations: must(cl),
        deliveryZones: (must(dl) as unknown as { fee: number }[]).map((z) => ({ ...z, fee: Number(z.fee) })),
        testimonials: must(ts),
        paymentMode: (must(pm) as { payment_mode: 'sandbox' | 'production' }).payment_mode,
      } as unknown as StoreSettings;
    },

    async createOrder(input) {
      const r = await sb.rpc('create_order', { payload: input });
      const created = must(r) as { id: string; reference: string; phone: string };
      const order = await this.getOrder(created.reference, created.phone);
      if (!order) throw new ApiError('Order was created but could not be loaded.');
      return order;
    },

    async startMpesaPayment(orderId, phone) {
      const n = normaliseKenyanPhone(phone);
      if (!n) throw new ApiError('Please enter a valid M-Pesa number.');
      return fn('mpesa-stk-push', { orderId, phone: n });
    },

    async refreshPayment(orderId) { await fn('mpesa-query', { orderId }); },

    async getOrder(reference, phone) {
      const n = normaliseKenyanPhone(phone);
      if (!n) return null;
      const r = await sb.rpc('get_order', { p_reference: reference.trim().toUpperCase(), p_phone: n });
      const data = must(r);
      return data ? mapOrder(data) : null;
    },

    async bestSellers() {
      const r = await sb.rpc('best_sellers', { p_limit: 8 });
      return (must(r) as { product_id: string }[] | null ?? []).map((x) => x.product_id);
    },

    async createBooking(input) {
      const created = must(await sb.rpc('create_booking', { payload: input })) as { reference: string; phone: string };
      const b = await this.getBooking(created.reference, created.phone);
      if (!b) throw new ApiError('Booking was received but could not be loaded.');
      return b;
    },

    async getBooking(reference, phone) {
      const n = normaliseKenyanPhone(phone);
      if (!n) return null;
      return (must(await sb.rpc('get_booking', { p_reference: reference.trim().toUpperCase(), p_phone: n })) as Booking | null) ?? null;
    },

    async requestStockAlert(productId, phone, name) {
      const n = normaliseKenyanPhone(phone);
      if (!n) throw new ApiError('Please enter a valid Safaricom number, e.g. 0712 345 678.');
      must(await sb.rpc('request_stock_alert', { p_product_id: productId, p_phone: n, p_name: name }));
    },

    getSession: session,
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => { session().then(cb); });
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new ApiError(error.message === 'Invalid login credentials' ? 'Incorrect email or password.' : error.message);
      const s = await session();
      if (!s) throw new ApiError('Signed in, but the session could not be loaded.');
      return s;
    },
    async signUp({ email, password, name, phone }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: name, phone: normaliseKenyanPhone(phone) } } });
      if (error) throw new ApiError(error.message);
      return data.session ? session() : null; // null → email confirmation required
    },
    async signOut() { await sb.auth.signOut(); },

    async myOrders() {
      const r = await sb.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false });
      return must(r).map(mapOrder);
    },

    async loadGarage() {
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return null;
      const r = await sb.from('customer_motorcycles').select('id,variant_id,year,nickname,registration').order('created_at');
      return must(r) as GarageBike[];
    },
    async saveGarage(bikes) {
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return;
      must(await sb.from('customer_motorcycles').delete().eq('user_id', u.user.id));
      if (bikes.length) must(await sb.from('customer_motorcycles').insert(bikes.map((b) => ({ ...b, user_id: u.user!.id }))));
    },

    admin: {
      async listOrders() {
        return must(await sb.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(500)).map(mapOrder);
      },
      async updateOrderStatus(orderId, status, note) { must(await sb.rpc('update_order_status', { p_order_id: orderId, p_status: status, p_note: note })); },
      async markRefunded(orderId, note) { must(await sb.rpc('mark_refunded', { p_order_id: orderId, p_note: note })); },
      async recordCounterPayment(orderId, method, note) { must(await sb.rpc('record_counter_payment', { p_order_id: orderId, p_method: method, p_note: note })); },

      async saveProduct(input: ProductInput) {
        const { images, specs, fitments, relations, initial_stock, low_stock_threshold, ...p } = input;
        const row = { ...p, slug: p.slug?.trim() || slugify(`${p.name}-${p.sku}`) };
        const saved = must(await sb.from('products').upsert(row).select('id').single()) as { id: string };
        const id = saved.id;
        must(await sb.from('product_images').delete().eq('product_id', id));
        if (images.length) must(await sb.from('product_images').insert(images.map((im, i) => ({ product_id: id, url: im.url, alt: im.alt, sort_order: i }))));
        must(await sb.from('product_specifications').delete().eq('product_id', id));
        if (specs.length) must(await sb.from('product_specifications').insert(specs.map((s, i) => ({ product_id: id, ...s, sort_order: i }))));
        must(await sb.from('product_relations').delete().eq('product_id', id));
        if (relations.length) must(await sb.from('product_relations').insert(relations.map((r) => ({ product_id: id, ...r }))));
        if (!input.id) {
          must(await sb.from('product_fitments').insert(fitments.map((f) => ({ product_id: id, ...f }))));
          if (initial_stock) must(await sb.rpc('adjust_stock', { p_product_id: id, p_change: initial_stock, p_reason: 'restock', p_note: 'Opening stock' }));
        }
        must(await sb.from('inventory').update({ low_stock_threshold }).eq('product_id', id));
        const r = must(await sb.from('products').select(PRODUCT_SELECT).eq('id', id).single());
        return mapProduct(r);
      },
      async setArchived(id, archived) { must(await sb.from('products').update({ archived }).eq('id', id)); },
      async saveFitments(id, fitments, complete) {
        must(await sb.rpc('replace_fitments', { p_product_id: id, p_fitments: fitments, p_complete: complete }));
      },
      async adjustStock(id, change, reason, note) {
        must(await sb.rpc('adjust_stock', { p_product_id: id, p_change: change, p_reason: reason, p_note: note }));
      },
      async setLowStockThreshold(id, t) { must(await sb.from('inventory').update({ low_stock_threshold: t }).eq('product_id', id)); },
      async inventoryHistory(id) {
        let q = sb.from('inventory_transactions').select('*').order('created_at', { ascending: false }).limit(200);
        if (id) q = q.eq('product_id', id);
        return must(await q);
      },
      async uploadImage(file) {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
        const path = `products/${crypto.randomUUID()}.${ext}`;
        must(await sb.storage.from('product-images').upload(path, file, { cacheControl: '31536000', contentType: file.type }));
        return sb.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      },
      async upsert(table, row) {
        const t = table === 'manufacturers' ? 'motorcycle_manufacturers' : table;
        return must(await sb.from(t).upsert(row).select().single());
      },
      async remove(table, id) {
        const t = table === 'manufacturers' ? 'motorcycle_manufacturers' : table;
        must(await sb.from(t).delete().eq('id', id));
      },
      async saveBusinessSettings(s) { must(await sb.from('business_settings').update({ settings: s }).eq('id', 1)); },

      async listBookings() {
        return must(await sb.from('service_bookings').select('*').order('created_at', { ascending: false }).limit(500)) as Booking[];
      },
      async updateBooking(id, status, confirmedFor, note) {
        must(await sb.rpc('update_booking', { p_id: id, p_status: status, p_confirmed_for: confirmedFor, p_note: note }));
      },
      async listStockAlerts() {
        return must(await sb.from('stock_alerts').select('*').order('created_at', { ascending: false }).limit(500));
      },
      async markAlertNotified(id) { must(await sb.from('stock_alerts').update({ notified_at: new Date().toISOString() }).eq('id', id)); },

      async importProducts(rows) {
        // Rows are normalised client-side, then written in one transaction by the import_products() SQL function.
        const prepared = rows.map((r) => ({
          ...r,
          specs: parseSpecs(r.specs ?? ''),
          fits: parseFits(r.fits ?? ''),
        }));
        const report = must(await sb.rpc('import_products', { p_rows: prepared })) as ImportReport;
        // Fitting (labour) prices from a fitting_price column: blank leaves the current price, "none" removes it.
        const fits = rows.filter((r) => (r.fitting_price ?? '').trim()).map((r) => ({ sku: r.sku, fitting_price: r.fitting_price.trim() }));
        if (fits.length) must(await sb.rpc('set_fitting_prices', { p_rows: fits }));
        return report;
      },
    },
  };
}
