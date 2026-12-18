import { describe, expect, it } from 'vitest';
import { parseLeadStatuses } from './lead-query';

describe('parseLeadStatuses', () => {
  it('reads and normalizes drill-through status filters', () => {
    expect(parseLeadStatuses('?statuses=Qualified%20Lead%2Cnew%2Cqualified%20lead')).toEqual(['qualified lead', 'new']);
  });

  it('supports a single status and discards invalid or excessive values', () => {
    expect(parseLeadStatuses('?status=Contacted')).toEqual(['contacted']);
    expect(parseLeadStatuses(`?statuses=${'x'.repeat(49)},,new`)).toEqual(['new']);
    expect(parseLeadStatuses(`?statuses=${Array.from({ length: 22 }, (_, index) => `s${index}`).join(',')}`)).toHaveLength(20);
  });
});
