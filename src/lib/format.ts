import type { OrderStatus, PaymentStatus } from '../types';

const ksh = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 });
export const formatKsh = (n: number) => `KSh ${ksh.format(Math.round(n))}`;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Normalise a Kenyan mobile number to 2547XXXXXXXX / 2541XXXXXXXX. Returns null if invalid. */
export function normaliseKenyanPhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, '');
  let n = digits;
  if (n.startsWith('0') && n.length === 10) n = '254' + n.slice(1);
  else if ((n.startsWith('7') || n.startsWith('1')) && n.length === 9) n = '254' + n;
  return /^254(7|1)\d{8}$/.test(n) ? n : null;
}

/** tel: link that works from any SIM (+254...), falling back to the digits as entered. */
export const telHref = (p: string) => {
  const n = normaliseKenyanPhone(p);
  return `tel:${n ? '+' + n : p.replace(/[^\d+]/g, '')}`;
};

export const displayPhone = (p: string) => {
  const n = normaliseKenyanPhone(p);
  return n ? `+254 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : p;
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  received: 'Order Received',
  payment_confirmed: 'Payment Confirmed',
  processing: 'Processing',
  ready_for_collection: 'Ready for Collection',
  dispatched: 'Dispatched',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  paid: 'Paid',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

/**
 * Google Maps link for an address. Floor and "junction of" wording is dropped so Maps finds the building
 * ("Rehema College House, Ground Floor, junction of University Way and ..." -> "Rehema College House, University Way and ...").
 */
export const mapsHref = (address: string) => {
  const q = address
    .replace(/\b(ground|first|second|third|\d+(st|nd|rd|th))\s+floor\s*,?\s*/gi, '')
    .replace(/\bjunction of\s+/gi, '')
    .replace(/\s{2,}/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
};
