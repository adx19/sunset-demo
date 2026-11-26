import type { CheckoutProps } from './types';

export function ClassicCheckout({ total, onPlaceOrder }: CheckoutProps) {
  return (
    <section>
      <h2>Checkout</h2>
      <label>
        Email <input type="email" placeholder="you@example.com" />
      </label>
      <label>
        Address <input placeholder="1 Main St" />
      </label>
      <p>Total: ${total.toFixed(2)} (incl. shipping)</p>
      <button className="primary" onClick={onPlaceOrder}>
        Place order
      </button>
    </section>
  );
}
