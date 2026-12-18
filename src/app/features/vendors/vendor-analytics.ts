import type { DistributionDatum } from '../../components/chart-types';

const categoryColors = ['#6478e8', '#27a680', '#e3a23b', '#a16bd5', '#df6c86'];

export function buildVendorStatusDistribution(summary: {
  active: number;
  pending: number;
  onHold: number;
}): DistributionDatum[] {
  return [
    { label: 'Active', value: summary.active, color: '#27a680' },
    { label: 'Pending', value: summary.pending, color: '#e3a23b' },
    { label: 'On Hold', value: summary.onHold, color: '#8b6bd6' },
  ];
}

export function buildVendorCategoryDistribution(vendors: readonly { category: string }[]): DistributionDatum[] {
  const counts = new Map<string, number>();
  for (const vendor of vendors) {
    const category = vendor.category.trim();
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([firstLabel, firstCount], [secondLabel, secondCount]) => secondCount - firstCount || firstLabel.localeCompare(secondLabel))
    .map(([label, value], index) => ({ label, value, color: categoryColors[index % categoryColors.length] }));
}
