import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import DealsManager from './DealsManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceFeatureAccess: () => [],
  useWorkspaceModuleAccess: () => ['deals'],
}));
vi.mock('../../components/WorkspaceAutoRefresh', () => ({ useWorkspaceAutoRefresh: () => undefined }));
vi.mock('../../../lib/use-workspace-currency', () => ({
  formatConvertedWorkspaceCurrency: (value: string | number) => `USD ${Number(value).toFixed(2)}`,
  useWorkspaceCurrency: () => 'USD',
  useWorkspaceExchangeRate: () => 1,
}));

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

function jsonResponse(payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('DealsManager', () => {
  it('opens in List view with the current pipeline details and keeps other views available', async () => {
    const api = vi.mocked(crmApiFetch);
    const pipeline = {
      id: 'pipeline-1',
      name: 'Sales pipeline',
      isDefault: true,
      stages: [{ id: 'stage-1', name: 'Discovery', position: 0 }],
    };
    api.mockImplementation(async (path) => {
      if (path === '/pipelines') return jsonResponse({ data: [pipeline] });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [] });
      if (path.startsWith('/deals?')) {
        return jsonResponse({
          data: [{
            id: 'deal-1',
            name: 'Enterprise renewal',
            value: '1250',
            closeDate: '2026-12-10',
            status: 'open',
            company: { id: 'company-1', name: 'Northstar Labs' },
            pipeline: { id: pipeline.id, name: pipeline.name },
            stage: pipeline.stages[0],
            owner: 'Maya Chen',
          }],
        });
      }
      return jsonResponse({ data: [] });
    });

    render(<DealsManager />);

    expect(await screen.findByText('Enterprise renewal')).toBeInTheDocument();
    expect(screen.getByLabelText('Deals view')).toHaveValue('table');
    expect(screen.getByRole('columnheader', { name: 'OWNER' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Discovery, USD 1250\.00/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Deals view'), { target: { value: 'board' } });
    expect(screen.getByLabelText('Deals view')).toHaveValue('board');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('opens company-filtered deals across pipelines from a company profile link', async () => {
    const companyId = '22222222-2222-4222-8222-222222222222';
    const api = vi.mocked(crmApiFetch);
    const pipeline = {
      id: 'pipeline-1',
      name: 'Sales pipeline',
      isDefault: true,
      stages: [{ id: 'stage-1', name: 'Discovery', position: 0 }],
    };
    window.history.replaceState({}, '', `/deals?companyId=${companyId}`);
    api.mockImplementation(async (path) => {
      if (path === '/pipelines') return jsonResponse({ data: [pipeline] });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [] });
      if (path.startsWith('/deals?')) return jsonResponse({
        data: [{
          id: 'deal-1',
          name: 'Enterprise renewal',
          value: '1250',
          closeDate: null,
          status: 'open',
          company: { id: companyId, name: 'Northstar Labs' },
          pipeline: { id: pipeline.id, name: pipeline.name },
          stage: pipeline.stages[0],
          owner: 'Maya Chen',
        }],
      });
      return jsonResponse({ data: [] });
    });

    render(<DealsManager />);

    expect(await screen.findByText('Enterprise renewal')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Company deals' })).toBeInTheDocument();
    expect(screen.getByText(/Showing deals linked to the selected company across pipelines/)).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^/deals\\?page=1&pageSize=100&companyId=${companyId}&sortBy=createdAt&sortOrder=desc`)),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByRole('button', { name: 'Board' })).not.toBeInTheDocument();
  });
});
