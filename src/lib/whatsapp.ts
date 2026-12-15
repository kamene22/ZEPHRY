import { normaliseKenyanPhone } from './format';

/** WhatsApp click-to-chat link. Opens a chat with the business number and a prefilled message. */
export function waLink(number: string, message: string): string {
  const n = normaliseKenyanPhone(number) ?? number.replace(/[^\d]/g, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}

export const waMessages = {
  general: () => 'Hello Zephyr Tai, I need help finding a motorcycle part.',
  photoHelp: (bike?: string) =>
    `Hello Zephyr Tai, I need help identifying a part.${bike ? `\nMotorcycle: ${bike}` : '\nMotorcycle make and model: '}\nI will send a photo of the part / my motorcycle.\nWhat I need: `,
  product: (name: string, sku: string, bike?: string, url?: string) =>
    `Hello Zephyr Tai, I'm asking about: ${name} (SKU ${sku}).${url ? `\n${url}` : ''}${bike ? `\nMy motorcycle: ${bike}` : ''}\nCan you confirm it fits? I can send a photo.`,
  search: (q: string) => `Hello Zephyr Tai, I couldn't find "${q}" on the website. I can send a photo of the part. Can you help?`,
  cart: (lines: string) => `Hello Zephyr Tai, I have a question about my cart:\n${lines}`,
  order: (ref: string) => `Hello Zephyr Tai, I'm asking about my order ${ref}.`,
  repair: (o: { service?: string; bike?: string; problem?: string; when?: string } = {}) =>
    `Hello Zephyr Tai, I'd like to book a repair.\nMotorcycle: ${o.bike || ''}\nService: ${o.service || ''}\nProblem: ${o.problem || ''}${o.when ? `\nPreferred day: ${o.when}` : ''}\nI will send a photo or short video of the fault.`,
};
