import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import SalesTargetsManager from './SalesTargetsManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({ useWorkspaceFeatureAccess: () => ['sales_targets.forecasting'] }));

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  apiFetchMock.mockReset();
  apiFetchMock.mockImplementation(async (path, init = {}) => {
    if (path.startsWith('/sales-targets?page=')) {
      return jsonResponse({ data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } });
    }
    if (path.startsWith('/sales-targets/forecast?')) {
      return jsonResponse({ data: { targetAmount: 0, weightedPipeline: 0, attainment: 0, gap: 0, targets: [] } });
    }
    if (path === '/sales-targets/options') {
      return jsonResponse({ data: {
        currentUserId: 'user-a',
        members: [{ userId: 'user-a', name: 'Alex Owner' }],
        departments: [{ id: 'team-a', name: 'Sales' }],
      } });
    }
    if (path === '/sales-targets' && init.method === 'POST') return jsonResponse({ data: {} });
    return jsonResponse({ error: { message: 'Unexpected request' } }, 404);
  });
});

afterEach(cleanup);

describe('SalesTargetsManager', () => {
  it('creates a team target with its selected department', async () => {
    const user = userEvent.setup();
    render(<SalesTargetsManager />);

    await screen.findByText('No sales targets yet.');
    await waitFor(() => expect(screen.getByLabelText('Scope')).toBeEnabled());
    await user.selectOptions(screen.getByLabelText('Scope'), 'team');
    await user.selectOptions(screen.getByLabelText('Target team'), 'team-a');
    await user.type(screen.getByLabelText('Name'), 'Sales quarterly target');
    await user.type(screen.getByLabelText('Target amount'), '25000');
    await user.click(screen.getByRole('button', { name: 'Create target' }));

    await waitFor(() => {
      const call = apiFetchMock.mock.calls.find(([path, init]) => path === '/sales-targets' && init?.method === 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ scope: 'team', departmentId: 'team-a' });
    });
  });
});
