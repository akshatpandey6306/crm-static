import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import CompaniesManager from './CompaniesManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
const { mockedFeatures } = vi.hoisted(() => ({ mockedFeatures: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceModuleAccess: () => ['companies', 'contacts', 'deals', 'activities', 'tasks', 'billing-invoicing'],
  useWorkspaceFeatureAccess: mockedFeatures,
}));

afterEach(cleanup);
beforeEach(() => mockedFeatures.mockReturnValue(['companies.import', 'companies.export']));

function jsonResponse(payload: unknown, ok = true) {
  return { ok, json: async () => payload } as Response;
}

describe('CompaniesManager', () => {
  it('loads workspace companies and creates a company with the supported CRM fields', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = { id: 'co_1', name: 'Northstar Labs', industry: 'Technology', website: 'https://northstar.example', phone: '+1 415 555 0134', owner: 'Maya', ownerUserId: 'user-1', status: 'prospect', employeeCount: null, annualRevenue: null, contactsCount: 0, dealsCount: 0, tags: [], customFields: {}, createdAt: '2026-11-20T10:00:00.000Z' };
    let created = false;
    api.mockImplementation(async (path, init) => {
      if (path === '/companies/summary') return jsonResponse({ data: { total: created ? 1 : 0, customers: 0, prospects: created ? 1 : 0, opportunities: 0, openPipelineValue: '0', byStatus: created ? { prospect: 1 } : {} } });
      if ((path === '/companies' || path === '/companies?import=csv') && init?.method === 'POST') { created = true; return jsonResponse({ data: { id: 'co_1' } }); }
      if (path.startsWith('/companies?')) return jsonResponse({ data: created ? [company] : [], meta: { total: created ? 1 : 0, totalPages: created ? 1 : 0 } });
      return jsonResponse({ data: [], meta: { total: 0, totalPages: 0 } });
    });

    render(<CompaniesManager />);
    expect(await screen.findByText('No companies yet. Add your first company to get started.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '＋ Add company' }));
    fireEvent.change(screen.getByLabelText(/Company name/), { target: { value: 'Northstar Labs' } });
    fireEvent.change(screen.getByLabelText('Industry'), { target: { value: 'Technology' } });
    fireEvent.change(screen.getByLabelText('Website'), { target: { value: 'https://northstar.example' } });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+1 415 555 0134' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create company' }));

    await waitFor(() => expect(api).toHaveBeenCalledWith('/companies', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"name":"Northstar Labs"'),
    })));
    expect(await screen.findByRole('status')).toHaveTextContent('Company created.');
    expect(await screen.findByRole('button', { name: /Northstar Labs/ })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Company analytics' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Company status mix distribution: Prospect 1' })).toBeInTheDocument();
  });

  it('changes the company page size to a preset or a custom value', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = { id: 'co_1', name: 'Northstar Labs', industry: 'Technology', website: null, phone: null, owner: 'Maya', ownerUserId: 'user-1', status: 'prospect', employeeCount: null, annualRevenue: null, contactsCount: 0, dealsCount: 0, tags: [], customFields: {}, createdAt: '2026-11-20T10:00:00.000Z' };
    api.mockImplementation(async (path) => path === '/companies/summary'
      ? jsonResponse({ data: { total: 31, customers: 0, prospects: 31, opportunities: 0, openPipelineValue: '0' } })
      : path.startsWith('/companies?')
        ? jsonResponse({ data: [company], meta: { total: 31, totalPages: 2 } })
        : jsonResponse({ data: [] }));

    render(<CompaniesManager />);
    expect(await screen.findByRole('button', { name: /Northstar Labs/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '10' } });
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      expect.stringContaining('pageSize=10'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ));

    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: 'custom' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Custom rows per page' }), { target: { value: '37' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      expect.stringContaining('pageSize=37'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ));
  });

  it('opens the company profile with related-record tabs', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = { id: 'co_1', name: 'Northstar Labs', industry: 'Technology', website: null, phone: null, owner: 'Maya', ownerUserId: 'user-1', status: 'prospect', employeeCount: null, annualRevenue: null, contactsCount: 0, dealsCount: 0, tags: [], customFields: {}, createdAt: '2026-11-20T10:00:00.000Z' };
    api.mockImplementation(async (path) => path === '/companies/summary'
      ? jsonResponse({ data: { total: 1, customers: 0, prospects: 1, opportunities: 0, openPipelineValue: '0' } })
      : path.startsWith('/companies?')
        ? jsonResponse({ data: [company], meta: { total: 1, totalPages: 1 } })
        : jsonResponse({ data: [], meta: { total: 0, totalPages: 0 } }));

    render(<CompaniesManager />);
    fireEvent.click(await screen.findByRole('button', { name: /Northstar Labs/ }));
    expect(await screen.findByRole('dialog', { name: 'Northstar Labs' })).toBeInTheDocument();
    expect(screen.getByText('ACCOUNT PROFILE')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Company status: Prospect' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close company profile' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Contacts (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deals (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Activities/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tasks/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Notes/ })).toBeInTheDocument();
  });

  it('loads tasks related to the selected company through the tenant-scoped task filter', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Northstar Labs',
      industry: 'Technology',
      website: null,
      phone: null,
      owner: 'Maya',
      ownerUserId: 'user-1',
      status: 'prospect',
      employeeCount: null,
      annualRevenue: null,
      contactsCount: 0,
      dealsCount: 0,
      tags: [],
      customFields: {},
      createdAt: '2026-11-20T10:00:00.000Z',
    };
    api.mockImplementation(async (path) => {
      if (path === '/companies/summary') return jsonResponse({ data: { total: 1, customers: 0, prospects: 1, opportunities: 0, openPipelineValue: '0' } });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [company], meta: { total: 1, totalPages: 1 } });
      if (path === `/companies/${company.id}`) return jsonResponse({ data: { contacts: [], deals: [] } });
      if (path.startsWith('/tasks?relatedToType=company')) return jsonResponse({ data: [{
        id: 'task-1', title: 'Prepare account proposal', status: 'open', priority: 'high', dueAt: null, assignedToName: 'Maya',
      }] });
      return jsonResponse({ data: [] });
    });

    render(<CompaniesManager />);
    fireEvent.click(await screen.findByRole('button', { name: /Northstar Labs/ }));
    await screen.findByRole('dialog', { name: 'Northstar Labs' });
    fireEvent.click(screen.getByRole('button', { name: /Tasks/ }));

    expect(await screen.findByText('Prepare account proposal')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      `/tasks?relatedToType=company&relatedToId=${company.id}&page=1&pageSize=20`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('paginates company history and opens each related module with the company filter', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Northstar Labs',
      industry: 'Technology',
      website: null,
      phone: null,
      owner: 'Maya',
      ownerUserId: 'user-1',
      status: 'prospect',
      employeeCount: null,
      annualRevenue: null,
      contactsCount: 21,
      dealsCount: 21,
      tags: [],
      customFields: {},
      createdAt: '2026-11-20T10:00:00.000Z',
    };
    const pagedRecord = (path: string, pageTwo: unknown) => path.includes('page=2') ? pageTwo : null;
    api.mockImplementation(async (path) => {
      if (path === '/companies/summary') return jsonResponse({ data: { total: 1, customers: 0, prospects: 1, opportunities: 0, openPipelineValue: '0' } });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [company], meta: { total: 1, totalPages: 1 } });
      if (path === `/companies/${company.id}`) return jsonResponse({ data: {
        contactsCount: 21,
        dealsCount: 21,
        dealSummary: { openDealsCount: 1, openPipelineValue: '1500', totalPipelineValue: '1500' },
      } });
      if (path.startsWith('/contacts?companyId=')) return jsonResponse({
        data: [path.includes('page=2')
          ? { id: 'contact-2', name: 'Contact Page 2', email: 'second@northstar.example', phone: null, title: 'Buyer', owner: 'Maya' }
          : { id: 'contact-1', name: 'Contact Page 1', email: 'first@northstar.example', phone: null, title: 'Buyer', owner: 'Maya' }],
        meta: { total: 21, totalPages: 2 },
      });
      if (path.startsWith('/deals?companyId=')) return jsonResponse({
        data: [path.includes('page=2')
          ? { id: 'deal-2', name: 'Deal Page 2', value: '2500', closeDate: null, status: 'open', company: { id: company.id, name: company.name }, pipeline: { name: 'Renewals' }, stage: { name: 'Qualified' }, owner: 'Maya' }
          : { id: 'deal-1', name: 'Deal Page 1', value: '1500', closeDate: null, status: 'open', company: { id: company.id, name: company.name }, pipeline: { name: 'Sales' }, stage: { name: 'Discovery' }, owner: 'Maya' }],
        meta: { total: 21, totalPages: 2 },
      });
      if (path.startsWith('/activities?') && path.includes('excludeType=note')) return jsonResponse({
        data: [pagedRecord(path, { id: 'activity-2', type: 'call', title: 'Activity Page 2', status: 'open', priority: 'normal', dueAt: null, relatedToType: 'company', relatedToId: company.id, assignedToName: 'Maya', createdAt: '2026-12-01T10:00:00.000Z' })
          ?? { id: 'activity-1', type: 'call', title: 'Activity Page 1', status: 'open', priority: 'normal', dueAt: null, relatedToType: 'company', relatedToId: company.id, assignedToName: 'Maya', createdAt: '2026-12-01T10:00:00.000Z' }],
        meta: { total: 21, totalPages: 2 },
      });
      if (path.startsWith('/activities?') && path.includes('type=note')) return jsonResponse({
        data: [pagedRecord(path, { id: 'note-2', type: 'note', title: 'Note Page 2', status: 'open', priority: 'normal', dueAt: null, relatedToType: 'company', relatedToId: company.id, assignedToName: 'Maya', createdAt: '2026-12-01T10:00:00.000Z' })
          ?? { id: 'note-1', type: 'note', title: 'Note Page 1', status: 'open', priority: 'normal', dueAt: null, relatedToType: 'company', relatedToId: company.id, assignedToName: 'Maya', createdAt: '2026-12-01T10:00:00.000Z' }],
        meta: { total: 21, totalPages: 2 },
      });
      if (path.startsWith('/tasks?relatedToType=company')) return jsonResponse({
        data: [path.includes('page=2')
          ? { id: 'task-2', title: 'Task Page 2', status: 'open', priority: 'high', dueAt: null, assignedToName: 'Maya' }
          : { id: 'task-1', title: 'Task Page 1', status: 'open', priority: 'high', dueAt: null, assignedToName: 'Maya' }],
        meta: { total: 21, totalPages: 2 },
      });
      return jsonResponse({ data: [], meta: { total: 0, totalPages: 0 } });
    });

    render(<CompaniesManager />);
    fireEvent.click(await screen.findByRole('button', { name: /Northstar Labs/ }));
    await screen.findByRole('dialog', { name: 'Northstar Labs' });

    fireEvent.click(screen.getByRole('button', { name: 'Contacts (21)' }));
    expect(await screen.findByText('Contact Page 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open contacts' })).toHaveAttribute('href', `/contacts?companyId=${company.id}`);
    fireEvent.click(screen.getByRole('button', { name: 'Next contacts' }));
    expect(await screen.findByText('Contact Page 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Deals (21)' }));
    expect(await screen.findByText('Deal Page 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open deals' })).toHaveAttribute('href', `/deals?companyId=${company.id}`);
    fireEvent.click(screen.getByRole('button', { name: 'Next deals' }));
    expect(await screen.findByText('Deal Page 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Activities (21)' }));
    expect(await screen.findByText('Activity Page 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open activities' })).toHaveAttribute('href', `/activities?relatedToType=company&relatedToId=${company.id}`);
    fireEvent.click(screen.getByRole('button', { name: 'Next activities' }));
    expect(await screen.findByText('Activity Page 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Notes (21)' }));
    expect(await screen.findByText('Note Page 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next notes' }));
    expect(await screen.findByText('Note Page 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tasks (21)' }));
    expect(await screen.findByText('Task Page 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open tasks' })).toHaveAttribute('href', `/tasks?relatedToType=company&relatedToId=${company.id}`);
    fireEvent.click(screen.getByRole('button', { name: 'Next tasks' }));
    expect(await screen.findByText('Task Page 2')).toBeInTheDocument();
  });

  it('loads company invoices and quotations through workspace-filtered billing endpoints', async () => {
    const api = vi.mocked(crmApiFetch);
    const company = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Northstar Labs',
      industry: 'Technology',
      website: null,
      phone: null,
      owner: 'Maya',
      ownerUserId: 'user-1',
      status: 'prospect',
      employeeCount: null,
      annualRevenue: null,
      contactsCount: 0,
      dealsCount: 0,
      tags: [],
      customFields: {},
      createdAt: '2026-11-20T10:00:00.000Z',
    };
    api.mockImplementation(async (path) => {
      if (path === '/companies/summary') return jsonResponse({ data: { total: 1, customers: 0, prospects: 1, opportunities: 0, openPipelineValue: '0' } });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [company], meta: { total: 1, totalPages: 1 } });
      if (path === `/companies/${company.id}`) return jsonResponse({ data: { contacts: [], deals: [] } });
      if (path.startsWith('/invoicing/invoices?companyId=') && path.includes('page=2')) return jsonResponse({ data: [{
        id: 'invoice-2', invoiceNumber: 'INV-1002', customerName: 'Northstar Labs', currency: 'USD', status: 'paid', grandTotal: '500.00', balanceDue: '0.00', dueDate: null,
      }], meta: { total: 21, totalPages: 2 } });
      if (path.startsWith('/invoicing/invoices?companyId=')) return jsonResponse({ data: [{
        id: 'invoice-1', invoiceNumber: 'INV-1001', customerName: 'Northstar Labs', currency: 'USD', status: 'issued', grandTotal: '1250.00', balanceDue: '450.00', dueDate: '2026-12-20',
      }], meta: { total: 21, totalPages: 2 } });
      if (path.startsWith('/invoicing/quotations?companyId=')) return jsonResponse({ data: [{
        id: 'quote-1', quotationNumber: 'QUO-1001', customerName: 'Northstar Labs', currency: 'USD', status: 'sent', grandTotal: '1500.00', validUntil: '2026-12-31',
      }], meta: { total: 1, totalPages: 1 } });
      return jsonResponse({ data: [] });
    });

    render(<CompaniesManager />);
    fireEvent.click(await screen.findByRole('button', { name: /Northstar Labs/ }));
    await screen.findByRole('dialog', { name: 'Northstar Labs' });
    fireEvent.click(screen.getByRole('button', { name: 'Invoices (21)' }));
    expect(await screen.findByText('INV-1001 · issued')).toBeInTheDocument();
    expect(screen.getByText(/Balance due \$450\.00/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next invoices' }));
    expect(await screen.findByText('INV-1002 · paid')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quotations (1)' }));
    expect(await screen.findByText('QUO-1001 · sent')).toBeInTheDocument();

    expect(api).toHaveBeenCalledWith(
      `/invoicing/invoices?companyId=${company.id}&page=1&pageSize=20`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(api).toHaveBeenCalledWith(
      `/invoicing/quotations?companyId=${company.id}&page=1&pageSize=20`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(api).toHaveBeenCalledWith(
      `/invoicing/invoices?companyId=${company.id}&page=2&pageSize=20`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('imports company CSVs with a BOM, quoted commas, and the exported Company header', async () => {
    const api = vi.mocked(crmApiFetch);
    api.mockImplementation(async (path, init) => {
      if (path === '/companies/summary') return jsonResponse({ data: { total: 0, customers: 0, prospects: 0, opportunities: 0, openPipelineValue: '0' } });
      if (path === '/companies?import=csv' && init?.method === 'POST') return jsonResponse({ data: { id: 'co_1' } });
      if (path.startsWith('/companies?')) return jsonResponse({ data: [], meta: { total: 0, totalPages: 0 } });
      return jsonResponse({ data: [] });
    });

    render(<CompaniesManager />);
    fireEvent.click(await screen.findByRole('button', { name: 'Import CSV' }));
    expect(await screen.findByRole('dialog', { name: 'Import companies from CSV' })).toBeInTheDocument();
    const file = new File(['\uFEFF"Company","Industry","Website","Phone"\r\n"Example, Inc","Technology","example.test","+1 555 0100"'], 'companies.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Choose company CSV'), { target: { files: [file] } });

    await waitFor(() => expect(api).toHaveBeenCalledWith('/companies?import=csv', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"name":"Example, Inc"'),
    })));
    expect(await screen.findByText('Imported 1; skipped 0 possible duplicates; 0 rows could not be imported.')).toBeInTheDocument();
  });

  it('hides CSV import and export when those company features are not entitled', async () => {
    mockedFeatures.mockReturnValue([]);
    const api = vi.mocked(crmApiFetch);
    api.mockImplementation(async (path) => path === '/companies/summary'
      ? jsonResponse({ data: { total: 0, customers: 0, prospects: 0, opportunities: 0, openPipelineValue: '0' } })
      : jsonResponse({ data: [], meta: { total: 0, totalPages: 0 } }));

    render(<CompaniesManager />);
    expect(await screen.findByRole('button', { name: '＋ Add company' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(screen.queryByText('Import CSV')).not.toBeInTheDocument();
  });
});
