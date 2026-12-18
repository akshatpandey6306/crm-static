export function parseLeadStatuses(search: string): string[] {
  const params = new URLSearchParams(search);
  const value = params.get('statuses') ?? params.get('status') ?? '';
  return [...new Set(value.split(',')
    .map((status) => status.trim().toLowerCase())
    .filter((status) => status.length > 0 && status.length <= 48 && !/[\u0000-\u001f\u007f]/.test(status)))].slice(0, 20);
}
