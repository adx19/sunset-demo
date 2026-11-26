import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckoutPage } from './CheckoutPage';

afterEach(cleanup);

describe('CheckoutPage', () => {
  it('shows the order total', () => {
    render(<CheckoutPage total={53.99} onPlaceOrder={() => {}} />);
    expect(screen.getByText(/Total: \$53\.99/)).toBeTruthy();
  });

  it('places the order from its primary button', () => {
    const onPlaceOrder = vi.fn();
    render(<CheckoutPage total={49} onPlaceOrder={onPlaceOrder} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onPlaceOrder).toHaveBeenCalledOnce();
  });
});
