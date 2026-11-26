import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckoutButton } from './CheckoutButton';

afterEach(cleanup);

describe('CheckoutButton', () => {
  it('renders a labelled button that starts checkout', () => {
    const onClick = vi.fn();
    render(<CheckoutButton onClick={onClick} />);
    const button = screen.getByRole('button');
    expect(button.textContent?.trim()).not.toBe('');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
