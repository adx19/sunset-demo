export const SHIPPING_FEE = 4.99;

// Shipping fee calculation
export function orderTotal(subtotal: number): number {
  return round2(subtotal + SHIPPING_FEE);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
