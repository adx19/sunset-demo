import { PRODUCT } from '../lib/catalog';

export function ProductPage({ onAdd }: { onAdd: () => void }) {
  return (
    <section>
      <h2>{PRODUCT.name}</h2>
      <p>${PRODUCT.price.toFixed(2)}</p>
      <button className="primary" onClick={onAdd}>
        Add to cart
      </button>
    </section>
  );
}
