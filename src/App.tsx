import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, CartProvider, GarageProvider, StoreProvider } from './state/store';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { useInteractiveMedia, useScrollReveal } from './lib/reveal';
import Repairs from './pages/Repairs';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/Product';
import Garage from './pages/Garage';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderPage from './pages/Order';
import Account from './pages/Account';
import Fleet from './pages/Fleet';
import BookingPage from './pages/Booking';
import { Categories, Motorcycles } from './pages/Browse';
import { About, Contact, NotFound, Policy } from './pages/Info';

const Admin = lazy(() => import('./pages/admin/Admin'));

export default function App() {
  useScrollReveal();
  useInteractiveMedia();
  return (
    <BrowserRouter>
      <StoreProvider>
        <AuthProvider>
          <GarageProvider>
            <CartProvider>
              <Routes>
                <Route path="/admin/*" element={<Suspense fallback={<div style={{ padding: 80 }}><Spinner /></div>}><Admin /></Suspense>} />
                <Route element={<Layout />}>
                  <Route index element={<Home />} />
                  <Route path="shop" element={<Shop />} />
                  <Route path="category/:category" element={<Shop />} />
                  <Route path="motorcycles" element={<Motorcycles />} />
                  <Route path="motorcycles/:mf/:model" element={<Shop />} />
                  <Route path="motorcycles/:mf/:model/:category" element={<Shop />} />
                  <Route path="categories" element={<Categories />} />
                  <Route path="parts/:slug" element={<ProductPage />} />
                  <Route path="garage" element={<Garage />} />
                  <Route path="cart" element={<Cart />} />
                  <Route path="checkout" element={<Checkout />} />
                  <Route path="order/:reference" element={<OrderPage />} />
                  <Route path="account" element={<Account />} />
                  <Route path="repairs" element={<Repairs />} />
                  <Route path="fleet" element={<Fleet />} />
                  <Route path="booking/:reference" element={<BookingPage />} />
                  <Route path="about" element={<About />} />
                  <Route path="contact" element={<Contact />} />
                  <Route path="policies/:kind" element={<Policy />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </CartProvider>
          </GarageProvider>
        </AuthProvider>
      </StoreProvider>
    </BrowserRouter>
  );
}
