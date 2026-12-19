// Domain model. Mirrors the Supabase/PostgreSQL schema in supabase/migrations.
// All money values are whole Kenya Shillings (KSh).

export type ID = string;

export interface Manufacturer { id: ID; name: string; slug: string; sort_order: number }
export interface MotoModel { id: ID; manufacturer_id: ID; name: string; slug: string; popular: boolean }
/** A specific buildable motorcycle: model + engine capacity + production year range. */
export type Powertrain = 'petrol' | 'electric';
/** A model + engine (petrol: engine_cc) or motor (electric: optional motor_kw) + year range. */
export interface Variant { id: ID; model_id: ID; powertrain: Powertrain; engine_cc: number | null; motor_kw: number | null; year_from: number; year_to: number | null; label: string | null }

export interface Category { id: ID; name: string; slug: string; icon: string; description: string | null; sort_order: number; active: boolean }
export interface Subcategory { id: ID; category_id: ID; name: string; slug: string }
export interface Brand { id: ID; name: string; slug: string }

/** 'unspecified' = not stated by the supplier (imported products); the shop shows no OEM/aftermarket label. */
export type Classification = 'oem' | 'aftermarket' | 'unspecified';
export type FitmentStatus = 'confirmed' | 'unverified' | 'incompatible';
export type RelationKind = 'similar' | 'alternative' | 'accessory' | 'bought_together';

export interface ProductImage { id: ID; url: string; alt: string; sort_order: number }
export interface ProductSpec { label: string; value: string }
export interface Fitment { variant_id: ID; status: FitmentStatus; notes: string | null }
export interface ProductRelation { related_id: ID; kind: RelationKind }

export interface Product {
  id: ID;
  slug: string;
  sku: string;
  name: string;
  brand_id: ID | null;
  category_id: ID;
  subcategory_id: ID | null;
  classification: Classification;
  oem_number: string | null;
  part_number: string | null;
  description: string;
  price: number;
  warranty: string | null;
  /** Picked by staff for the homepage ("Picked by our team"). Imported from the Odoo favourites star. */
  featured: boolean;
  archived: boolean;
  /** Admin asserts the fitment list is complete: bikes not listed are "not compatible". */
  fitment_complete: boolean;
  is_demo: boolean;
  created_at: string;
  images: ProductImage[];
  specs: ProductSpec[];
  fitments: Fitment[];
  relations: ProductRelation[];
  stock: number;
  low_stock_threshold: number;
  /** Labour charge for fitting one of these at our workshop (KSh). Null = fitting not offered online. */
  fitting_price?: number | null;
}

export interface Catalog {
  manufacturers: Manufacturer[];
  models: MotoModel[];
  variants: Variant[];
  categories: Category[];
  subcategories: Subcategory[];
  brands: Brand[];
  products: Product[];
}

export interface BusinessSettings {
  business_name: string;
  tagline: string;
  address: string;
  phone: string;
  whatsapp: string; // international format without +, e.g. 2547XXXXXXXX
  email: string;
  opening_hours: string;
  about: string;
  returns_policy: string;
  delivery_info: string;
  /** Social media page URLs; empty hides the link. Missing (older saved settings) falls back to the defaults in lib/social.ts. */
  instagram?: string;
  facebook?: string;
  /** Fields still holding placeholder values; shown with a "to be confirmed" marker in admin. */
  placeholders: string[];
}

export interface CollectionLocation { id: ID; name: string; address: string; instructions: string; hours: string; active: boolean }
export interface DeliveryZone { id: ID; county: string; area: string; fee: number; notes: string | null; active: boolean }

export interface StoreSettings {
  business: BusinessSettings;
  collectionLocations: CollectionLocation[];
  deliveryZones: DeliveryZone[];
  testimonials: Testimonial[];
  paymentMode: 'demo' | 'sandbox' | 'production';
}

export type OrderStatus =
  | 'received'
  | 'payment_confirmed'
  | 'processing'
  | 'ready_for_collection'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'refunded';
export type Fulfilment = 'collection' | 'delivery';

/** fitting_fee: labour for fitting this line at the workshop (0 = part only). */
export interface OrderItem { product_id: ID; name: string; sku: string; unit_price: number; quantity: number; fitment_note: string | null; fitting_fee?: number }
export interface OrderEvent { status: OrderStatus; at: string; note: string | null }

export interface Payment {
  id: ID;
  order_id: ID;
  amount: number;
  phone: string;
  status: PaymentStatus;
  checkout_request_id: string | null;
  mpesa_receipt: string | null;
  result_desc: string | null;
  created_at: string;
}

/** How the customer pays: M-Pesa online, or cash/card at the counter when collecting. */
export type PaymentMethod = 'mpesa' | 'pay_on_collection';

export interface Order {
  id: ID;
  reference: string;
  customer_name: string;
  phone: string;
  email: string | null;
  user_id: ID | null;
  fulfilment: Fulfilment;
  collection_location_id: ID | null;
  delivery_zone_id: ID | null;
  delivery_address: string | null;
  delivery_instructions: string | null;
  /** Parts plus fitting. fitting_total is the fitting part of it. */
  subtotal: number;
  fitting_total?: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  created_at: string;
  items: OrderItem[];
  history: OrderEvent[];
  payments: Payment[];
  /** Set when payment was confirmed but stock had already run out — needs staff attention. */
  needs_attention: string | null;
  stock_deducted: boolean;
  is_demo: boolean;
}

export interface NewOrderInput {
  customer_name: string;
  phone: string;
  email: string | null;
  fulfilment: Fulfilment;
  collection_location_id: ID | null;
  delivery_zone_id: ID | null;
  delivery_address: string | null;
  delivery_instructions: string | null;
  /** Defaults to M-Pesa. Pay on collection is only allowed for collection orders. */
  payment_method?: PaymentMethod;
  /** fitting: fit this part at our workshop (collection orders only, products with a fitting price). */
  items: { product_id: ID; quantity: number; fitment_note: string | null; fitting?: boolean }[];
}

export type InventoryReason = 'order' | 'restock' | 'adjustment' | 'correction' | 'import' | 'return';
export interface InventoryTransaction {
  id: ID;
  product_id: ID;
  change: number;
  balance_after: number;
  reason: InventoryReason;
  note: string | null;
  order_id: ID | null;
  actor: string | null;
  created_at: string;
}

export interface SessionUser { id: ID; email: string; name: string; phone: string | null; isAdmin: boolean }

/** A motorcycle saved in "My Garage". */
export interface GarageBike { id: ID; variant_id: ID; year: number; nickname: string | null; registration: string | null }

export type Compatibility = 'confirmed' | 'possible' | 'not' | 'unknown';

export interface ImportRow { [column: string]: string }
export interface ImportReport { created: number; updated: number; skipped: { row: number; reason: string }[]; warnings: { row: number; message: string }[] }

export interface Testimonial { id: ID; quote: string; author: string; context: string | null; published: boolean }

/** A repair or servicing booking, or a fleet enquiry. Staff confirm the time with the customer. */
export type BookingKind = 'repair' | 'fleet';
export type BookingStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled';
export type BookingSlot = 'morning' | 'afternoon' | 'any';
export interface Booking {
  id: ID;
  reference: string;
  kind: BookingKind;
  customer_name: string;
  phone: string;
  /** Fleet enquiries: business name and number of motorcycles. */
  company: string | null;
  fleet_size: number | null;
  bike: string;
  service: string;
  problem: string;
  preferred_date: string | null;
  preferred_slot: BookingSlot;
  status: BookingStatus;
  /** Set by staff when they confirm: the agreed drop-off date and time. */
  confirmed_for: string | null;
  staff_note: string | null;
  created_at: string;
}
export interface NewBookingInput {
  kind: BookingKind;
  customer_name: string;
  phone: string;
  company?: string | null;
  fleet_size?: number | null;
  bike: string;
  service: string;
  problem: string;
  preferred_date: string | null;
  preferred_slot: BookingSlot;
}

/** A customer asking to be told when an out-of-stock part is back. Staff send the message. */
export interface StockAlert { id: ID; product_id: ID; customer_name: string | null; phone: string; created_at: string; notified_at: string | null }
