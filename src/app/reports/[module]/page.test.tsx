import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import { exportDataset } from '../../../lib/data-export';
import ModuleReportPage from './page';

const { enabledModules, enabledFeatures, exportDatasetMock } = vi.hoisted(() => ({
  enabledModules: ['leads'],
  enabledFeatures: ['reports.module.leads'],
  exportDatasetMock: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useParams: () => ({ module: 'leads' }) }));
vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../../lib/data-export', () => ({ exportDataset: exportDatasetMock }));
vi.mock('../../../lib/workspace-export-branding', () => ({
  getWorkspaceExportBranding: vi.fn(async () => ({ workspaceName: 'Northstar Workspace', workspaceLogoData: null })),
}));
vi.mock('../../../lib/use-workspace-currency', () => ({
  formatConvertedWorkspaceCurrency: (value: string | number) => `$${Number(value).toFixed(2)}`,
  useWorkspaceCurrency: () => 'USD',
  useWorkspaceExchangeRate: () => 1,
}));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceModuleAccess: () => enabledModules,
  useWorkspaceFeatureAccess: () => enabledFeatures,
}));
vi.mock('./ClearModuleDataButton', () => ({ default: () => null }));

afterEach(cleanup);

const apiFetchMock = vi.mocked(crmApiFetch);

function reportResponse() {
  return new Response(JSON.stringify({
    data: {
      leadsByStatus: [
        { status: 'new', count: 3 },
        { status: 'qualified', count: 2 },
      ],
      dealsByStatus: [],
      activitiesByStatus: [],
      moduleReports: {
        contactsByOwner: [], companiesByStatus: [], vendorsByStatus: [], automationsByStatus: [],
        emailsByStatus: [], invoicesByStatus: [], teamByRole: [], pipelinesByType: [], auditByAction: [],
      },
    },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('ModuleReportPage', () => {
  it('filters aggregates by category and sends calendar date filters to the API', async () => {
    apiFetchMock.mockImplementation(async () => reportResponse());
    const user = userEvent.setup();
    render(<ModuleReportPage />);

    await screen.findByRole('option', { name: 'qualified' });
    const totalStat = screen.getByText('Total records').parentElement;
    await waitFor(() => expect(totalStat).toHaveTextContent('5'));

    await user.selectOptions(screen.getByLabelText('Category'), 'new');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));
    expect(totalStat).toHaveTextContent('3');

    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-03-09' } });
    fireEvent.change(screen.getByLabelText('Created to'), { target: { value: '2026-03-08' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Report filters' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The start date must be on or before the end date.');
    expect(apiFetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-03-08' } });
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith(
      '/reports/summary?module=leads&from=2026-03-08&to=2026-03-08',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ));
    expect(screen.getByText(/Date filters use the workspace time zone/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export filtered report' }));
    await user.click(screen.getByRole('menuitem', { name: 'CSV (.csv)' }));
    await waitFor(() => expect(exportDataset).toHaveBeenCalledWith('csv', expect.objectContaining({
      fileName: expect.stringMatching(/^leads-report-/),
      title: 'Leads report',
      workspaceName: 'Northstar Workspace',
      headers: ['Module', 'Category', 'Record count', 'Share of filtered total', 'Value', 'Created from', 'Created to', 'Category filter'],
      rows: [['Leads', 'new', 3, '100.0%', '', '2026-03-08', '2026-03-08', 'new']],
    })));
  });
});
