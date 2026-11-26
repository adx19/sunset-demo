import flagsmith from '@flagsmith/flagsmith';

/** Order completion: records the experiment's primary metric. */
export function completeOrder(total: number): void {
  flagsmith.trackEvent('purchase', { value: total });
}
