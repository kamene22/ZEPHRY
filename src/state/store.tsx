import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { emptyCatalog } from '../lib/api/shared';
import type { Catalog, GarageBike, Product, SessionUser, StoreSettings } from '../types';
import { demoBusiness } from '../lib/demoData';
import { uid } from '../lib/format';

/* ───────────── Catalogue + settings ───────────── */
interface StoreCtx {
  catalog: Catalog;
  settings: StoreSettings;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  productById: (id: string) => Product | undefined;
}
const defaultSettings: StoreSettings = { business: demoBusiness, collectionLocations: [], deliveryZones: [], testimonials: [], paymentMode: 'demo' };
const Store = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog());
  const [settings, setSettings] = useState<StoreSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([api.getCatalog(), api.getSettings()]);
      setCatalog(c);
      setSettings(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the catalogue.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);
  const byId = useMemo(() => new Map(catalog.products.map((p) => [p.id, p])), [catalog.products]);
  const value = useMemo(() => ({ catalog, settings, loading, error, reload, productById: (id: string) => byId.get(id) }), [catalog, settings, loading, error, reload, byId]);
  return <Store.Provider value={value}>{children}</Store.Provider>;
}
export const useStore = () => useContext(Store)!;

/* ───────────── Auth ───────────── */
const Auth = createContext<{ user: SessionUser | null; ready: boolean }>({ user: null, ready: false });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.getSession().then((u) => { setUser(u); setReady(true); });
    return api.onAuthChange(setUser);
  }, []);
  return <Auth.Provider value={{ user, ready }}>{children}</Auth.Provider>;
}
export const useAuth = () => useContext(Auth);

/* ───────────── Cart (persisted in the browser) ───────────── */
/** fit: fit this part at our workshop (only offered when the product has a fitting price). */
export interface CartLine { product_id: string; quantity: number; bike_id: string | null; fit?: boolean }
interface CartCtx {
  lines: CartLine[];
  count: number;
  add: (productId: string, qty?: number, fit?: boolean) => void;
  setFit: (productId: string, fit: boolean) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  lastAdded: { productId: string; at: number } | null;
}
const CART_KEY = 'zt-cart-v1';
const Cart = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem(CART_KEY) ?? '[]'); } catch { return []; }
  });
  const [lastAdded, setLastAdded] = useState<CartCtx['lastAdded']>(null);
  const { productById } = useStore();
  const { activeBike } = useGarage();
  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(lines)); }, [lines]);

  const cap = useCallback((id: string, q: number) => {
    const p = productById(id);
    return p ? Math.max(0, Math.min(q, p.stock)) : q;
  }, [productById]);

  const value = useMemo<CartCtx>(() => ({
    lines,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    lastAdded,
    add: (id, qty = 1, fit) => {
      setLines((ls) => {
        const ex = ls.find((l) => l.product_id === id);
        const next = cap(id, (ex?.quantity ?? 0) + qty);
        if (next <= 0) return ls;
        const f = fit ?? ex?.fit ?? false;
        return ex ? ls.map((l) => (l.product_id === id ? { ...l, quantity: next, fit: f } : l)) : [...ls, { product_id: id, quantity: next, bike_id: activeBike?.id ?? null, fit: f }];
      });
      setLastAdded({ productId: id, at: Date.now() });
    },
    setQty: (id, qty) => setLines((ls) => ls.map((l) => (l.product_id === id ? { ...l, quantity: Math.max(1, cap(id, qty)) } : l))),
    setFit: (id, fit) => setLines((ls) => ls.map((l) => (l.product_id === id ? { ...l, fit } : l))),
    remove: (id) => setLines((ls) => ls.filter((l) => l.product_id !== id)),
    clear: () => setLines([]),
  }), [lines, lastAdded, cap, activeBike]);
  return <Cart.Provider value={value}>{children}</Cart.Provider>;
}
export const useCart = () => useContext(Cart)!;

/* ───────────── My Garage ───────────── */
interface GarageCtx {
  bikes: GarageBike[];
  activeBike: GarageBike | null;
  addBike: (b: Omit<GarageBike, 'id'>) => GarageBike;
  removeBike: (id: string) => void;
  updateBike: (id: string, patch: Partial<GarageBike>) => void;
  setActive: (id: string | null) => void;
}
const GARAGE_KEY = 'zt-garage-v1';
const Garage = createContext<GarageCtx | null>(null);

export function GarageProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<{ bikes: GarageBike[]; activeId: string | null }>(() => {
    try { return JSON.parse(localStorage.getItem(GARAGE_KEY) ?? '') ?? { bikes: [], activeId: null }; } catch { return { bikes: [], activeId: null }; }
  });
  useEffect(() => { localStorage.setItem(GARAGE_KEY, JSON.stringify(state)); }, [state]);

  // When a customer signs in, merge their saved garage with this browser's garage.
  useEffect(() => {
    if (!user) return;
    api.loadGarage().then((remote) => {
      if (!remote) return;
      setState((s) => {
        const seen = new Set(remote.map((b) => `${b.variant_id}-${b.year}`));
        const merged = [...remote, ...s.bikes.filter((b) => !seen.has(`${b.variant_id}-${b.year}`))];
        if (merged.length !== remote.length) api.saveGarage(merged).catch(() => {});
        return { bikes: merged, activeId: s.activeId && merged.some((b) => b.id === s.activeId) ? s.activeId : merged[0]?.id ?? null };
      });
    }).catch(() => {});
  }, [user]);

  const persist = useCallback((bikes: GarageBike[]) => { if (user) api.saveGarage(bikes).catch(() => {}); }, [user]);

  const value = useMemo<GarageCtx>(() => ({
    bikes: state.bikes,
    activeBike: state.bikes.find((b) => b.id === state.activeId) ?? null,
    addBike: (b) => {
      const existing = state.bikes.find((x) => x.variant_id === b.variant_id && x.year === b.year);
      if (existing) { setState((s) => ({ ...s, activeId: existing.id })); return existing; }
      const bike = { ...b, id: uid() };
      const bikes = [...state.bikes, bike];
      setState({ bikes, activeId: bike.id });
      persist(bikes);
      return bike;
    },
    removeBike: (id) => {
      const bikes = state.bikes.filter((b) => b.id !== id);
      setState((s) => ({ bikes, activeId: s.activeId === id ? bikes[0]?.id ?? null : s.activeId }));
      persist(bikes);
    },
    updateBike: (id, patch) => {
      const bikes = state.bikes.map((b) => (b.id === id ? { ...b, ...patch } : b));
      setState((s) => ({ ...s, bikes }));
      persist(bikes);
    },
    setActive: (id) => setState((s) => ({ ...s, activeId: id })),
  }), [state, persist]);
  return <Garage.Provider value={value}>{children}</Garage.Provider>;
}
export const useGarage = () => useContext(Garage)!;
