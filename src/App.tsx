import { useState } from 'react';
import { PRODUCT } from './lib/catalog';
import { completeOrder } from './lib/orders';
import { orderTotal } from './lib/pricing';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ProductPage } from './pages/ProductPage';

type Step = 'product' | 'cart' | 'checkout' | 'done';

export function App() {
  const [step, setStep] = useState<Step>('product');
  const [qty, setQty] = useState(0);
  const total = orderTotal(qty * PRODUCT.price);

  return (
    <main>
      <h1>Demo Shop</h1>
      {step === 'product' && (
        <ProductPage
          onAdd={() => {
            setQty((q) => q + 1);
            setStep('cart');
          }}
        />
      )}
      {step === 'cart' && <CartPage qty={qty} onCheckout={() => setStep('checkout')} />}
      {step === 'checkout' && (
        <CheckoutPage
          total={total}
          onPlaceOrder={() => {
            completeOrder(total);
            setStep('done');
          }}
        />
      )}
      {step === 'done' && (
        <section>
          <h2>Thanks! Order placed (${total.toFixed(2)}).</h2>
          <button
            onClick={() => {
              setQty(0);
              setStep('product');
            }}
          >
            Shop again
          </button>
        </section>
      )}
    </main>
  );
}
