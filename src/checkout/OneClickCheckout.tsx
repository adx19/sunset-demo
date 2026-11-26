import type { CheckoutProps } from './types';

export function OneClickCheckout({ total, onPlaceOrder }: CheckoutProps) {
  return (
    <section>
      <h2>Saved card ending 4242</h2>
      <p>Total: ${total.toFixed(2)} (shipping waived)</p>
      <button className="primary" onClick={onPlaceOrder}>
        1-click buy
      </button>
    </section>
  );
}
