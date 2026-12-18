import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LeadCapacityMeter, type LeadCapacity } from './LeadCapacity';

afterEach(cleanup);

const growthCapacity: LeadCapacity = {
  used: 40_000,
  limit: 100_000,
  remaining: 60_000,
  planCode: 'growth',
  canManageCleanup: true,
};

describe('LeadCapacityMeter', () => {
  it('shows active usage and a Business upgrade for Growth admins', () => {
    render(<LeadCapacityMeter capacity={growthCapacity} error="" />);

    expect(screen.getByText('40,000 of 1,00,000 active leads')).toBeInTheDocument();
    expect(screen.getByText('60,000 remaining')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upgrade to Business · 500,000 leads' })).toHaveAttribute('href', '/subscription');
  });

  it('does not offer an upgrade when the workspace has no finite cap', () => {
    render(<LeadCapacityMeter capacity={{ ...growthCapacity, limit: null, remaining: null }} error="" />);

    expect(screen.getByText('40,000 active leads · Unlimited')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Upgrade to Business/ })).not.toBeInTheDocument();
  });
});
