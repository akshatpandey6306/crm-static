import { describe, expect, it } from 'vitest';
import { buildCompanyIndustryDistribution, buildCompanyStatusDistribution } from './company-analytics';

describe('company analytics', () => {
  it('creates a sorted workspace status distribution and skips zero-count statuses', () => {
    const distribution = buildCompanyStatusDistribution({
      prospect: 4,
      opportunity: 7,
      customer: 0,
    });

    expect(distribution.map(({ label, value }) => [label, value])).toEqual([
      ['Opportunity', 7],
      ['Prospect', 4],
    ]);
  });

  it('groups page industries and combines less common categories', () => {
    const distribution = buildCompanyIndustryDistribution([
      { industry: 'Technology' },
      { industry: 'Technology' },
      { industry: 'Healthcare' },
      { industry: 'Finance' },
      { industry: 'Energy' },
      { industry: 'Retail' },
      { industry: 'Education' },
      { industry: null },
    ]);

    expect(distribution).toHaveLength(6);
    expect(distribution[0]).toMatchObject({ label: 'Technology', value: 2 });
    expect(distribution[5]).toMatchObject({ label: 'Other industries', value: 2 });
  });
});
