import { useExperiment } from '@flagsmith/flagsmith/react';

export function CheckoutButton({ onClick }: { onClick: () => void }) {
  const flag = useExperiment('checkout_button');
  return (
    <button className="primary" onClick={onClick}>
      {flag?.value === 'Buy now - free shipping'
        ? 'Buy now - free shipping'
        : flag?.value === '1-click buy'
          ? '1-click buy'
          : 'Checkout'}
    </button>
  );
}
