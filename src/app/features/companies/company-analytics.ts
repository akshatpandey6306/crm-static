import type { DistributionDatum } from '../../components/chart-types';

type CompanyIndustry = { industry: string | null };

const chartColors = ['#3678D4', '#8254C7', '#24936F', '#E56F4A', '#D0A12E', '#D65383'];
const statusColors: Record<string, string> = {
  customer: '#24936F',
  engaged: '#3678D4',
  inactive: '#8993A4',
  lost: '#D6535D',
  opportunity: '#8254C7',
  prospect: '#D0A12E',
};

function displayLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function buildCompanyStatusDistribution(statusCounts: Record<string, number>): DistributionDatum[] {
  return Object.entries(statusCounts)
    .map(([status, value]) => ({ status, value: Number(value) || 0 }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value || a.status.localeCompare(b.status))
    .map(({ status, value }, index) => {
      const normalizedStatus = status.toLowerCase();
      return {
        label: displayLabel(normalizedStatus),
        value,
        color: statusColors[normalizedStatus] ?? chartColors[index % chartColors.length],
      };
    });
}

export function buildCompanyIndustryDistribution(companies: CompanyIndustry[]): DistributionDatum[] {
  const counts = new Map<string, number>();
  for (const company of companies) {
    const industry = company.industry?.trim() || 'Unspecified';
    counts.set(industry, (counts.get(industry) ?? 0) + 1);
  }

  const sorted = [...counts.entries()].sort(([industryA, countA], [industryB, countB]) =>
    countB - countA || industryA.localeCompare(industryB),
  );
  const visible = sorted.slice(0, 5).map(([label, value], index) => ({
    label,
    value,
    color: chartColors[index],
  }));
  const otherCount = sorted.slice(5).reduce((total, [, value]) => total + value, 0);
  if (otherCount > 0) visible.push({ label: 'Other industries', value: otherCount, color: chartColors[5] });
  return visible;
}
