import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import ContactsManager from './ContactsManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({ useWorkspaceFeatureAccess: () => [] }));
vi.mock('../../components/WorkspaceAutoRefresh', () => ({ useWorkspaceAutoRefresh: () => undefined }));

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('ContactsManager', () => {
  it('keeps company context when opened from a company profile', async () => {
    const companyId = '22222222-2222-4222-8222-222222222222';
    const api = vi.mocked(crmApiFetch);
    window.history.replaceState({}, '', `/contacts?companyId=${companyId}`);
    api.mockResolvedValue(new Response(JSON.stringify({
      data: [{
        id: 'contact-1',
        name: 'Sam Rivera',
        email: 'sam@example.test',
        emailOptIn: false,
        emailConsentUpdatedAt: null,
        phone: null,
        title: 'Buyer',
        company: 'Northstar Labs',
        owner: 'Maya',
      }],
      meta: { total: 1, totalPages: 1 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));

    render(<ContactsManager />);

    expect(await screen.findByText('Sam Rivera')).toBeInTheDocument();
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      `/contacts?companyId=${companyId}&page=1&pageSize=25&sortBy=createdAt&sortOrder=desc`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ));
    expect(screen.getByText(/Showing contacts linked to the selected company/)).toBeInTheDocument();
  });

  it('records an explicit email opt-in when creating a contact', async () => {
    const api = vi.mocked(crmApiFetch);
    api.mockImplementation(async (path, init = {}) => {
      if (path.startsWith('/contacts?')) {
        return new Response(JSON.stringify({ data: [], meta: { total: 0, totalPages: 0 } }), { status: 200 });
      }
      if (path === '/contacts' && init.method === 'POST') {
        return new Response(JSON.stringify({ data: { id: 'contact-2' } }), { status: 201 });
      }
      return new Response(JSON.stringify({ error: { message: 'Unexpected request' } }), { status: 404 });
    });
    const user = userEvent.setup();
    render(<ContactsManager />);

    await user.click(await screen.findByRole('button', { name: 'Add contact' }));
    const consent = screen.getByRole('checkbox', { name: 'Contact has explicitly opted in to receive email' });
    expect(consent).not.toBeChecked();
    await user.type(screen.getByRole('textbox', { name: /Name/ }), 'Ari Lee');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'ari@example.com');
    await user.click(consent);
    await user.click(screen.getByRole('button', { name: 'Create contact' }));

    await waitFor(() => expect(api).toHaveBeenCalledWith('/contacts', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        name: 'Ari Lee',
        email: 'ari@example.com',
        phone: null,
        title: null,
        company: null,
        emailOptIn: true,
      }),
    })));
  });
});
