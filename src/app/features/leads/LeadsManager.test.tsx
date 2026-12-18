import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeadsManager from './LeadsManager';

const mocks = vi.hoisted(() => ({ crmApiFetch: vi.fn() }));
let configuredFields: { key: string; label: string; type: string }[];
vi.mock('../../../lib/api-client', () => ({ crmApiFetch: mocks.crmApiFetch }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({ useWorkspaceFeatureAccess: () => [] }));
vi.mock('../../components/WorkspaceAutoRefresh', () => ({ useWorkspaceAutoRefresh: vi.fn() }));
vi.mock('./LeadCapacity', () => ({
  LeadCapacityMeter: () => null,
  useLeadCapacity: () => ({ capacity: null, error: null, refresh: vi.fn() }),
}));
vi.mock('./LeadCsvImport', () => ({ default: () => null }));
vi.mock('../../components/RadialBarChart', () => ({ default: () => null }));
vi.mock('../../components/PieBarChart', () => ({ default: () => null }));

function response(data: unknown, meta?: unknown) {
  return { ok: true, status: 200, json: async () => ({ data, ...(meta ? { meta } : {}) }) } as Response;
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('myr.organization', JSON.stringify({ id: 'workspace-1' }));
  configuredFields = [{ key: 'industry', label: 'Industry', type: 'text' }];
  mocks.crmApiFetch.mockImplementation(async (url: string, options?: { method?: string; body?: string }) => {
    const path = url.split('?')[0];
    if (path === '/leads/configuration') {
      if (options?.method === 'PATCH') configuredFields = JSON.parse(options.body ?? '{}').fields;
      return response({ statuses: [], fields: configuredFields, canManage: true });
    }
    if (path === '/leads/assignment-settings') return response({ canManage: false, assignees: [], assigneeUserIds: [], enabled: false });
    if (path === '/leads/follow-up-summary') return response({ today: 0, tomorrow: 0, overdue: 0 });
    if (path === '/leads/analytics') return response({ bySource: [], byStatus: [] });
    if (path === '/leads' && options?.method !== 'POST') return response([{
      id: 'lead-1',
      name: 'Jordan Lee',
      company: 'Northstar',
      email: 'jordan@example.test',
      phone: '+15555550123',
      conversionTarget: 'CONTACT',
      source: 'website',
      status: 'new',
      owner: 'Sam Rivera',
      ownerRole: 'sales_rep',
      createdAt: '2026-12-10T12:00:00.000Z',
      updatedAt: '2026-12-10T12:00:00.000Z',
      customFields: { industry: 'SaaS' },
    }], { total: 1, totalPages: 1 });
    if (path === '/leads' && options?.method === 'POST') return response({ id: 'lead-created', name: 'Taylor Chen', company: 'Orbit', conversionTarget: 'CONTACT' });
    if (path === '/leads/lead-1') return response({
      id: 'lead-1',
      name: 'Jordan Lee',
      company: 'Northstar',
      conversionTarget: 'CONTACT',
      source: 'WEBSITE',
      status: 'NEW',
      phone: '+15555550123',
      email: 'jordan@example.test',
      state: '',
      city: '',
      address: '',
      staffCount: null,
      productRequirement: '',
      demoType: '',
      demoAt: null,
      remarks: '',
      followUpAt: null,
      customFields: {},
      callClicks: { total: 0, employees: [] },
      calls: [],
      activities: [],
      conversion: null,
    });
    if (path === '/leads/lead-1/conversion-options') return response({
      companies: [],
      contacts: [{ id: 'contact-1', name: 'Jordan Lee', email: 'jordan@example.test' }],
      canConvertCompany: true,
      canConvertContact: true,
      canCreateDeal: true,
    });
    if (path === '/leads/lead-1/convert') return response({
      id: 'conversion-1',
      convertedAt: '2026-12-10T12:00:00.000Z',
      targetType: 'CONTACT',
      company: null,
      contact: { id: 'contact-1', name: 'Jordan Lee', email: 'jordan@example.test' },
      deal: null,
      alreadyConverted: false,
    });
    return response({});
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

describe('LeadsManager table controls', () => {
  it('shows directory filters inline and lets users show saved custom-data columns', async () => {
    render(<LeadsManager />);
    expect(await screen.findByText('Jordan Lee')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'INDUSTRY' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'PHONE' })).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Status: All statuses' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lead source: All lead sources' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assigned user: No users assigned' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Visible columns: 6 selected' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Phone' }));

    await waitFor(() => expect(screen.getByRole('columnheader', { name: 'PHONE' })).toBeInTheDocument());
    expect(screen.getByText('+15555550123')).toBeInTheDocument();
    expect(localStorage.getItem('myr.workspace.workspace-1.leads.visible-columns')).toContain('"phone"');
  });

  it('opens each lead filter selector as an in-page option menu', async () => {
    render(<LeadsManager />);
    expect(await screen.findByText('Jordan Lee')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sort leads: Newest first' }));
    expect(screen.getByRole('listbox', { name: 'Sort leads' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Name A–Z' }));
    expect(screen.getByRole('button', { name: 'Sort leads: Name A–Z' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Follow-up time: Any follow-up' }));
    expect(screen.getByRole('listbox', { name: 'Follow-up time' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Today' }));
    expect(screen.getByRole('button', { name: 'Follow-up time: Today' })).toBeInTheDocument();
    await waitFor(() => expect(mocks.crmApiFetch).toHaveBeenCalledWith(expect.stringContaining('followUp=today'), expect.anything()));

    fireEvent.click(screen.getByRole('button', { name: 'Lead source: All lead sources' }));
    expect(screen.getByRole('listbox', { name: 'Lead source' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Lead source' })).getByRole('option', { name: 'Website' }));
    expect(screen.getByRole('button', { name: 'Lead source: Website' })).toBeInTheDocument();
    await waitFor(() => expect(mocks.crmApiFetch).toHaveBeenCalledWith(expect.stringContaining('source=website'), expect.anything()));

    fireEvent.click(screen.getByRole('button', { name: 'Status: All statuses' }));
    expect(screen.getByRole('group', { name: 'Status options' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Qualified' }));
    await waitFor(() => expect(mocks.crmApiFetch).toHaveBeenCalledWith(expect.stringContaining('statuses=qualified'), expect.anything()));

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('button', { name: 'Status: All statuses' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lead source: All lead sources' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Follow-up time: Any follow-up' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Assigned user: No users assigned' }));
    expect(screen.getByRole('group', { name: 'Assigned user options' })).toHaveTextContent('No users assigned');

    fireEvent.click(screen.getByRole('button', { name: 'Visible columns: 6 selected' }));
    expect(screen.getByRole('group', { name: 'Visible columns options' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rows per page: 20 rows' }));
    expect(screen.getByRole('listbox', { name: 'Rows per page' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('option', { name: '20 rows' }), { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: 'Rows per page' })).not.toBeInTheDocument();
  });

  it('applies a custom rows-per-page value to the leads request', async () => {
    render(<LeadsManager />);
    expect(await screen.findByText('Jordan Lee')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rows per page: 20 rows' }));
    fireEvent.click(screen.getByRole('option', { name: 'Custom…' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Custom rows per page' }), { target: { value: '37' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(mocks.crmApiFetch).toHaveBeenCalledWith(
      expect.stringContaining('pageSize=37'),
      expect.anything(),
    ));
  });

  it('refreshes assigned leads when the employee returns to the page', async () => {
    render(<LeadsManager />);
    expect(await screen.findByText('Jordan Lee')).toBeInTheDocument();
    const initialLeadRequests = mocks.crmApiFetch.mock.calls.filter(([url]) => url.startsWith('/leads?')).length;

    fireEvent(window, new Event('focus'));

    await waitFor(() => {
      const leadRequests = mocks.crmApiFetch.mock.calls.filter(([url]) => url.startsWith('/leads?')).length;
      expect(leadRequests).toBeGreaterThan(initialLeadRequests);
    });
  });

  it('creates a workspace custom field from the column picker and shows the new column', async () => {
    render(<LeadsManager />);
    expect(await screen.findByText('Jordan Lee')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Visible columns: 6 selected' }));
    fireEvent.click(screen.getByRole('button', { name: '＋ Add custom column' }));
    fireEvent.click(screen.getByRole('button', { name: '＋ Add field' }));
    fireEvent.change(screen.getAllByLabelText('Field label')[1], { target: { value: 'Sales Region' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save workspace settings' }));

    expect(await screen.findByRole('columnheader', { name: 'SALES REGION' })).toBeInTheDocument();
  });

  it('submits the selected contact destination when creating a lead', async () => {
    render(<LeadsManager />);
    fireEvent.click(await screen.findByRole('button', { name: /Add lead/ }));

    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'Taylor Chen' } });
    fireEvent.change(screen.getByLabelText(/Company/), { target: { value: 'Orbit' } });
    fireEvent.change(screen.getByLabelText('Convert this lead to'), { target: { value: 'CONTACT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create lead' }));

    await waitFor(() => {
      const createCall = mocks.crmApiFetch.mock.calls.find(([url, options]) => url === '/leads' && options?.method === 'POST');
      expect(JSON.parse(createCall?.[1]?.body ?? '{}')).toMatchObject({ name: 'Taylor Chen', company: 'Orbit', conversionTarget: 'CONTACT' });
    });
  });

  it('converts only to the selected person contact', async () => {
    render(<LeadsManager />);
    fireEvent.click(await screen.findByRole('button', { name: 'View Jordan Lee' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Convert lead' }));

    expect(await screen.findByRole('region', { name: 'Lead conversion options' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Convert to'), { target: { value: 'CONTACT' } });
    fireEvent.change(screen.getByLabelText('Person record'), { target: { value: 'contact-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm conversion' }));

    await waitFor(() => {
      const convertCall = mocks.crmApiFetch.mock.calls.find(([url, options]) => url === '/leads/lead-1/convert' && options?.method === 'POST');
      expect(JSON.parse(convertCall?.[1]?.body ?? '{}')).toMatchObject({ targetType: 'CONTACT', contactId: 'contact-1' });
      expect(JSON.parse(convertCall?.[1]?.body ?? '{}')).not.toHaveProperty('companyId');
    });
    expect(await screen.findByText('CONVERTED TO PERSON')).toBeInTheDocument();
  });
});
