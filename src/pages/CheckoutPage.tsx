import type { ComponentType } from 'react';
import { useExperiment } from '@flagsmith/flagsmith/react';
import { BuyNowCheckout } from '../checkout/BuyNowCheckout';
import { ClassicCheckout } from '../checkout/ClassicCheckout';
import { OneClickCheckout } from '../checkout/OneClickCheckout';
import type { CheckoutProps } from '../checkout/types';

// Keyed by the real Flagsmith variant keys (UI auto-generates Variant_N).
const CHECKOUTS: Record<string, ComponentType<CheckoutProps>> = {
  control: ClassicCheckout,
  Variant_1: BuyNowCheckout,
  Variant_2: OneClickCheckout,
};

export function CheckoutPage(props: CheckoutProps) {
  const flag = useExperiment('checkout_button');
  const Checkout = CHECKOUTS[flag?.variant ?? 'control'] ?? ClassicCheckout;
  return <Checkout {...props} />;
}
