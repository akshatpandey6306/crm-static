import { describe, expect, it } from 'vitest';
import { buildContactDistribution } from './contact-analytics';

describe('buildContactDistribution', () => {
  it('groups unlinked contacts and orders categories by count', () => {
    const distribution = buildContactDistribution([
      { company: ' Northstar ', owner: 'Maya' },
      { company: 'Northstar', owner: 'Maya' },
      { company: null, owner: 'Jordan' },
      { company: '', owner: 'Jordan' },
    ], 'company');

    expect(distribution.map(({ label, value }) => [label, value])).toEqual([
      ['Northstar', 2],
      ['Unlinked company', 2],
    ]);
  });

  it('combines categories beyond the five largest into an Other group', () => {
    const distribution = buildContactDistribution(
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((company) => ({ company, owner: null })),
      'company',
    );

    expect(distribution).toHaveLength(6);
    expect(distribution[5]).toMatchObject({ label: 'Other companies', value: 2 });
  });
});
