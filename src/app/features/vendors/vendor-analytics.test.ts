import { describe, expect, it } from 'vitest';
import { buildVendorCategoryDistribution, buildVendorStatusDistribution } from './vendor-analytics';

describe('vendor analytics', () => {
  it('formats workspace status totals, including zero-count statuses', () => {
    expect(buildVendorStatusDistribution({ active: 3, pending: 1, onHold: 0 })).toEqual([
      { label: 'Active', value: 3, color: '#27a680' },
      { label: 'Pending', value: 1, color: '#e3a23b' },
      { label: 'On Hold', value: 0, color: '#8b6bd6' },
    ]);
  });

  it('groups page categories, trims names, and sorts by count then label', () => {
    expect(buildVendorCategoryDistribution([
      { category: 'Technology' },
      { category: ' Office Supplies ' },
      { category: 'Technology' },
      { category: '' },
    ])).toEqual([
      { label: 'Technology', value: 2, color: '#6478e8' },
      { label: 'Office Supplies', value: 1, color: '#27a680' },
    ]);
  });
});
