import type {
  Booking, BookingStatus, BusinessSettings, Catalog, CollectionLocation, DeliveryZone, Fitment, GarageBike, ImportReport, ImportRow,
  InventoryReason, InventoryTransaction, NewBookingInput, NewOrderInput, Order, OrderStatus, Product, SessionUser, StockAlert, StoreSettings, Testimonial,
} from '../../types';

export type RefTable =
  | 'manufacturers' | 'motorcycle_models' | 'motorcycle_variants'
  | 'product_categories' | 'product_subcategories' | 'brands'
  | 'collection_locations' | 'delivery_locations' | 'testimonials';

export type ProductInput = Omit<Product, 'id' | 'created_at' | 'stock' | 'is_demo'> & { id?: string; initial_stock?: number };

export interface PaymentStart { checkoutRequestId: string; customerMessage: string }

export interface Api {
  mode: 'demo' | 'live';

  getCatalog(opts?: { includeArchived?: boolean }): Promise<Catalog>;
  getSettings(): Promise<StoreSettings>;

  /** Server validates prices, stock and delivery fee; client totals are never trusted. */
  createOrder(input: NewOrderInput): Promise<Order>;
  /** Sends an M-Pesa STK Push to the customer's phone for the order total. */
  startMpesaPayment(orderId: string, phone: string): Promise<PaymentStart>;
  /** Asks the server to reconcile a processing payment with M-Pesa (STK query). */
  refreshPayment(orderId: string): Promise<void>;
  /** Public order lookup requires the phone number used at checkout. */
  getOrder(reference: string, phone: string): Promise<Order | null>;
  /** DEMO MODE ONLY: stands in for the M-Pesa callback. */
  simulateMpesaCallback?(orderId: string, outcome: 'success' | 'failed' | 'cancelled'): Promise<void>;

  /** Products that sold most on the website in the last 90 days (paid orders), most sold first. Empty in demo mode. */
  bestSellers(): Promise<string[]>;

  /** Repair booking or fleet enquiry. Returns the stored booking; staff confirm the time. */
  createBooking(input: NewBookingInput): Promise<Booking>;
  /** Public lookup needs the phone number used when booking. */
  getBooking(reference: string, phone: string): Promise<Booking | null>;
  /** Back-in-stock request for an out-of-stock product. */
  requestStockAlert(productId: string, phone: string, name: string | null): Promise<void>;

  getSession(): Promise<SessionUser | null>;
  onAuthChange(cb: (u: SessionUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<SessionUser>;
  signUp(input: { email: string; password: string; name: string; phone: string }): Promise<SessionUser | null>;
  signOut(): Promise<void>;
  myOrders(): Promise<Order[]>;
  loadGarage(): Promise<GarageBike[] | null>;
  saveGarage(bikes: GarageBike[]): Promise<void>;

  admin: {
    listOrders(): Promise<Order[]>;
    updateOrderStatus(orderId: string, status: OrderStatus, note: string | null): Promise<void>;
    markRefunded(orderId: string, note: string): Promise<void>;
    /** Pay-on-collection orders: records cash or card taken at the counter. */
    recordCounterPayment(orderId: string, method: 'cash' | 'card', note: string | null): Promise<void>;
    saveProduct(p: ProductInput): Promise<Product>;
    setArchived(productId: string, archived: boolean): Promise<void>;
    saveFitments(productId: string, fitments: Fitment[], complete: boolean): Promise<void>;
    adjustStock(productId: string, change: number, reason: InventoryReason, note: string | null): Promise<void>;
    setLowStockThreshold(productId: string, threshold: number): Promise<void>;
    inventoryHistory(productId?: string): Promise<InventoryTransaction[]>;
    uploadImage(file: File): Promise<string>;
    upsert(table: RefTable, row: object): Promise<{ id: string }>;
    remove(table: RefTable, id: string): Promise<void>;
    saveBusinessSettings(s: BusinessSettings): Promise<void>;
    importProducts(rows: ImportRow[]): Promise<ImportReport>;
    listBookings(): Promise<Booking[]>;
    updateBooking(id: string, status: BookingStatus, confirmedFor: string | null, note: string | null): Promise<void>;
    listStockAlerts(): Promise<StockAlert[]>;
    markAlertNotified(id: string): Promise<void>;
    resetDemo?(): Promise<void>;
  };
}

export type { CollectionLocation, DeliveryZone, Testimonial };
