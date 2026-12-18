import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import ReportsManager from './ReportsManager';

const { mockedModules, mockedFeatures, exportDatasetMock } = vi.hoisted(() => ({
  mockedModules: vi.fn(),
  mockedFeatures: vi.fn(),
  exportDatasetMock: vi.fn(),
}));
vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../../lib/data-export', () => ({ exportDataset: exportDatasetMock }));
vi.mock('../../../lib/workspace-export-branding', () => ({
  getWorkspaceExportBranding: vi.fn(async () => ({
    workspaceName: 'Northstar Workspace',
    workspaceLogoData: 'data:image/png;base64,d29ya3NwYWNl',
  })),
}));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceModuleAccess: mockedModules,
  useWorkspaceFeatureAccess: mockedFeatures,
}));

afterEach(cleanup);

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('ReportsManager', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    mockedModules.mockReturnValue(['reports', 'leads', 'deals', 'activities']);
    mockedFeatures.mockReturnValue([
      'reports.overall', 'reports.module.leads', 'reports.module.deals', 'reports.module.activities',
    ]);
    const reportsResponse = () => jsonResponse({
      data: {
        generatedAt: '2026-10-30T12:00:00.000Z',
        metrics: {
          totalLeads: 3,
          openDeals: 2,
          openPipelineValue: '1250.50',
          wonRevenue: '700.00',
          openActivities: 1,
          completedActivities: 4,
        },
        leadsByStatus: [{ status: 'QUALIFIED', count: 3 }],
        dealsByStatus: [{ status: 'OPEN', count: 2, value: '1250.50' }],
        activitiesByStatus: [{ status: 'COMPLETED', count: 4 }],
      },
    });
    apiFetchMock.mockImplementation((path) => Promise.resolve(path === '/settings'
      ? jsonResponse({ data: { currency: 'USD' } })
      : reportsResponse()));
  });

  it('loads live workspace metrics and status breakdowns', async () => {
    render(<ReportsManager />);

    expect(await screen.findByText('$14.98')).toBeInTheDocument();
    expect(screen.getByText('Won revenue')).toBeInTheDocument();
    expect(screen.getByText('Qualified')).toBeInTheDocument();
    expect(screen.getByText('Deal outcomes')).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith('/reports/summary', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('exports the overall workspace report with workspace branding', async () => {
    const user = userEvent.setup();
    render(<ReportsManager />);
    await screen.findByText('$14.98');

    await user.click(screen.getByRole('button', { name: /Export overall report/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Word (.docx)' }));

    await waitFor(() => expect(exportDatasetMock).toHaveBeenCalledWith('docx', expect.objectContaining({
      title: 'Workspace overall report',
      workspaceName: 'Northstar Workspace',
      workspaceLogoData: 'data:image/png;base64,d29ya3NwYWNl',
      headers: ['Section', 'Metric / category', 'Record count', 'Value', 'Share'],
      rows: expect.arrayContaining([
        ['Overview', 'Active leads', 3, '', ''],
        ['Overview', 'Open pipeline value', '', '$14.98', ''],
        ['Leads by status', 'Qualified', 3, '', '100.0%'],
      ]),
    })));
  });

  it('shows API errors instead of sample report data', async () => {
    apiFetchMock.mockImplementation((path) => Promise.resolve(path === '/settings'
      ? jsonResponse({ data: { currency: 'USD' } })
      : jsonResponse({ error: { message: 'Reports unavailable' } }, 503)));
    render(<ReportsManager />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Reports unavailable');
  });

  it('keeps report panels limited to the modules in the subscription', async () => {
    mockedModules.mockReturnValue(['reports', 'leads', 'deals']);
    render(<ReportsManager />);
    await screen.findByText('$14.98');
    expect(screen.queryByText('Activity status')).not.toBeInTheDocument();
  });

  it('shows a Business upgrade lock instead of an empty picker when module report features are not entitled', async () => {
    const user = userEvent.setup();
    mockedFeatures.mockReturnValue(['reports.overall']);
    render(<ReportsManager />);

    expect(await screen.findByText('Module-wise reports are locked')).toBeInTheDocument();
    expect(screen.queryByLabelText('Choose a module report')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Upgrade to Business for module-wise reports' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Upgrade this workspace to Business to see module-wise reports.');
    expect(screen.getByRole('link', { name: 'View upgrade options' })).toHaveAttribute('href', '/settings/billing');
  });

  it('hides module reports entirely when the Reports plan module is disabled', () => {
    mockedModules.mockReturnValue(['leads', 'deals']);
    render(<ReportsManager />);

    expect(screen.queryByRole('heading', { name: 'Reports by module' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Choose a module report')).not.toBeInTheDocument();
  });
});
