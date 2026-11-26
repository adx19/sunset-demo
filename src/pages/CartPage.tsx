import { CheckoutButton } from '../components/CheckoutButton';
import { PRODUCT } from '../lib/catalog';

export function CartPage({ qty, onCheckout }: { qty: number; onCheckout: () => void }) {
  return (
    <section>
      <h2>Cart</h2>
      <p>
        {qty} × {PRODUCT.name} = ${(qty * PRODUCT.price).toFixed(2)}
      </p>
      <CheckoutButton onClick={onCheckout} />
    </section>
  );
}
