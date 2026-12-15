import type { Catalog, DeliveryZone, CollectionLocation, NewOrderInput, Product } from '../../types';
import { normaliseKenyanPhone } from '../format';

export class ApiError extends Error {}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function orderReference(date = new Date()): string {
  const d = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  let r = '';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  bytes.forEach((b) => (r += ALPHABET[b % ALPHABET.length]));
  return `ZT-${d}-${r}`;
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
    return { product_id: p.id, name: p.name, sku: p.sku, unit_price: p.price, quantity: it.quantity, fitment_note: it.fitment_note };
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
  const subtotal = lines.reduce((s, l) => s + l.unit_price * l.quantity, 0);
  return { name, phone, lines, subtotal, delivery_fee, total: subtotal + delivery_fee };
}

export const emptyCatalog = (): Catalog => ({ manufacturers: [], models: [], variants: [], categories: [], subcategories: [], brands: [], products: [] });
