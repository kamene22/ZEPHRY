import type { Booking, NewBookingInput, Catalog, DeliveryZone, CollectionLocation, NewOrderInput, Product } from '../../types';
import { normaliseKenyanPhone } from '../format';

export class ApiError extends Error {}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function orderReference(date = new Date(), prefix = 'ZT'): string {
  const d = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  let r = '';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  bytes.forEach((b) => (r += ALPHABET[b % ALPHABET.length]));
  return `${prefix}-${d}-${r}`;
}

/**
 * Validates an order the same way the database function `create_order` does.
 * Prices and the delivery fee always come from the catalogue/settings, never from the client.
 */
export function priceOrder(
  input: NewOrderInput,
  products: Product[],
  zones: DeliveryZone[],
  locations: CollectionLocation[],
) {
  const name = input.customer_name.trim();
  if (name.length < 2) throw new ApiError('Please enter your name.');
  const phone = normaliseKenyanPhone(input.phone);
  if (!phone) throw new ApiError('Please enter a valid Safaricom number, e.g. 0712 345 678.');
  if (!input.items.length) throw new ApiError('Your cart is empty.');

  const lines = input.items.map((it) => {
    const p = products.find((x) => x.id === it.product_id && !x.archived);
    if (!p) throw new ApiError('One of the items in your cart is no longer available.');
    if (!Number.isInteger(it.quantity) || it.quantity < 1) throw new ApiError('Invalid quantity.');
    if (it.quantity > p.stock)
      throw new ApiError(p.stock === 0 ? `${p.name} is out of stock.` : `Only ${p.stock} of ${p.name} available.`);
    if (it.fitting && p.fitting_price == null) throw new ApiError(`Fitting is not offered online for ${p.name}.`);
    if (it.fitting && input.fulfilment !== 'collection') throw new ApiError('Fitting is done at our workshop. Please choose collection.');
    const fitting_fee = it.fitting ? p.fitting_price! * it.quantity : 0;
    return { product_id: p.id, name: p.name, sku: p.sku, unit_price: p.price, quantity: it.quantity, fitment_note: it.fitment_note, fitting_fee };
  });

  let delivery_fee = 0;
  if (input.fulfilment === 'delivery') {
    const z = zones.find((x) => x.id === input.delivery_zone_id && x.active);
    if (!z) throw new ApiError('Please choose a delivery area.');
    if (!input.delivery_address?.trim()) throw new ApiError('Please enter a delivery address.');
    delivery_fee = z.fee;
  } else {
    const l = locations.find((x) => x.id === input.collection_location_id && x.active);
    if (!l) throw new ApiError('Please choose a collection point.');
  }
  const fitting_total = lines.reduce((s, l) => s + l.fitting_fee, 0);
  const subtotal = lines.reduce((s, l) => s + l.unit_price * l.quantity, 0) + fitting_total;
  return { name, phone, lines, subtotal, fitting_total, delivery_fee, total: subtotal + delivery_fee };
}

export const emptyCatalog = (): Catalog => ({ manufacturers: [], models: [], variants: [], categories: [], subcategories: [], brands: [], products: [] });

/** Mirrors SQL create_booking(): checks the booking and fills in the reference and status. */
export function validateBooking(input: NewBookingInput): Booking {
  const name = input.customer_name.trim();
  if (name.length < 2) throw new ApiError('Please enter your name.');
  const phone = normaliseKenyanPhone(input.phone);
  if (!phone) throw new ApiError('Please enter a valid Safaricom number, e.g. 0712 345 678.');
  if (input.kind === 'repair' && !input.bike.trim()) throw new ApiError('Please tell us your motorcycle make and model.');
  if (input.kind === 'fleet' && !(input.fleet_size && input.fleet_size > 0)) throw new ApiError('Please tell us how many motorcycles are in your fleet.');
  if (input.preferred_date) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (new Date(`${input.preferred_date}T00:00:00`) < today) throw new ApiError('Please choose a date from today onwards.');
  }
  const cut = (s: string | null | undefined, n: number) => (s ?? '').trim().slice(0, n);
  return {
    id: crypto.randomUUID(), reference: orderReference(new Date(), 'BK'), kind: input.kind, customer_name: cut(name, 120), phone,
    company: cut(input.company, 120) || null, fleet_size: input.kind === 'fleet' ? Math.floor(input.fleet_size ?? 0) : null,
    bike: cut(input.bike, 160), service: cut(input.service, 120), problem: cut(input.problem, 1000),
    preferred_date: input.preferred_date || null, preferred_slot: input.preferred_slot,
    status: 'requested', confirmed_for: null, staff_note: null, created_at: new Date().toISOString(),
  };
}
