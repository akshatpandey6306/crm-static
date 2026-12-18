import type { DistributionDatum } from '../../components/chart-types';

type ContactAnalyticsRow = {
  company: string | null;
  owner: string | null;
};

const chartColors = ['#3678D4', '#8254C7', '#E56F4A', '#24936F', '#D0A12E', '#D65383'];

export function buildContactDistribution(
  contacts: ContactAnalyticsRow[],
  dimension: 'company' | 'owner',
): DistributionDatum[] {
  const counts = new Map<string, number>();
  for (const contact of contacts) {
    const value = contact[dimension]?.trim();
    const label = value || (dimension === 'company' ? 'Unlinked company' : 'Unassigned');
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const sorted = [...counts.entries()].sort(([labelA, countA], [labelB, countB]) =>
    countB - countA || labelA.localeCompare(labelB),
  );
  const visible = sorted.slice(0, 5).map(([label, value], index) => ({
    label,
    value,
    color: chartColors[index],
  }));
  const otherCount = sorted.slice(5).reduce((total, [, value]) => total + value, 0);
  if (otherCount > 0) {
    visible.push({
      label: dimension === 'company' ? 'Other companies' : 'Other owners',
      value: otherCount,
      color: chartColors[5],
    });
  }
  return visible;
}
