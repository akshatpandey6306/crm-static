export type LeadColumn = { key: string; label: string };

export const standardLeadColumns: LeadColumn[] = [
  { key: 'name', label: 'Lead' },
  { key: 'company', label: 'Company' },
  { key: 'source', label: 'Source' },
  { key: 'status', label: 'Status' },
  { key: 'owner', label: 'Owner' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'createdAt', label: 'Created' },
];

export function getVisibleLeadColumns(saved: string | null, fields: { key: string; label: string }[]): string[] {
  const available = [...standardLeadColumns.map(({ key }) => key), ...fields.map(({ key }) => key)];
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return [...new Set(parsed.filter((key): key is string => typeof key === 'string' && available.includes(key)))];
    } catch {
      // Invalid preferences fall back to the workspace's available columns.
    }
  }
  return [...standardLeadColumns.slice(0, 5).map(({ key }) => key), ...fields.map(({ key }) => key)];
}
