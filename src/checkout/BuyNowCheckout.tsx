import type { CheckoutProps } from './types';

export function BuyNowCheckout({ total, onPlaceOrder }: CheckoutProps) {
  return (
    <section>
      <h2>Almost yours</h2>
      <label>
        Email <input type="email" placeholder="you@example.com" />
      </label>
      <p>Total: ${total.toFixed(2)}</p>
      <button className="primary" onClick={onPlaceOrder}>
        Buy now - free shipping
      </button>
    </section>
  );
}
