import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnchorHTMLAttributes } from 'react';
import userEvent from '@testing-library/user-event';
import { crmApiFetch } from '../../lib/api-client';
import DashboardLivePanels from './DashboardLivePanels';

vi.mock('../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('./WorkspaceModuleAccess', () => ({
  useWorkspaceModuleAccess: () => ['leads', 'deals', 'activities'],
}));
vi.mock('./WorkspaceAutoRefresh', () => ({ useWorkspaceAutoRefresh: vi.fn() }));
vi.mock('../../lib/use-workspace-currency', () => ({
  formatConvertedWorkspaceCurrency: (value: string | number) => `$${value}`,
  useWorkspaceCurrency: () => 'USD',
  useWorkspaceExchangeRate: () => 1,
}));
vi.mock('./ActionMenu', () => ({
  default: ({ label }: { label: string }) => <button type="button" aria-label={label}>More</button>,
}));
vi.mock('./PipelineDistributionChart', () => ({ default: () => <div data-testid="pipeline-chart" /> }));
vi.mock('./PieBarChart', () => ({
  default: ({ title, items = [] }: { title: string; items?: Array<{ label: string; value: number; href?: string }> }) =>
    <div data-testid="lead-chart"><h3>{title}</h3>{items.map((item) => item.href
      ? <a key={item.label} href={item.href} aria-label={`View ${item.value} ${item.label} leads`}>{item.label}</a>
      : <span key={item.label}>{item.label}</span>)}</div>,
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    <a href={href} {...props}>{children}</a>,
}));

afterEach(cleanup);

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('DashboardLivePanels', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockImplementation(async (path) => {
      if (path === '/dashboard/summary') {
        return jsonResponse({
          data: {
            metrics: { totalLeads: 12, openDeals: 3, openPipelineValue: '25000', wonRevenue: '8000', openActivities: 2, completedActivities: 1 },
            dealsByStatus: [{ status: 'open', count: 3, value: '25000' }, { status: 'won', count: 1, value: '8000' }],
            leadsByStatus: [{ status: 'new', count: 12 }],
          },
        });
      }
      if (path.startsWith('/dashboard/analytics?period=')) {
        return jsonResponse({
          data: {
            period: path.split('=').at(-1),
            range: { from: '2026-01-01T00:00:00.000Z', to: '2026-01-31T00:00:00.000Z', previousFrom: '2025-12-02T00:00:00.000Z', previousTo: '2026-01-01T00:00:00.000Z' },
            current: { leadsCreated: 12, convertedLeads: 4, conversionRate: 33.3, dealsCreated: 4, wonDeals: 2, lostDeals: 1, winRate: 66.7, averageWonDealValue: '4000.00', activitiesCreated: 7, leadsByStatus: [{ status: 'new', count: 8 }, { status: 'qualified', count: 4 }] },
            previous: { leadsCreated: 8, convertedLeads: 2, conversionRate: 25, dealsCreated: 3, wonDeals: 1, lostDeals: 1, winRate: 50, averageWonDealValue: '2500.00', activitiesCreated: 5, leadsByStatus: [{ status: 'new', count: 8 }] },
            leadAging: [{ label: '0–7 days', count: 3 }, { label: '8–30 days', count: 2 }, { label: '31–60 days', count: 1 }, { label: '61+ days', count: 1 }],
          },
        });
      }
      if (path === '/pipelines') {
        return jsonResponse({
          data: [
            { id: 'default-pipeline', name: 'New Business', isDefault: true, stages: [{ id: 'review', name: 'Review', position: 2 }, { id: 'new', name: 'New lead', position: 1 }] },
            { id: 'other-pipeline', name: 'Renewals', isDefault: false, stages: [{ id: 'renewal', name: 'Renewal', position: 1 }] },
          ],
        });
      }
      if (path.startsWith('/deals?')) {
        return jsonResponse({
          data: [
            { id: 'deal-1', name: 'Acme contract', value: '12000', closeDate: null, company: { name: 'Acme' }, pipeline: { id: 'default-pipeline', name: 'New Business' }, stage: { id: 'review', name: 'Review', position: 2 }, owner: 'Riley Chen' },
            { id: 'deal-2', name: 'New product plan', value: '13000', closeDate: null, company: null, pipeline: { id: 'default-pipeline', name: 'New Business' }, stage: { id: 'new', name: 'New lead', position: 1 }, owner: 'Jordan Lee' },
            { id: 'deal-3', name: 'Renewal contract', value: '9000', closeDate: null, company: { name: 'Northstar' }, pipeline: { id: 'other-pipeline', name: 'Renewals' }, stage: { id: 'renewal', name: 'Renewal', position: 1 }, owner: 'Sam Taylor' },
          ],
        });
      }
      if (path.startsWith('/activities?status=open')) return jsonResponse({ data: [] });
      if (path.startsWith('/activities?')) return jsonResponse({ data: [] });
      throw new Error(`Unexpected CRM request: ${path}`);
    });
  });

  it('renders the default pipeline in stage order without mixing in other pipelines', async () => {
    render(<DashboardLivePanels />);

    expect(await screen.findByRole('link', { name: 'View Total leads in Leads' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Open deals in Deals' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'New Business' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Acme contract in deals' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View New product plan in deals' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'View 12 New leads' })).toHaveAttribute('href', '/leads?statuses=new');
    expect(screen.queryByText('Renewal contract')).not.toBeInTheDocument();

    await waitFor(() => {
      const stages = [...document.querySelectorAll('.dashboard-pipeline-lane > header strong')].map((stage) => stage.textContent);
      expect(stages).toEqual(['New lead', 'Review']);
    });
  });

  it('loads period comparisons and refreshes the analytics when the period changes', async () => {
    const user = userEvent.setup();
    render(<DashboardLivePanels />);

    expect(await screen.findByRole('heading', { name: 'Sales analytics' })).toBeInTheDocument();
    expect(screen.getByText('Deals created')).toBeInTheDocument();
    expect(screen.getByText('Won / lost deals closed in period')).toBeInTheDocument();
    expect(screen.getByText('66.7%')).toBeInTheDocument();
    expect(screen.getByText('4 / 12')).toBeInTheDocument();
    expect(screen.getByText('Lead conversion funnel')).toBeInTheDocument();
    expect(screen.getAllByText('Open lead aging')).toHaveLength(2);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sales analytics reporting period' }), '90d');
    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith('/dashboard/analytics?period=90d', expect.anything());
    });
  });
});
