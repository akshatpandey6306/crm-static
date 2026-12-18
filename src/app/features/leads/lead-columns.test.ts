import { describe, expect, it } from 'vitest';
import { getVisibleLeadColumns } from './lead-columns';

describe('getVisibleLeadColumns', () => {
  const fields = [{ key: 'industry', label: 'Industry' }];

  it('uses the usual lead columns plus workspace custom fields by default', () => {
    expect(getVisibleLeadColumns(null, fields)).toEqual([
      'name',
      'company',
      'source',
      'status',
      'owner',
      'industry',
    ]);
  });

  it('keeps only available, unique columns from a saved preference', () => {
    expect(getVisibleLeadColumns(JSON.stringify(['status', 'industry', 'status', 'deleted_field']), fields))
      .toEqual(['status', 'industry']);
  });

  it('falls back to available columns when the saved preference is malformed', () => {
    expect(getVisibleLeadColumns('{invalid json', fields)).toEqual([
      'name',
      'company',
      'source',
      'status',
      'owner',
      'industry',
    ]);
  });
});
