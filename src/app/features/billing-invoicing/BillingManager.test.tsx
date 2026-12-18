import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import BillingManager from './BillingManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
const { mockedFeatures } = vi.hoisted(() => ({ mockedFeatures: vi.fn() }));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceFeatureAccess: mockedFeatures,
}));

afterEach(cleanup);
beforeEach(() => mockedFeatures.mockReturnValue([
  'billing.overview', 'billing.invoices', 'billing.quotations', 'billing.payments',
  'billing.receipts', 'billing.products_services', 'billing.settings', 'settings.workspace_logo',
]));

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const brandingTestInvoice = {
  id: 'invoice-branding',
  invoiceNumber: 'INV-BRAND-001',
  customerType: 'contact' as const,
  customerName: 'Taylor Customer',
  customerEmail: null,
  customerPhone: null,
  invoiceDate: '2026-12-01',
  dueDate: '2026-12-31',
  currency: 'USD',
  status: 'issued',
  paymentStatus: 'unpaid',
  isOverdue: false,
  subtotal: '100',
  discountAmount: '0',
  taxAmount: '0',
  withholdingAmount: '0',
  additionalCharges: '0',
  shippingAmount: '0',
  roundOff: '0',
  grandTotal: '100',
  amountPaid: '0',
  balanceDue: '100',
  createdAt: '2026-12-01T00:00:00.000Z',
  taxInclusive: false,
  taxBreakdown: [],
};

async function openBrandingInvoicePreview(workspaceLogoData: string | null) {
  apiFetchMock.mockImplementation(async (path) => {
    if (path === '/invoicing/dashboard') return jsonResponse({ data: {
      currency: 'USD', invoices: 1, invoiced: '100', received: '0', outstanding: '100',
      overdueAmount: '0', overdueCount: 0, paidCount: 0, partiallyPaidCount: 0, unpaidCount: 1,
      monthlyRevenue: [], recentInvoices: [brandingTestInvoice], recentPayments: [],
    } });
    if (path === '/invoicing/settings') return jsonResponse({ data: {
      currency: 'USD', currencyPrecision: 2, countryCode: 'US', taxSystem: 'GENERIC',
      registrationJurisdictionType: 'STATE',
      businessName: null, businessEmail: null, businessPhone: null, businessAddress: null,
      gstin: null, registrationStateCode: null, invoicePrefix: 'INV', quotePrefix: 'QTN',
      receiptPrefix: 'REC', defaultDueDays: 30, defaultTaxRate: '0', defaultTerms: null,
      invoiceTemplate: 'classic',
    } });
    if (path === '/invoicing/products') return jsonResponse({ data: [] });
    if (path === '/invoicing/tax-profiles') return jsonResponse({ data: [] });
    if (path === '/invoicing/customers') return jsonResponse({ data: { contacts: [], companies: [] } });
    if (path === '/settings') return jsonResponse({ data: { workspaceLogoData } });
    if (path === '/invoicing/invoices/invoice-branding') return jsonResponse({ data: brandingTestInvoice });
    return jsonResponse({ error: { message: `Unexpected request: ${path}` } }, 404);
  });

  const user = userEvent.setup();
  render(<BillingManager />);
  await user.click(await screen.findByText('INV-BRAND-001'));
  await user.click(screen.getByRole('button', { name: 'Preview invoice' }));
  return within(await screen.findByRole('article', { name: 'Invoice preview' }));
}

describe('BillingManager invoice drafts', () => {
  it('leaves the logo area blank and offers workspace logo upload when no logo is set', async () => {
    const preview = await openBrandingInvoicePreview(null);

    expect(preview.queryByRole('img')).not.toBeInTheDocument();
    expect(preview.getByRole('link', { name: 'Upload workspace logo' })).toHaveAttribute('href', '/settings#workspace-logo-heading');
    expect(preview.queryByText('LeadPilot', { exact: true })).not.toBeInTheDocument();
  });

  it('replaces LeadPilot branding with the uploaded workspace logo', async () => {
    const workspaceLogo = 'data:image/png;base64,d29ya3NwYWNl';
    const preview = await openBrandingInvoicePreview(workspaceLogo);

    expect(preview.getByRole('img', { name: 'Workspace logo' })).toHaveAttribute('src', workspaceLogo);
    expect(preview.queryByRole('link', { name: 'Upload workspace logo' })).not.toBeInTheDocument();
    expect(preview.queryByText('LeadPilot', { exact: true })).not.toBeInTheDocument();
  });

  it('lets the user enter and identify a custom payment method', async () => {
    await openBrandingInvoicePreview(null);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Back to details' }));
    await user.click(screen.getByRole('button', { name: 'Add payment' }));
    await user.selectOptions(screen.getByLabelText('Payment method'), 'CUSTOM');

    const methodName = screen.getByLabelText('Payment method name');
    expect(methodName).toHaveFocus();
    await user.type(methodName, 'Wire transfer');
    expect(methodName).toHaveValue('Wire transfer');
    expect(screen.getByText('This name is saved with the payment and shown on the receipt.')).toBeInTheDocument();
  });

  it('hides unentitled billing sections and suppresses their API requests', async () => {
    mockedFeatures.mockReturnValue(['billing.overview']);
    apiFetchMock.mockImplementation(async (path) => path === '/invoicing/dashboard'
      ? jsonResponse({ data: {
        currency: 'USD', invoices: 0, invoiced: '0', received: '0', outstanding: '0',
        overdueAmount: '0', overdueCount: 0, paidCount: 0, partiallyPaidCount: 0, unpaidCount: 0,
        monthlyRevenue: [], recentInvoices: [], recentPayments: [],
      } })
      : jsonResponse({ error: { message: `Unexpected request: ${path}` } }, 404));

    render(<BillingManager />);
    expect(await screen.findByText('Total invoiced')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Overview/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Invoices' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payments' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '＋ Create invoice' })).not.toBeInTheDocument();
    await waitFor(() => expect(apiFetchMock.mock.calls.map(([path]) => path)).toEqual(['/invoicing/dashboard']));
  });

  it('saves the selected workspace invoice template', async () => {
    const workspaceLogo = 'data:image/png;base64,d29ya3NwYWNl';
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === '/invoicing/dashboard') return jsonResponse({ data: {
        currency: 'USD', invoices: 0, invoiced: '0', received: '0', outstanding: '0',
        overdueAmount: '0', overdueCount: 0, paidCount: 0, partiallyPaidCount: 0, unpaidCount: 0,
        monthlyRevenue: [], recentInvoices: [], recentPayments: [],
      } });
      if (path === '/invoicing/settings' && init.method === 'PATCH') return jsonResponse({ data: {} });
      if (path === '/invoicing/settings') return jsonResponse({ data: {
        currency: 'USD', currencyPrecision: 2, countryCode: 'US', taxSystem: 'GENERIC',
        registrationJurisdictionType: 'STATE',
        businessName: null, businessEmail: null, businessPhone: null, businessAddress: null,
        gstin: null, registrationStateCode: null, invoicePrefix: 'INV', quotePrefix: 'QTN',
        receiptPrefix: 'REC', defaultDueDays: 30, defaultTaxRate: '0', defaultTerms: null,
        invoiceTemplate: 'classic',
      } });
      if (path === '/invoicing/products') return jsonResponse({ data: [] });
      if (path === '/invoicing/tax-profiles') return jsonResponse({ data: [] });
      if (path === '/invoicing/customers' || path.startsWith('/invoicing/customers?')) {
        return jsonResponse({ data: { contacts: [], companies: [] } });
      }
      if (path === '/settings') return jsonResponse({ data: { workspaceLogoData: workspaceLogo } });
      if (path.startsWith('/invoicing/invoices?')) return jsonResponse({ data: [], meta: { total: 0, totalPages: 1 } });
      return jsonResponse({ error: { message: `Unexpected request: ${path}` } }, 404);
    });

    const user = userEvent.setup();
    render(<BillingManager />);
    await user.click(await screen.findByRole('button', { name: /Billing settings/ }));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Information: Tax calculation system' }));
    expect(screen.getByText(/Manage reusable rates in the Tax profiles section\./)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Workspace tax profiles' })).not.toBeInTheDocument();
    expect(screen.queryByText(/select a GST profile; CGST\/SGST\/UTGST or IGST is calculated automatically/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tax profiles/ }));
    expect(screen.getByRole('heading', { name: 'Workspace tax profiles' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tax profile' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Information: Workspace tax profiles' }));
    expect(screen.getByText(/select a GST profile; CGST\/SGST\/UTGST or IGST is calculated automatically/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tax category' })).toContainHTML('<option value="vat">VAT</option>');
    await user.click(screen.getByRole('button', { name: /Billing settings/ }));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByRole('img', { name: 'Colorful invoice template preview' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Aurora invoice template preview' })).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Invoice preview' })).getByRole('img', { name: 'Workspace logo' })).toHaveAttribute('src', workspaceLogo);
    await user.click(screen.getByRole('radio', { name: 'Aurora invoice template' }));
    expect(screen.getByRole('radio', { name: 'Aurora invoice template' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Quotation preview' }));
    const quotationPreview = screen.getByRole('article', { name: 'Quotation preview' });
    expect(quotationPreview).toHaveClass('billing-invoice-template-aurora');
    expect(quotationPreview).toHaveTextContent('QUOTATION');
    expect(quotationPreview).toHaveTextContent('Valid until');
    expect(within(quotationPreview).getByRole('img', { name: 'Workspace logo' })).toHaveAttribute('src', workspaceLogo);
    await user.click(screen.getByRole('button', { name: 'Save billing settings' }));

    await waitFor(() => {
      const save = apiFetchMock.mock.calls.find(([path, init]) => path === '/invoicing/settings' && init?.method === 'PATCH');
      expect(JSON.parse(String(save?.[1]?.body)).invoiceTemplate).toBe('aurora');
    });
  });

  it('saves tax profiles from their dedicated billing section', async () => {
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === '/invoicing/dashboard') return jsonResponse({ data: {
        currency: 'USD', invoices: 0, invoiced: '0', received: '0', outstanding: '0',
        overdueAmount: '0', overdueCount: 0, paidCount: 0, partiallyPaidCount: 0, unpaidCount: 0,
        monthlyRevenue: [], recentInvoices: [], recentPayments: [],
      } });
      if (path === '/invoicing/settings') return jsonResponse({ data: {
        currency: 'USD', currencyPrecision: 2, countryCode: 'US', taxSystem: 'GENERIC',
        registrationJurisdictionType: 'STATE', businessName: null, businessEmail: null, businessPhone: null,
        businessAddress: null, gstin: null, registrationStateCode: null, invoicePrefix: 'INV',
        quotePrefix: 'QTN', receiptPrefix: 'REC', defaultDueDays: 30, defaultTaxRate: '0',
        defaultTerms: null, invoiceTemplate: 'classic',
      } });
      if (path === '/invoicing/products') return jsonResponse({ data: [] });
      if (path === '/invoicing/tax-profiles') return jsonResponse({ data: [] });
      if (path === '/invoicing/customers') return jsonResponse({ data: { contacts: [], companies: [] } });
      if (path === '/settings') return jsonResponse({ data: { workspaceLogoData: null } });
      if (path === '/invoicing/tax-profiles' && init.method === 'POST') return jsonResponse({ data: {
        id: 'tax-vat', name: 'Standard VAT', category: 'vat', countryCode: 'US',
        rate: '7.25', effectiveFrom: null, effectiveUntil: null, isActive: true,
      } });
      return jsonResponse({ error: { message: `Unexpected request: ${path}` } }, 404);
    });

    const user = userEvent.setup();
    render(<BillingManager />);
    await user.click(await screen.findByRole('button', { name: /Tax profiles/ }));
    await user.type(screen.getByLabelText('Profile name'), 'Standard VAT');
    await user.type(screen.getByLabelText('Country code (ISO-2)'), 'US');
    await user.clear(screen.getByLabelText('Rate %'));
    await user.type(screen.getByLabelText('Rate %'), '7.25');
    await user.click(screen.getByRole('button', { name: 'Add tax profile' }));

    await waitFor(() => {
      const save = apiFetchMock.mock.calls.find(([path, init]) => path === '/invoicing/tax-profiles' && init?.method === 'POST');
      expect(JSON.parse(String(save?.[1]?.body))).toEqual({
        name: 'Standard VAT',
        category: 'vat',
        countryCode: 'US',
        rate: '7.25',
        effectiveFrom: null,
        effectiveUntil: null,
        isActive: true,
      });
    });
  });

  it('saves edited draft values before retrying issue', async () => {
    let issueAttempts = 0;
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === '/invoicing/dashboard') {
        return jsonResponse({ data: {
          currency: 'USD', invoices: 0, invoiced: '0', received: '0', outstanding: '0',
          overdueAmount: '0', overdueCount: 0, paidCount: 0, partiallyPaidCount: 0, unpaidCount: 0,
          monthlyRevenue: [], recentInvoices: [], recentPayments: [],
        } });
      }
      if (path === '/invoicing/settings') {
        return jsonResponse({ data: {
          currency: 'USD', currencyPrecision: 2, countryCode: 'US', taxSystem: 'GENERIC',
          registrationJurisdictionType: 'STATE',
          businessName: null, businessEmail: null, businessPhone: null, businessAddress: null,
          gstin: null, registrationStateCode: null, invoicePrefix: 'INV', quotePrefix: 'QTN',
          receiptPrefix: 'REC', defaultDueDays: 30, defaultTaxRate: '0', defaultTerms: null,
        } });
      }
      if (path === '/invoicing/products') return jsonResponse({ data: [] });
      if (path === '/invoicing/tax-profiles') return jsonResponse({ data: [{
        id: 'tax-vat-us', name: 'US VAT', category: 'vat', countryCode: 'US',
        rate: '7.25', effectiveFrom: null, effectiveUntil: null, isActive: true,
      }] });
      if (path === '/invoicing/customers' || path.startsWith('/invoicing/customers?')) {
        return jsonResponse({ data: {
          contacts: [{ id: 'contact-a', name: 'Olivia Rhye', email: 'olivia@example.test', phone: null, type: 'contact' }],
          companies: [],
        } });
      }
      if (path === '/settings') return jsonResponse({ data: { workspaceLogoData: null } });
      if (path === '/invoicing/invoices' && init.method === 'POST') return jsonResponse({ data: { id: 'draft-a' } });
      if (path === '/invoicing/invoices/draft-a' && init.method === 'PATCH') return jsonResponse({ data: { id: 'draft-a' } });
      if (path === '/invoicing/invoices/draft-a/issue' && init.method === 'POST') {
        issueAttempts += 1;
        return issueAttempts === 1
          ? jsonResponse({ error: { message: 'Invoice total must be positive' } }, 400)
          : jsonResponse({ data: { id: 'draft-a', status: 'ISSUED' } });
      }
      if (path.startsWith('/invoicing/invoices?')) return jsonResponse({ data: [], meta: { total: 0, totalPages: 1 } });
      return jsonResponse({ error: { message: `Unexpected request: ${path}` } }, 404);
    });

    const user = userEvent.setup();
    render(<BillingManager />);
    await screen.findByText('No invoices yet');
    await user.click(screen.getByRole('button', { name: '＋ Create invoice' }));
    const customerSearch = screen.getByRole('combobox', { name: 'Search customers' });
    await user.type(customerSearch, 'Ol');
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    expect(apiFetchMock.mock.calls.some(([path]) => path === '/invoicing/customers?q=Ol')).toBe(false);
    await user.type(customerSearch, 'i');
    await user.click(await screen.findByRole('option', { name: /Olivia Rhye/ }));
    expect(apiFetchMock.mock.calls.some(([path]) => path === '/invoicing/customers?q=Oli')).toBe(true);
    await user.type(screen.getByLabelText('Description'), 'Consulting');
    await user.click(screen.getByRole('checkbox', { name: /US VAT.*VAT.*US.*7\.25%/ }));
    expect(screen.queryByLabelText('Legacy tax rate %')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save & issue' }));
    await screen.findByRole('button', { name: 'Retry issue' });

    await user.clear(screen.getByLabelText('Unit price'));
    await user.type(screen.getByLabelText('Unit price'), '100');
    await user.click(screen.getByRole('button', { name: 'Retry issue' }));

    await waitFor(() => {
      const calls = apiFetchMock.mock.calls.map(([path, init]) => ({ path, init }));
      const invoiceCreate = calls.find(({ path, init }) => path === '/invoicing/invoices' && init?.method === 'POST');
      const draftUpdate = calls.find(({ path, init }) => path === '/invoicing/invoices/draft-a' && init?.method === 'PATCH');
      const issued = calls.filter(({ path, init }) => path === '/invoicing/invoices/draft-a/issue' && init?.method === 'POST');
      expect(JSON.parse(String(invoiceCreate?.init?.body))).toMatchObject({
        customerId: 'contact-a',
        customerName: 'Olivia Rhye',
        customerEmail: 'olivia@example.test',
        items: [expect.objectContaining({ taxProfileIds: ['tax-vat-us'] })],
      });
      expect(draftUpdate).toBeDefined();
      expect(JSON.parse(String(draftUpdate?.init?.body)).items[0]).toMatchObject({
        unitPrice: '100',
        taxProfileIds: ['tax-vat-us'],
      });
      expect(issued).toHaveLength(2);
    });
  });
});
