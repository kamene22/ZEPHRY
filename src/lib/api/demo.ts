// DEMO MODE backend: a browser-local stand-in for Supabase used when no Supabase project is configured.
// Behaviour mirrors the SQL functions (create_order, confirm_payment, adjust_stock) so the UI can be tested end to end.
// Payments here are SIMULATED and are never real M-Pesa transactions.
import type {
  Booking, BusinessSettings, Catalog, CollectionLocation, DeliveryZone, GarageBike, ImportReport, InventoryReason, InventoryTransaction,
  Order, OrderStatus, Payment, Product, SessionUser, StockAlert, StoreSettings, Testimonial,
} from '../../types';
import * as D from '../demoData';
import { normaliseKenyanPhone, slugify, uid } from '../format';
import { parseFits, parseSpecs } from '../csv';
import { ApiError, orderReference, priceOrder, validateBooking } from './shared';
import type { Api, RefTable } from './types';

const KEY = 'zt-demo-db-v8'; // v8: opening hours 7:00 am to 9:30 pm. v7: real phone number. v6: copy without long dashes. v5: real WhatsApp number. v4: real catalogue imported from Odoo (v3: sample photos, v2: electric motorcycles + repairs)
const SESSION_KEY = 'zt-demo-session';
/** Demo-only admin login. Documented in README.md; does not exist in live mode. */
export const DEMO_ADMIN = { email: 'admin@zephyrtai.demo', password: 'demo-admin' };

interface DemoUser { id: string; email: string; name: string; phone: string | null; isAdmin: boolean; pwHash: string; garage: GarageBike[] }
interface DB {
  catalog: Catalog;
  business: BusinessSettings;
  collection_locations: CollectionLocation[];
  delivery_locations: DeliveryZone[];
  testimonials: Testimonial[];
  orders: Order[];
  inventory: InventoryTransaction[];
  users: DemoUser[];
  bookings?: Booking[];
  stock_alerts?: StockAlert[];
}

async function sha(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fresh(): DB {
  return structuredClone({
    catalog: {
      manufacturers: D.demoManufacturers, models: D.demoModels, variants: D.demoVariants, categories: D.demoCategories,
      subcategories: D.demoSubcategories, brands: D.demoBrands, products: D.catalogProducts,
    },
    business: D.demoBusiness,
    collection_locations: D.demoCollectionLocations,
    delivery_locations: D.demoDeliveryZones,
    testimonials: D.demoTestimonials,
    orders: [],
    inventory: D.catalogProducts.filter((p) => p.stock).map((p) => ({
      id: uid(), product_id: p.id, change: p.stock, balance_after: p.stock, reason: 'import' as InventoryReason,
      note: 'Opening stock from Odoo export', order_id: null, actor: 'system', created_at: p.created_at,
    })),
    users: [],
  });
}

let db: DB = load();
function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch { /* ignore */ }
  return fresh();
}
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => structuredClone(x);
const now = () => new Date().toISOString();

const listeners = new Set<(u: SessionUser | null) => void>();
function currentUser(): DemoUser | null {
  const id = localStorage.getItem(SESSION_KEY);
  return id ? db.users.find((u) => u.id === id) ?? null : null;
}
const toSession = (u: DemoUser | null): SessionUser | null =>
  u ? { id: u.id, email: u.email, name: u.name, phone: u.phone, isAdmin: u.isAdmin } : null;
const emit = () => listeners.forEach((l) => l(toSession(currentUser())));

function requireAdmin(): DemoUser {
  const u = currentUser();
  if (!u?.isAdmin) throw new ApiError('Administrator access required.');
  return u;
}

function product(id: string): Product {
  const p = db.catalog.products.find((x) => x.id === id);
  if (!p) throw new ApiError('Product not found.');
  return p;
}

function moveStock(p: Product, change: number, reason: InventoryReason, note: string | null, orderId: string | null, actor: string) {
  if (p.stock + change < 0) throw new ApiError(`Stock for ${p.name} cannot go below zero.`);
  p.stock += change;
  db.inventory.unshift({ id: uid(), product_id: p.id, change, balance_after: p.stock, reason, note, order_id: orderId, actor, created_at: now() });
}

function order(id: string): Order {
  const o = db.orders.find((x) => x.id === id);
  if (!o) throw new ApiError('Order not found.');
  return o;
}

/** Mirrors SQL confirm_payment(): marks paid, then deducts stock atomically or flags the order for attention. */
function confirmPayment(o: Order, pay: Payment, receipt: string) {
  if (o.payment_status === 'paid') return;
  pay.status = 'paid';
  pay.mpesa_receipt = receipt;
  pay.result_desc = 'The service request is processed successfully. (simulated)';
  o.payment_status = 'paid';
  const short = o.stock_deducted ? [] : o.items.filter((it) => product(it.product_id).stock < it.quantity);
  if (o.stock_deducted) {
    // Pay-on-collection order paid by M-Pesa after all: its parts are already set aside.
  } else if (short.length) {
    o.needs_attention = `Paid, but insufficient stock for: ${short.map((s) => s.sku).join(', ')}. Contact customer.`;
  } else {
    o.items.forEach((it) => moveStock(product(it.product_id), -it.quantity, 'order', `Order ${o.reference}`, o.id, 'system'));
    o.stock_deducted = true;
  }
  o.status = 'payment_confirmed';
  o.history.push({ status: 'payment_confirmed', at: now(), note: `M-Pesa receipt ${receipt} (simulated)` });
}

export const demoApi: Api = {
  mode: 'demo',

  async getCatalog(opts) {
    await wait(80);
    const c = clone(db.catalog);
    if (!opts?.includeArchived) c.products = c.products.filter((p) => !p.archived);
    return c;
  },

  async getSettings(): Promise<StoreSettings> {
    await wait(40);
    return clone({
      business: db.business,
      collectionLocations: db.collection_locations,
      deliveryZones: db.delivery_locations,
      testimonials: db.testimonials,
      paymentMode: 'demo',
    });
  },

  async createOrder(input) {
    await wait(300);
    const priced = priceOrder(input, db.catalog.products, db.delivery_locations, db.collection_locations);
    const method = input.payment_method ?? 'mpesa';
    if (method === 'pay_on_collection' && input.fulfilment !== 'collection') throw new ApiError('Paying when you collect is only available for collection orders.');
    const u = currentUser();
    const o: Order = {
      id: uid(), reference: orderReference(), customer_name: priced.name, phone: priced.phone, email: input.email?.trim() || null,
      user_id: u?.id ?? null, fulfilment: input.fulfilment,
      collection_location_id: input.fulfilment === 'collection' ? input.collection_location_id : null,
      delivery_zone_id: input.fulfilment === 'delivery' ? input.delivery_zone_id : null,
      delivery_address: input.fulfilment === 'delivery' ? input.delivery_address?.trim() ?? null : null,
      delivery_instructions: input.delivery_instructions?.trim() || null,
      subtotal: priced.subtotal, fitting_total: priced.fitting_total, delivery_fee: priced.delivery_fee, total: priced.total,
      status: 'received', payment_status: 'pending', payment_method: method, created_at: now(), items: priced.lines,
      history: [{ status: 'received', at: now(), note: method === 'pay_on_collection' ? 'Pay when collecting. Parts set aside.' : null }],
      payments: [], needs_attention: null, stock_deducted: false, is_demo: true,
    };
    // Mirrors SQL create_order(): pay-on-collection orders set their parts aside straight away.
    if (method === 'pay_on_collection') {
      o.items.forEach((it) => moveStock(product(it.product_id), -it.quantity, 'order', `Order ${o.reference} (held for collection)`, o.id, 'checkout'));
      o.stock_deducted = true;
    }
    db.orders.unshift(o);
    save();
    return clone(o);
  },

  async startMpesaPayment(orderId, phone) {
    await wait(600);
    const o = order(orderId);
    const n = normaliseKenyanPhone(phone);
    if (!n) throw new ApiError('Please enter a valid M-Pesa number.');
    if (o.payment_status === 'paid') throw new ApiError('This order is already paid.');
    if (o.status === 'cancelled') throw new ApiError('This order was cancelled.');
    const pay: Payment = {
      id: uid(), order_id: o.id, amount: o.total, phone: n, status: 'processing', checkout_request_id: `ws_CO_DEMO_${Date.now()}`,
      mpesa_receipt: null, result_desc: null, created_at: now(),
    };
    o.payments.unshift(pay);
    o.payment_status = 'processing';
    save();
    return { checkoutRequestId: pay.checkout_request_id!, customerMessage: 'Demo mode: no real STK Push was sent. Use the simulator below.' };
  },

  async refreshPayment() { await wait(50); },

  async simulateMpesaCallback(orderId, outcome) {
    await wait(400);
    const o = order(orderId);
    const pay = o.payments.find((p) => p.status === 'processing');
    if (!pay) throw new ApiError('No payment in progress.');
    if (outcome === 'success') {
      confirmPayment(o, pay, `DEMO${Math.random().toString(36).slice(2, 10).toUpperCase()}`);
    } else {
      pay.status = outcome;
      pay.result_desc = outcome === 'cancelled' ? 'Request cancelled by user (simulated)' : 'Insufficient balance (simulated)';
      o.payment_status = outcome;
    }
    save();
  },

  async getOrder(reference, phone) {
    await wait(120);
    const n = normaliseKenyanPhone(phone);
    const o = db.orders.find((x) => x.reference.toUpperCase() === reference.trim().toUpperCase() && x.phone === n);
    return o ? clone(o) : null;
  },

  // Demo orders are test orders, so they never count as best sellers.
  async bestSellers() { return []; },

  async createBooking(input) {
    await wait(250);
    const b = validateBooking(input);
    (db.bookings ??= []).unshift(b);
    save();
    return clone(b);
  },

  async getBooking(reference, phone) {
    await wait(100);
    const n = normaliseKenyanPhone(phone);
    const b = (db.bookings ?? []).find((x) => x.reference.toUpperCase() === reference.trim().toUpperCase() && x.phone === n);
    return b ? clone(b) : null;
  },

  async requestStockAlert(productId, phone, name) {
    await wait(200);
    const n = normaliseKenyanPhone(phone);
    if (!n) throw new ApiError('Please enter a valid Safaricom number, e.g. 0712 345 678.');
    product(productId);
    const list = (db.stock_alerts ??= []);
    if (!list.some((a) => a.product_id === productId && a.phone === n && !a.notified_at))
      list.unshift({ id: uid(), product_id: productId, phone: n, customer_name: name?.trim() || null, created_at: now(), notified_at: null });
    save();
  },

  async getSession() { return toSession(currentUser()); },
  onAuthChange(cb) { listeners.add(cb); return () => { listeners.delete(cb); }; },

  async signIn(email, password) {
    await wait(300);
    const e = email.trim().toLowerCase();
    if (e === DEMO_ADMIN.email && password === DEMO_ADMIN.password && !db.users.some((u) => u.email === e)) {
      db.users.push({ id: uid(), email: e, name: 'Demo Administrator', phone: null, isAdmin: true, pwHash: await sha(password), garage: [] });
      save();
    }
    const u = db.users.find((x) => x.email === e);
    if (!u || u.pwHash !== (await sha(password))) throw new ApiError('Incorrect email or password.');
    localStorage.setItem(SESSION_KEY, u.id);
    emit();
    return toSession(u)!;
  },

  async signUp({ email, password, name, phone }) {
    await wait(300);
    const e = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === e)) throw new ApiError('An account with this email already exists.');
    if (password.length < 8) throw new ApiError('Password must be at least 8 characters.');
    const u: DemoUser = { id: uid(), email: e, name: name.trim(), phone: normaliseKenyanPhone(phone), isAdmin: false, pwHash: await sha(password), garage: [] };
    db.users.push(u);
    save();
    localStorage.setItem(SESSION_KEY, u.id);
    emit();
    return toSession(u);
  },

  async signOut() { localStorage.removeItem(SESSION_KEY); emit(); },

  async myOrders() {
    await wait(100);
    const u = currentUser();
    if (!u) return [];
    return clone(db.orders.filter((o) => o.user_id === u.id || (u.phone && o.phone === u.phone)));
  },

  async loadGarage() { const u = currentUser(); return u ? clone(u.garage) : null; },
  async saveGarage(bikes) { const u = currentUser(); if (u) { u.garage = clone(bikes); save(); } },

  admin: {
    async listOrders() { requireAdmin(); await wait(100); return clone(db.orders); },

    async updateOrderStatus(orderId, status: OrderStatus, note) {
      const a = requireAdmin();
      const o = order(orderId);
      const prepUnpaid = o.payment_method === 'pay_on_collection' && (status === 'processing' || status === 'ready_for_collection');
      if (status !== 'cancelled' && o.payment_status !== 'paid' && status !== 'received' && !prepUnpaid)
        throw new ApiError('Payment has not been confirmed for this order.');
      if (status === 'cancelled' && o.stock_deducted) {
        o.items.forEach((it) => moveStock(product(it.product_id), it.quantity, 'return', `Cancelled order ${o.reference}`, o.id, a.email));
        o.stock_deducted = false;
      }
      o.status = status;
      o.history.push({ status, at: now(), note });
      save();
    },

    async recordCounterPayment(orderId, method, note) {
      requireAdmin();
      const o = order(orderId);
      if (o.payment_method !== 'pay_on_collection') throw new ApiError('This order is paid with M-Pesa, not at the counter.');
      if (o.payment_status === 'paid') throw new ApiError('This order is already paid.');
      if (o.status === 'cancelled') throw new ApiError('This order was cancelled.');
      o.payment_status = 'paid';
      o.history.push({ status: o.status, at: now(), note: `Paid at the counter (${method})${note?.trim() ? `: ${note.trim()}` : ''}` });
      save();
    },

    async markRefunded(orderId, note) {
      requireAdmin();
      const o = order(orderId);
      if (o.payment_status !== 'paid') throw new ApiError('Only paid orders can be marked refunded.');
      o.payment_status = 'refunded';
      o.payments.forEach((p) => p.status === 'paid' && (p.status = 'refunded'));
      o.history.push({ status: o.status, at: now(), note: `Refund recorded: ${note}` });
      save();
    },

    async saveProduct(input) {
      const a = requireAdmin();
      await wait(150);
      const sku = input.sku.trim();
      if (!sku || !input.name.trim()) throw new ApiError('SKU and name are required.');
      if (db.catalog.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== input.id))
        throw new ApiError(`SKU ${sku} is already used by another product.`);
      const slug = input.slug?.trim() || slugify(`${input.name}-${sku}`);
      if (db.catalog.products.some((p) => p.slug === slug && p.id !== input.id)) throw new ApiError('URL slug already in use.');
      const { initial_stock, ...rest } = input;
      let p = input.id ? db.catalog.products.find((x) => x.id === input.id) : undefined;
      if (p) Object.assign(p, rest, { slug, sku });
      else {
        p = { ...rest, id: uid(), slug, sku, created_at: now(), stock: 0, is_demo: false } as Product;
        db.catalog.products.unshift(p);
        if (initial_stock && initial_stock > 0) moveStock(p, initial_stock, 'restock', 'Opening stock', null, a.email);
      }
      save();
      return clone(p);
    },

    async setArchived(id, archived) { requireAdmin(); product(id).archived = archived; save(); },

    async saveFitments(id, fitments, complete) {
      requireAdmin();
      const p = product(id);
      p.fitments = clone(fitments);
      p.fitment_complete = complete;
      save();
    },

    async adjustStock(id, change, reason, note) {
      const a = requireAdmin();
      if (!Number.isInteger(change) || change === 0) throw new ApiError('Enter a whole-number change.');
      moveStock(product(id), change, reason, note, null, a.email);
      save();
    },

    async setLowStockThreshold(id, t) { requireAdmin(); product(id).low_stock_threshold = Math.max(0, Math.floor(t)); save(); },

    async inventoryHistory(id) {
      requireAdmin();
      return clone(id ? db.inventory.filter((t) => t.product_id === id) : db.inventory.slice(0, 200));
    },

    async uploadImage(file) {
      requireAdmin();
      if (file.size > 1_500_000) throw new ApiError('In demo mode images must be under 1.5 MB (stored in your browser).');
      return await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new ApiError('Could not read image.'));
        r.readAsDataURL(file);
      });
    },

    async upsert(table: RefTable, row) {
      requireAdmin();
      const list = tableRef(table) as { id: string }[];
      const r = row as { id?: string };
      const withId = { ...r, id: r.id || uid() };
      const i = list.findIndex((x) => x.id === withId.id);
      if (i >= 0) list[i] = { ...list[i], ...withId };
      else list.push(withId);
      save();
      return clone(withId);
    },

    async remove(table, id) {
      requireAdmin();
      if (table === 'motorcycle_variants' && db.catalog.products.some((p) => p.fitments.some((f) => f.variant_id === id)))
        throw new ApiError('This variant has fitment records. Remove them first.');
      if (table === 'product_categories' && db.catalog.products.some((p) => p.category_id === id))
        throw new ApiError('Products still use this category.');
      const list = tableRef(table) as { id: string }[];
      const i = list.findIndex((x) => x.id === id);
      if (i >= 0) list.splice(i, 1);
      save();
    },

    async saveBusinessSettings(s) { requireAdmin(); db.business = clone(s); save(); },

    async importProducts(rows) {
      const a = requireAdmin();
      const report: ImportReport = { created: 0, updated: 0, skipped: [], warnings: [] };
      const c = db.catalog;
      rows.forEach((r, idx) => {
        const rowNo = idx + 2;
        const sku = r.sku?.trim();
        if (!sku) return report.skipped.push({ row: rowNo, reason: 'Missing SKU' });
        if (!r.name?.trim()) return report.skipped.push({ row: rowNo, reason: 'Missing product name' });
        const price = Number(String(r.price ?? '').replace(/[^\d.]/g, ''));
        if (!r.price || !isFinite(price) || price <= 0) return report.skipped.push({ row: rowNo, reason: `Missing or invalid price for ${sku}` });
        let category = c.categories.find((x) => x.name.toLowerCase() === (r.category ?? '').toLowerCase());
        if (!category) {
          if (!r.category) return report.skipped.push({ row: rowNo, reason: `Missing category for ${sku}` });
          category = { id: uid(), name: r.category, slug: slugify(r.category), icon: 'box', description: null, sort_order: c.categories.length + 1, active: true };
          c.categories.push(category);
          report.warnings.push({ row: rowNo, message: `Created new category "${r.category}"` });
        }
        let sub = r.subcategory ? c.subcategories.find((x) => x.category_id === category!.id && x.name.toLowerCase() === r.subcategory.toLowerCase()) : undefined;
        if (r.subcategory && !sub) { sub = { id: uid(), category_id: category.id, name: r.subcategory, slug: slugify(r.subcategory) }; c.subcategories.push(sub); }
        let brand = r.brand ? c.brands.find((x) => x.name.toLowerCase() === r.brand.toLowerCase()) : undefined;
        if (r.brand && !brand) { brand = { id: uid(), name: r.brand, slug: slugify(r.brand) }; c.brands.push(brand); }
        const fitments = parseFits(r.fits ?? '').flatMap((f) => {
          const mf = c.manufacturers.find((m) => m.name.toLowerCase() === f.make.toLowerCase());
          const md = mf && c.models.find((m) => m.manufacturer_id === mf.id && m.name.toLowerCase() === f.model.toLowerCase());
          const v = md && c.variants.find((x) => x.model_id === md.id && (!f.cc || x.engine_cc === f.cc));
          if (!v) { report.warnings.push({ row: rowNo, message: `${sku}: motorcycle "${f.make} ${f.model}" not in catalogue, so fitment was skipped` }); return []; }
          return [{ variant_id: v.id, status: 'unverified' as const, notes: 'Imported, please verify' }];
        });
        if (!r.fits) report.warnings.push({ row: rowNo, message: `${sku}: no compatibility information` });
        report.warnings.push({ row: rowNo, message: `${sku}: no images` });
        const stock = Math.max(0, Math.floor(Number(r.stock) || 0));
        const existing = c.products.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
        const fields = {
          name: r.name.trim(), category_id: category.id, subcategory_id: sub?.id ?? null, brand_id: brand?.id ?? null,
          classification: (r.classification ?? '').toLowerCase().startsWith('oem') ? 'oem' as const : /^after/i.test(r.classification ?? '') ? 'aftermarket' as const : 'unspecified' as const,
          price: Math.round(price), oem_number: r.oem_number || null, part_number: r.part_number || null,
          description: r.description ?? '', warranty: r.warranty || null, featured: /^(yes|true|1)$/i.test(r.featured ?? ''),
          low_stock_threshold: Number(r.low_stock_threshold) || 3,
        };
        // Fitting (labour) price: blank leaves it as it is, "none" removes it.
        const fitRaw = (r.fitting_price ?? '').trim();
        const fitNum = Number(fitRaw.replace(/[^\d.]/g, ''));
        const fitting = !fitRaw ? undefined : /^(none|no|-)$/i.test(fitRaw) ? null : fitNum > 0 ? Math.round(fitNum) : undefined;
        if (fitRaw && fitting === undefined) report.warnings.push({ row: rowNo, message: `${sku}: fitting price "${fitRaw}" not understood, so it was left as it was` });
        if (fitting !== undefined) (fields as typeof fields & { fitting_price?: number | null }).fitting_price = fitting;
        if (existing) {
          Object.assign(existing, fields);
          if (r.specs) existing.specs = parseSpecs(r.specs);
          if (fitments.length) existing.fitments = fitments;
          if (r.stock !== undefined && r.stock !== '' && stock !== existing.stock) moveStock(existing, stock - existing.stock, 'import', 'CSV import', null, a.email);
          report.updated++;
        } else {
          const p: Product = {
            ...fields, id: uid(), sku, slug: slugify(`${r.name}-${sku}`), archived: false, fitment_complete: false, is_demo: false,
            created_at: now(), images: [], specs: parseSpecs(r.specs ?? ''), fitments, relations: [], stock: 0,
          };
          c.products.unshift(p);
          if (stock) moveStock(p, stock, 'import', 'CSV import', null, a.email);
          report.created++;
        }
      });
      save();
      return report;
    },

    async listBookings() { requireAdmin(); await wait(80); return clone(db.bookings ?? []); },

    async updateBooking(id, status, confirmedFor, note) {
      requireAdmin();
      const b = (db.bookings ?? []).find((x) => x.id === id);
      if (!b) throw new ApiError('Booking not found.');
      if (status === 'confirmed' && !confirmedFor) throw new ApiError('Choose the agreed date and time.');
      b.status = status;
      if (confirmedFor !== null) b.confirmed_for = confirmedFor;
      b.staff_note = note?.trim() || b.staff_note;
      save();
    },

    async listStockAlerts() { requireAdmin(); await wait(60); return clone(db.stock_alerts ?? []); },

    async markAlertNotified(id) {
      requireAdmin();
      const a = (db.stock_alerts ?? []).find((x) => x.id === id);
      if (a) { a.notified_at = now(); save(); }
    },

    async resetDemo() { const users = db.users; db = fresh(); db.users = users; save(); },
  },
};

function tableRef(t: RefTable): unknown[] {
  switch (t) {
    case 'manufacturers': return db.catalog.manufacturers;
    case 'motorcycle_models': return db.catalog.models;
    case 'motorcycle_variants': return db.catalog.variants;
    case 'product_categories': return db.catalog.categories;
    case 'product_subcategories': return db.catalog.subcategories;
    case 'brands': return db.catalog.brands;
    case 'collection_locations': return db.collection_locations;
    case 'delivery_locations': return db.delivery_locations;
    case 'testimonials': return db.testimonials;
  }
}
