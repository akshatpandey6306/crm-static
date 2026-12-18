import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import ContractsManager from './ContractsManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({ useWorkspaceFeatureAccess: () => ['contracts.manage'] }));

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  apiFetchMock.mockReset();
  apiFetchMock.mockImplementation(async (path, init = {}) => {
    if (path.startsWith('/contracts?page=')) {
      const page = new URLSearchParams(path.split('?')[1]).get('page');
      return jsonResponse({ data: [], meta: { page: Number(page), pageSize: 25, total: 26, totalPages: 2 } });
    }
    if (path.startsWith('/companies?')) return jsonResponse({ data: [{ id: 'company-1', name: 'Northstar Labs' }] });
    if (path.startsWith('/deals?')) return jsonResponse({ data: [{ id: 'deal-1', name: 'Annual renewal', company: { id: 'company-1', name: 'Northstar Labs' } }] });
    if (path === '/contracts' && init.method === 'POST') return jsonResponse({ data: {} });
    return jsonResponse({ error: { message: 'Unexpected request' } });
  });
});

afterEach(cleanup);

describe('ContractsManager', () => {
  it('links a contract to selected company and deal and paginates the contract list', async () => {
    const user = userEvent.setup();
    render(<ContractsManager />);

    await screen.findByText('Showing 0 of 26 contracts');
    await waitFor(() => expect(screen.getByLabelText('Company')).toBeEnabled());
    await user.selectOptions(screen.getByLabelText('Company'), 'company-1');
    await screen.findByRole('option', { name: 'Annual renewal' });
    await user.selectOptions(screen.getByLabelText('Deal'), 'deal-1');
    await user.type(screen.getByLabelText('Contract number'), 'CNT-2026-01');
    await user.type(screen.getByLabelText('Title'), 'Annual support');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-12-01' } });
    await user.click(screen.getByRole('button', { name: 'Create contract' }));

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith('/contracts', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"companyId":"company-1"'),
    })));
    const createCall = apiFetchMock.mock.calls.find(([path, init]) => path === '/contracts' && init?.method === 'POST');
    expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({ companyId: 'company-1', dealId: 'deal-1' });

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith('/contracts?page=2&pageSize=25', expect.anything()));
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });
});
