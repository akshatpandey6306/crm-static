'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import { BILLING_DOCUMENT_PREFILL_KEY, type BillingCustomerType, type BillingDocumentPrefill } from '../../../lib/billing-prefill';
import InfoPopover from '../../components/InfoPopover';
import { useWorkspaceAutoRefresh } from '../../components/WorkspaceAutoRefresh';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';
import ExportMenu from '../../components/ExportMenu';
import type { ExportDataset } from '../../../lib/data-export';

type BillingTab = 'overview' | 'invoices' | 'quotations' | 'payments' | 'receipts' | 'products' | 'settings' | 'tax-profiles';
type CustomerType = 'contact' | 'company' | 'custom';
type LineDraft = {
  key: string;
  productId: string;
  itemName: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: string;
  taxRate: string;
  taxProfileIds: string[];
  hsnSacCode: string;
};
type BillingTaxCategory = 'vat' | 'gst' | 'sales_tax' | 'cess' | 'surcharge' | 'excise' | 'duty' | 'withholding' | 'custom';
type BillingTaxProfile = {
  id: string;
  name: string;
  category: BillingTaxCategory;
  countryCode: string | null;
  rate: string;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  isActive: boolean;
};
type BillingTaxBreakdownEntry = {
  profileId: string | null;
  name: string;
  category: BillingTaxCategory;
  component: string | null;
  rate: string;
  amount: string;
};
type BillingCustomer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address?: string | null;
  company?: string | null;
  type: 'contact' | 'company';
};
type BillingProduct = {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  category: string | null;
  unit: string;
  sellingPrice: string;
  purchasePrice: string | null;
  taxRate: string;
  taxProfileIds: string[];
  hsnSacCode: string | null;
  isActive: boolean;
};
type BillingSettings = {
  currency: string;
  currencyPrecision: number;
  countryCode: string;
  taxSystem: 'GENERIC' | 'INDIA_GST';
  registrationJurisdictionType: 'STATE' | 'UNION_TERRITORY';
  businessName: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  businessAddress: string | null;
  gstin: string | null;
  registrationStateCode: string | null;
  invoicePrefix: string;
  quotePrefix: string;
  receiptPrefix: string;
  defaultDueDays: number;
  defaultTaxRate: string;
  defaultTerms: string | null;
  invoiceTemplate: 'classic' | 'modern' | 'minimal' | 'corporate' | 'colorful' | 'aurora';
};
const invoiceTemplateOptions: Array<{
  value: BillingSettings['invoiceTemplate'];
  title: string;
  description: string;
}> = [
  { value: 'classic', title: 'Classic', description: 'Traditional, balanced layout' },
  { value: 'modern', title: 'Modern', description: 'Bold color and clear sections' },
  { value: 'minimal', title: 'Minimal', description: 'Clean, understated layout' },
  { value: 'corporate', title: 'Corporate', description: 'Navy and teal professional style' },
  { value: 'colorful', title: 'Colorful', description: 'Vibrant gradient with bright accents' },
  { value: 'aurora', title: 'Aurora', description: 'Soft, layered background design' },
];
function isInvoiceTemplate(value: string): value is BillingSettings['invoiceTemplate'] {
  return invoiceTemplateOptions.some((option) => option.value === value);
}
function resolveInvoiceTemplate(value?: string | null): BillingSettings['invoiceTemplate'] {
  return value && isInvoiceTemplate(value) ? value : 'classic';
}
type BillingInvoice = {
  id: string;
  invoiceNumber: string | null;
  customerType: CustomerType;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string;
  status: string;
  paymentStatus: string;
  isOverdue: boolean;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  withholdingAmount: string;
  additionalCharges: string;
  shippingAmount: string;
  roundOff: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  createdAt: string;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  purchaseOrderNumber?: string | null;
  referenceNumber?: string | null;
  placeOfSupply?: string | null;
  placeOfSupplyCountryCode?: string | null;
  recipientTaxRegistrationNumber?: string | null;
  placeOfSupplyStateCode?: string | null;
  placeOfSupplyJurisdictionType?: 'state' | 'union_territory' | null;
  taxInclusive: boolean;
  taxBreakdown: BillingTaxBreakdownEntry[] | null;
  notes?: string | null;
  terms?: string | null;
  items?: Array<{
    id: string;
    itemName: string;
    description: string | null;
    sku: string | null;
    hsnSacCode: string | null;
    quantity: string;
    unit: string;
    unitPrice: string;
    discountAmount: string;
    discountType: string;
    discountValue: string;
    taxRate: string;
    taxProfileIds: string[];
    taxBreakdown: BillingTaxBreakdownEntry[] | null;
    taxAmount: string;
    withholdingAmount: string;
    lineTotal: string;
  }>;
  payments?: Array<{
    id: string;
    paymentNumber: string;
    amount: string;
    paymentDate: string;
    method: string;
    methodLabel: string | null;
    transactionReference: string | null;
    receipt: { id: string; receiptNumber: string } | null;
  }>;
};
type BillingQuotation = {
  id: string;
  quotationNumber: string | null;
  customerName: string;
  customerEmail: string | null;
  validUntil: string | null;
  currency: string;
  status: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
  convertedInvoiceId: string | null;
  createdAt: string;
};
type BillingPayment = {
  id: string;
  paymentNumber: string;
  amount: string;
  paymentDate: string;
  method: string;
  methodLabel: string | null;
  transactionReference: string | null;
  customerName: string;
  invoiceNumber: string | null;
  currency: string;
  receiptNumber: string | null;
};
type BillingReceipt = {
  id: string;
  receiptNumber: string;
  customerName: string;
  invoiceNumber: string;
  amount: string;
  currency: string;
  paymentDate: string;
  method: string;
  methodLabel: string | null;
  transactionReference: string | null;
  previousBalance: string;
  remainingBalance: string;
  notes: string | null;
};
type BillingDashboard = {
  currency: string;
  invoices: number;
  invoiced: string;
  received: string;
  outstanding: string;
  overdueAmount: string;
  overdueCount: number;
  paidCount: number;
  partiallyPaidCount: number;
  unpaidCount: number;
  monthlyRevenue: Array<{ month: string; amount: string }>;
  recentInvoices: BillingInvoice[];
  recentPayments: Array<{
    id: string;
    paymentNumber: string;
    amount: string;
    paymentDate: string;
    method: string;
    methodLabel: string | null;
    customerName: string;
    invoiceNumber: string | null;
    receiptNumber: string | null;
  }>;
};
type PageEnvelope<T> = { data: T; meta?: { page: number; pageSize: number; total: number; totalPages: number } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown) {
  if (!isRecord(payload)) return 'Something went wrong. Please try again.';
  const error = isRecord(payload.error) ? payload.error : payload;
  return typeof error.message === 'string' ? error.message : 'Something went wrong. Please try again.';
}

async function request<T>(path: string, init?: RequestInit): Promise<PageEnvelope<T>> {
  const response = await crmApiFetch(`/invoicing${path}`, init);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(`The billing API returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) throw new Error(errorMessage(payload));
  if (!isRecord(payload) || !('data' in payload)) throw new Error('The billing API returned an invalid response.');
  return payload as PageEnvelope<T>;
}

function money(value: string | number | null | undefined, currency: string, precision = 2) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: /^[A-Z]{3}$/.test(currency) ? currency : 'USD',
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
}

function emptyLine(): LineDraft {
  return { key: crypto.randomUUID(), productId: '', itemName: '', description: '', quantity: '1', unit: 'unit', unitPrice: '0', discountType: 'FIXED', discountValue: '0', taxRate: '0', taxProfileIds: [], hsnSacCode: '' };
}

function printValue(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character);
}

function resolveInvoiceBranding(settings: BillingSettings | null, workspaceLogoData: string | null) {
  const uploadedLogo = workspaceLogoData?.trim() || null;
  return {
    logoSrc: uploadedLogo,
    businessName: settings?.businessName?.trim() || null,
  };
}

function printInvoice(invoice: BillingInvoice, settings: BillingSettings | null, workspaceLogoData: string | null) {
  const currency = invoice.currency || settings?.currency || 'USD';
  const branding = resolveInvoiceBranding(settings, workspaceLogoData);
  const businessDetails = [
    settings?.businessAddress,
    settings?.businessEmail,
    settings?.businessPhone,
    settings?.gstin ? `GSTIN: ${settings.gstin}` : null,
  ].filter((value): value is string => Boolean(value?.trim())).map(printValue).join('<br>');
  const businessInfo = [
    branding.businessName ? `<strong>${printValue(branding.businessName)}</strong>` : '',
    businessDetails ? `<p class="muted">${businessDetails}</p>` : '',
  ].join('');
  const logoMarkup = branding.logoSrc
    ? `<img class="logo" src="${printValue(branding.logoSrc)}" alt="Workspace logo">`
    : '<div class="logo-placeholder" aria-hidden="true"></div>';
  const rows = invoice.items?.map((item) => `
    <tr><td>${printValue(item.itemName)}<small>${printValue(item.description ?? '')}</small>${item.hsnSacCode ? `<small>HSN/SAC ${printValue(item.hsnSacCode)}</small>` : ''}</td>
    <td>${printValue(item.quantity)} ${printValue(item.unit)}</td>
    <td>${money(item.unitPrice, currency, settings?.currencyPrecision ?? 2)}</td>
    <td>${money(item.discountAmount, currency, settings?.currencyPrecision ?? 2)}</td>
    <td>${printValue(item.taxRate)}%${item.taxBreakdown?.map((entry) => `<small>${printValue(entry.component ?? entry.name)} ${printValue(entry.rate)}% · ${money(entry.amount, currency, settings?.currencyPrecision ?? 2)}</small>`).join('') ?? ''}</td>
    <td>${money(item.lineTotal, currency, settings?.currencyPrecision ?? 2)}</td></tr>`).join('') ?? '';
  const invoiceTemplate = resolveInvoiceTemplate(settings?.invoiceTemplate);
  const templateStyles = invoiceTemplate === 'modern'
    ? '.template-modern h1{color:#4b61c8}.template-modern header{flex-direction:row-reverse;border-bottom:0;border-top:3px solid #5368d5;padding-top:18px}.template-modern .business{flex-direction:row-reverse;text-align:right}.template-modern header>div:last-child{text-align:left}.template-modern th{background:#f0f3ff}'
    : invoiceTemplate === 'minimal'
      ? '.template-minimal h1{font-size:24px;letter-spacing:3px}.template-minimal header{flex-direction:column;align-items:center;text-align:center}.template-minimal .business{flex-direction:column;align-items:center;text-align:center}.template-minimal header>div:last-child{text-align:center}.template-minimal table{margin:16px 0}.template-minimal th,.template-minimal td{padding:8px 6px;border-bottom:1px solid #d5d5d5}.template-minimal .logo,.template-minimal .logo-placeholder{width:110px;height:56px}'
      : invoiceTemplate === 'corporate'
        ? '.template-corporate h1{color:#16324f}.template-corporate header{border-bottom:4px solid #148c84;padding-bottom:18px}.template-corporate .business{flex-direction:row-reverse;align-items:center}.template-corporate th{background:#e8f4f3;color:#14514d}.template-corporate .grand{border-top:2px solid #148c84}'
        : invoiceTemplate === 'colorful'
          ? '.template-colorful header{flex-direction:column-reverse;align-items:stretch;border-bottom:0;background:linear-gradient(110deg,#5b4bdb,#e84393,#f39c35);border-radius:12px;padding:18px;color:#fff}.template-colorful .business{flex-direction:row-reverse;align-items:center;justify-content:space-between}.template-colorful header .muted{color:#fff}.template-colorful header h1,.template-colorful header strong{color:#fff}.template-colorful th{background:#f2eaff;color:#5a3b9e}.template-colorful .grand{border-top:3px solid #e84393;color:#6b3db5}'
          : invoiceTemplate === 'aurora'
            ? '.template-aurora{background:radial-gradient(ellipse at 100% 0%,#e9e4ff,transparent 42%),linear-gradient(145deg,#f8f7ff,#fff 55%,#f0fbff);padding:24px;border:1px solid #ddd7f3;border-radius:16px}.template-aurora header{flex-direction:row-reverse;align-items:center;position:relative;overflow:hidden;border:1px solid #e1dcf5;border-radius:12px;background:linear-gradient(120deg,#f1edff,#eafaff 70%,#fff);padding:20px}.template-aurora .business{flex-direction:column;align-items:flex-end;text-align:right}.template-aurora header>div:last-child{text-align:left}.template-aurora header:after{position:absolute;top:-42px;right:-28px;width:180px;height:130px;border-radius:50%;background:radial-gradient(circle,#c9c1ff 0%,#dff8f5 64%,transparent 68%);content:""}.template-aurora header>*{position:relative;z-index:1}.template-aurora h1{color:#5847a8}.template-aurora th{background:#eeeaff;color:#564a96}.template-aurora .grand{border-top:2px solid #afa4e5}'
            : '.template-classic h1{color:#20213c}';
  const documentHtml = `<!doctype html><html><head><title>${printValue(invoice.invoiceNumber ?? 'Draft invoice')}</title>
  <style>body{font:14px Arial,sans-serif;color:#20213c;margin:40px auto;max-width:820px}header,.foot,.business{display:flex;justify-content:space-between;gap:24px}.business{justify-content:flex-start;align-items:flex-start}.logo,.logo-placeholder{width:140px;height:76px;flex:0 0 auto}.logo{object-fit:contain}h1{font-size:30px;margin:6px 0}h2{font-size:16px;margin:28px 0 8px}p{line-height:1.55}.muted{color:#777991}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #e8e8f0}th{font-size:11px;color:#686b80}small{display:block;color:#777991;margin-top:3px}.totals{margin-left:auto;width:300px}.totals div{display:flex;justify-content:space-between;padding:6px}.grand{border-top:1px solid #ddd;padding-top:12px!important;font-weight:700;font-size:17px}.notes{white-space:pre-wrap}${templateStyles}@media print{body{margin:0 auto}}</style></head><body class="template-${invoiceTemplate}">
  <header><div class="business">${logoMarkup}<div>${businessInfo}</div></div>
  <div><h1>INVOICE</h1><strong>${printValue(invoice.invoiceNumber ?? 'Draft')}</strong><p class="muted">Issued ${dateLabel(invoice.invoiceDate)}<br>Due ${dateLabel(invoice.dueDate)}</p></div></header>
  <h2>Bill to</h2><strong>${printValue(invoice.customerName)}</strong><p class="muted">${printValue(invoice.customerEmail ?? '')}<br>${printValue(invoice.customerPhone ?? '')}<br>${printValue(invoice.recipientTaxRegistrationNumber ? `GSTIN: ${invoice.recipientTaxRegistrationNumber}` : '')}<br>${printValue(invoice.billingAddress ?? '')}</p>
  ${invoice.shippingAddress ? `<h2>Ship to</h2><p class="muted">${printValue(invoice.shippingAddress)}</p>` : ''}
  ${invoice.purchaseOrderNumber || invoice.referenceNumber || invoice.placeOfSupply ? `<p class="muted">${invoice.purchaseOrderNumber ? `PO: ${printValue(invoice.purchaseOrderNumber)} ` : ''}${invoice.referenceNumber ? `Reference: ${printValue(invoice.referenceNumber)} ` : ''}${invoice.placeOfSupply ? `Place of supply: ${printValue(invoice.placeOfSupply)}` : ''}</p>` : ''}
  <table><thead><tr><th>ITEM</th><th>QUANTITY</th><th>UNIT PRICE</th><th>DISCOUNT</th><th>TAX</th><th>TOTAL</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="totals"><div><span>Subtotal</span><strong>${money(invoice.subtotal, currency, settings?.currencyPrecision ?? 2)}</strong></div>
  <div><span>Discount</span><strong>−${money(invoice.discountAmount, currency, settings?.currencyPrecision ?? 2)}</strong></div>
  <div><span>${invoice.taxInclusive ? 'Tax included' : 'Tax'}</span><strong>${money(invoice.taxAmount, currency, settings?.currencyPrecision ?? 2)}</strong></div>
  ${Number(invoice.withholdingAmount) !== 0 ? `<div><span>Withholding / retention</span><strong>−${money(invoice.withholdingAmount, currency, settings?.currencyPrecision ?? 2)}</strong></div>` : ''}
  <div><span>Payments received</span><strong>${money(invoice.amountPaid, currency, settings?.currencyPrecision ?? 2)}</strong></div>
  <div class="grand"><span>Balance due</span><strong>${money(invoice.balanceDue, currency, settings?.currencyPrecision ?? 2)}</strong></div></div>
  ${invoice.notes ? `<p class="notes"><strong>Notes</strong><br>${printValue(invoice.notes)}</p>` : ''}
  <div class="foot"><p class="notes">${printValue(invoice.terms || settings?.defaultTerms || '')}</p><p class="muted">Thank you for your business.</p></div>
  </body></html>`;
  const frame = window.document.createElement('iframe');
  frame.title = `Print ${invoice.invoiceNumber ?? 'draft invoice'}`;
  frame.style.position = 'fixed';
  frame.style.left = '-10000px';
  frame.style.width = '820px';
  frame.style.height = '1160px';
  frame.style.border = '0';
  frame.onload = () => {
    const printWindow = frame.contentWindow;
    if (!printWindow) {
      frame.remove();
      window.alert('The invoice could not be prepared for printing. Please try again.');
      return;
    }
    printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
    printWindow.focus();
    printWindow.print();
  };
  frame.srcdoc = documentHtml;
  window.document.body.append(frame);
}

function LineItemsEditor({
  lines, products, taxProfiles, change, toggleTaxProfile, add, remove,
}: {
  lines: LineDraft[];
  products: BillingProduct[];
  taxProfiles: BillingTaxProfile[];
  change: (key: string, field: keyof LineDraft, value: string) => void;
  toggleTaxProfile: (key: string, profileId: string, checked: boolean) => void;
  add: () => void;
  remove: (key: string) => void;
}) {
  return <div className="billing-lines">
    <div className="billing-lines-heading"><strong>Items and services</strong><button className="button button-secondary" type="button" onClick={add}>＋ Add line</button></div>
    {lines.map((line, index) => <div className="billing-line-editor" key={line.key}>
      <label className="billing-item-product">Product / service
        <select value={line.productId} onChange={(event) => change(line.key, 'productId', event.target.value)}>
          <option value="">Custom line item</option>
          {products.filter((product) => product.isActive).map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
        </select>
      </label>
      <label>Description<input value={line.itemName} onChange={(event) => change(line.key, 'itemName', event.target.value)} required maxLength={160} placeholder="Item or service name" /></label>
      <label>Quantity<input type="number" value={line.quantity} onChange={(event) => change(line.key, 'quantity', event.target.value)} min="0.0001" step="0.0001" required /></label>
      <label>Unit<input value={line.unit} onChange={(event) => change(line.key, 'unit', event.target.value)} maxLength={24} /></label>
      <label>HSN / SAC code<input value={line.hsnSacCode} onChange={(event) => change(line.key, 'hsnSacCode', event.target.value)} maxLength={32} /></label>
      <label>Unit price<input type="number" value={line.unitPrice} onChange={(event) => change(line.key, 'unitPrice', event.target.value)} min="0" step="0.0001" required /></label>
      <label>Discount type<select value={line.discountType} onChange={(event) => change(line.key, 'discountType', event.target.value)}><option value="FIXED">Amount</option><option value="PERCENTAGE">Percent</option></select></label>
      <label>Discount<input type="number" value={line.discountValue} onChange={(event) => change(line.key, 'discountValue', event.target.value)} min="0" step="0.0001" /></label>
      {line.taxProfileIds.length === 0 && <label className="billing-legacy-tax">Legacy tax rate %<input type="number" value={line.taxRate} onChange={(event) => change(line.key, 'taxRate', event.target.value)} min="0" max="100" step="0.0001" /><small>Or select saved tax profiles for this item below.</small></label>}
      {taxProfiles.some((profile) => profile.isActive) && <fieldset className="billing-tax-profile-list">
        <legend>Select taxes for this item</legend>
        <small className="billing-tax-profile-help">Choose the applicable saved rates. Your selection affects only this item.</small>
        {taxProfiles.filter((profile) => profile.isActive).map((profile) => <label key={profile.id}>
          <input
            type="checkbox"
            checked={line.taxProfileIds.includes(profile.id)}
            onChange={(event) => toggleTaxProfile(line.key, profile.id, event.target.checked)}
          />
          <span>{profile.name} · {profile.category.replace('_', ' ').toUpperCase()} · {profile.countryCode ?? 'Any country'} · {profile.rate}%</span>
        </label>)}
      </fieldset>}
      <button className="billing-remove-line" type="button" onClick={() => remove(line.key)} disabled={lines.length === 1} aria-label={`Remove item ${index + 1}`}>×</button>
    </div>)}
  </div>;
}

function DocumentDialog({
  kind, contacts, companies, products, taxProfiles, settings, prefill, close, saved,
}: {
  kind: 'invoice' | 'quotation';
  contacts: BillingCustomer[];
  companies: BillingCustomer[];
  products: BillingProduct[];
  taxProfiles: BillingTaxProfile[];
  settings: BillingSettings | null;
  prefill?: BillingDocumentPrefill | null;
  close: () => void;
  saved: (message: string) => void;
}) {
  const [customerType, setCustomerType] = useState<CustomerType>(prefill?.customerType ?? (prefill ? 'custom' : 'contact'));
  const [customerId, setCustomerId] = useState(prefill?.customerId ?? '');
  const [customerSearch, setCustomerSearch] = useState(prefill?.customerType && prefill.customerType !== 'custom' ? prefill.customerName : '');
  const [customerResults, setCustomerResults] = useState<{ contacts: BillingCustomer[]; companies: BillingCustomer[] } | null>(null);
  const [customerLookupError, setCustomerLookupError] = useState('');
  const [customerName, setCustomerName] = useState(prefill?.customerName ?? '');
  const [customerEmail, setCustomerEmail] = useState(prefill?.customerEmail ?? '');
  const [customerPhone, setCustomerPhone] = useState(prefill?.customerPhone ?? '');
  const [billingAddress, setBillingAddress] = useState(prefill?.billingAddress ?? '');
  const [selectedSearchCustomer, setSelectedSearchCustomer] = useState<BillingCustomer | null>(() => prefill?.customerId && prefill.customerType !== 'custom'
    ? { id: prefill.customerId, name: prefill.customerName, email: prefill.customerEmail, phone: prefill.customerPhone, address: prefill.billingAddress, type: prefill.customerType === 'company' ? 'company' : 'contact' }
    : null);
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedDraftId, setSavedDraftId] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const customers = customerType === 'contact'
    ? customerResults?.contacts ?? contacts
    : customerResults?.companies ?? companies;
  const selectedCustomer = [...contacts, ...companies, ...(customerResults?.contacts ?? []), ...(customerResults?.companies ?? [])]
    .find((customer) => customer.id === customerId) ?? (selectedSearchCustomer?.id === customerId ? selectedSearchCustomer : null);

  useEffect(() => {
    const search = customerSearch.trim();
    if (search.length < 3) {
      setCustomerResults(null);
      setCustomerLookupError('');
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCustomerLookupError('');
      try {
        const result = await request<{ contacts: BillingCustomer[]; companies: BillingCustomer[] }>(
          `/customers?q=${encodeURIComponent(search)}`,
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) setCustomerResults(result.data);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setCustomerLookupError(cause instanceof Error ? cause.message : 'Could not search workspace customers.');
        }
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [customerSearch, customerType]);

  function chooseCustomer(customer: BillingCustomer) {
    setCustomerId(customer.id);
    setSelectedSearchCustomer(customer);
    setCustomerSearch(customer.name);
    setCustomerName(customer.name);
    setCustomerEmail(customer.email ?? '');
    setCustomerPhone(customer.phone ?? '');
    setBillingAddress(customer.address ?? '');
  }

  function changeLine(key: string, field: keyof LineDraft, value: string) {
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line;
      if (field === 'productId') {
        const product = products.find((entry) => entry.id === value);
        return product
          ? { ...line, productId: product.id, itemName: product.name, description: product.description ?? '', unit: product.unit, unitPrice: product.sellingPrice, taxRate: product.taxRate, taxProfileIds: product.taxProfileIds, hsnSacCode: product.hsnSacCode ?? '' }
          : { ...line, productId: '', itemName: '', description: '', unit: 'unit', unitPrice: '0', taxRate: settings?.defaultTaxRate ?? '0', taxProfileIds: [], hsnSacCode: '' };
      }
      return { ...line, [field]: value };
    }));
  }

  function toggleTaxProfile(key: string, profileId: string, checked: boolean) {
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line;
      const taxProfileIds = checked
        ? [...new Set([...line.taxProfileIds, profileId])]
        : line.taxProfileIds.filter((id) => id !== profileId);
      return { ...line, taxProfileIds };
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const issueNow = submitter instanceof HTMLButtonElement && submitter.value === 'issue';
    const values = new FormData(form);
    if (customerType !== 'custom' && !customerId) {
      setError('Search for and select a workspace customer before saving.');
      return;
    }
    const body = {
      customerType: customerType.toUpperCase(),
      ...(customerType !== 'custom' ? { customerId } : {}),
      customerName: customerType === 'custom' ? customerName.trim() : selectedCustomer?.name,
      customerEmail: customerType === 'contact' ? selectedCustomer?.email : customerEmail.trim() || null,
      customerPhone: customerType === 'contact' || customerType === 'company' ? selectedCustomer?.phone ?? (customerPhone.trim() || null) : customerPhone.trim() || null,
      billingAddress: billingAddress.trim() || null,
      shippingAddress: String(values.get('shippingAddress') ?? '').trim() || null,
      invoiceDate: String(values.get('invoiceDate') ?? ''),
      dueDate: kind === 'invoice' ? String(values.get('dueDate') ?? '') : undefined,
      validUntil: kind === 'quotation' ? String(values.get('validUntil') ?? '') || null : undefined,
      currency: settings?.currency ?? 'USD',
      discountType,
      discountValue: String(values.get('discountValue') ?? '0'),
      additionalCharges: kind === 'invoice' ? String(values.get('additionalCharges') ?? '0') : '0',
      shippingAmount: kind === 'invoice' ? String(values.get('shippingAmount') ?? '0') : '0',
      roundOff: kind === 'invoice' ? String(values.get('roundOff') ?? '0') : '0',
      purchaseOrderNumber: String(values.get('purchaseOrderNumber') ?? '').trim() || null,
      referenceNumber: String(values.get('referenceNumber') ?? '').trim() || null,
      placeOfSupply: String(values.get('placeOfSupply') ?? '').trim() || null,
      placeOfSupplyCountryCode: String(values.get('placeOfSupplyCountryCode') ?? settings?.countryCode ?? '').trim().toUpperCase() || null,
      recipientTaxRegistrationNumber: String(values.get('recipientTaxRegistrationNumber') ?? '').trim().toUpperCase() || null,
      placeOfSupplyStateCode: String(values.get('placeOfSupplyStateCode') ?? '').trim() || null,
      placeOfSupplyJurisdictionType: String(values.get('placeOfSupplyJurisdictionType') ?? '').trim() || null,
      taxInclusive: String(values.get('taxInclusive') ?? 'false') === 'true',
      notes: String(values.get('notes') ?? '').trim() || null,
      internalNotes: kind === 'invoice' ? String(values.get('internalNotes') ?? '').trim() || null : undefined,
      terms: String(values.get('terms') ?? '').trim() || null,
      items: lines.map((line) => ({
        ...(line.productId ? { productId: line.productId } : {}),
        itemName: line.itemName.trim(),
        description: line.description.trim() || null,
        quantity: line.quantity,
        unit: line.unit.trim() || 'unit',
        unitPrice: line.unitPrice,
        discountType: line.discountType,
        discountValue: line.discountValue,
        taxRate: line.taxRate || '0',
        taxProfileIds: line.taxProfileIds,
        hsnSacCode: line.hsnSacCode.trim() || null,
      })),
    };
    setBusy(true);
    setError('');
    try {
      if (kind === 'invoice' && savedDraftId) {
        await request<BillingInvoice>(`/invoices/${savedDraftId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (issueNow) {
          await request<BillingInvoice>(`/invoices/${savedDraftId}/issue`, { method: 'POST' });
          saved('Invoice issued successfully.');
        } else {
          saved('Invoice draft updated.');
        }
        return;
      }
      const result = await request<BillingInvoice | BillingQuotation>(`/${kind === 'invoice' ? 'invoices' : 'quotations'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (kind === 'invoice' && issueNow) {
        const draft = result.data as BillingInvoice;
        setSavedDraftId(draft.id);
        await request<BillingInvoice>(`/invoices/${draft.id}/issue`, { method: 'POST' });
        saved('Invoice saved and issued.');
      } else {
        saved(kind === 'invoice' ? 'Invoice draft saved.' : 'Quotation draft saved.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this document.');
    } finally {
      setBusy(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + (settings?.defaultDueDays ?? 30) * 86_400_000).toISOString().slice(0, 10);
  return <div className="dialog-backdrop billing-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="record-dialog billing-document-dialog" role="dialog" aria-modal="true" aria-labelledby="billing-document-title">
      <header><div><span className="auth-step">{kind === 'invoice' ? 'BILLING / INVOICE' : 'BILLING / QUOTATION'}</span><h2 id="billing-document-title">{kind === 'invoice' ? 'Create invoice' : 'Create quotation'}</h2><p>Customer details and line items are saved to this workspace only.</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={close}>×</button></header>
      <form ref={formRef} onSubmit={(event) => void submit(event)}>
        <div className="billing-form-grid">
          <label>Customer type<select value={customerType} onChange={(event) => { const next = event.target.value as CustomerType; setCustomerType(next); setCustomerId(''); setCustomerSearch(''); setCustomerResults(null); setSelectedSearchCustomer(null); setCustomerName(''); setCustomerEmail(''); setCustomerPhone(''); setBillingAddress(''); }}><option value="contact">Existing contact</option><option value="company">Existing company</option><option value="custom">One-time customer</option></select></label>
          {customerType !== 'custom'
            ? <>
              <label className="billing-customer-search">Search customers<input role="combobox" aria-autocomplete="list" aria-expanded={!customerId && customerSearch.trim().length >= 3 && customerResults !== null} aria-controls="billing-customer-suggestions" value={customerSearch} onChange={(event) => { setCustomerSearch(event.target.value); setCustomerId(''); setSelectedSearchCustomer(null); setCustomerEmail(''); setCustomerPhone(''); setBillingAddress(''); }} maxLength={120} placeholder="Type at least 3 characters" /></label>
              {!customerId && customerSearch.trim().length >= 3 && customerResults && <div className="billing-customer-suggestions" id="billing-customer-suggestions" role="listbox" aria-label="Workspace customer suggestions">
                {customers.length ? customers.map((customer) => <button key={`${customer.type}-${customer.id}`} type="button" role="option" aria-selected={false} onClick={() => chooseCustomer(customer)}><strong>{customer.name}</strong><span>{customer.email ?? customer.phone ?? customer.company ?? customer.type}</span></button>) : <p>No matching {customerType === 'contact' ? 'contacts' : 'companies'} in this workspace.</p>}
              </div>}
              {selectedCustomer && <p className="billing-selected-customer" role="status">Selected {selectedCustomer.name}{selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''}{selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ''}. Customer details will be added to the document.</p>}
              {customerLookupError && <p className="billing-inline-error" role="alert">{customerLookupError}</p>}
            </>
            : <label>Customer / business name<input name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required maxLength={160} placeholder="Customer name" /></label>}
          {(customerType === 'custom' || customerType === 'company') && <label>Email<input name="customerEmail" type="email" maxLength={254} value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} placeholder="billing@company.com" /></label>}
          {(customerType === 'custom' || customerType === 'company') && <label>Phone<input name="customerPhone" type="tel" maxLength={40} value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="Phone number" /></label>}
          <label>Billing address<textarea name="billingAddress" rows={2} maxLength={2000} value={billingAddress} onChange={(event) => setBillingAddress(event.target.value)} placeholder="Street, city, postal code" /></label>
          <label>Shipping address<textarea name="shippingAddress" rows={2} maxLength={2000} placeholder="Optional" /></label>
          <label>{kind === 'invoice' ? 'Invoice date' : 'Quotation date'}<input name="invoiceDate" type="date" defaultValue={today} required /></label>
          {kind === 'invoice'
            ? <label>Due date<input name="dueDate" type="date" defaultValue={due} required /></label>
            : <label>Valid until<input name="validUntil" type="date" /></label>}
          {kind === 'invoice' && <><label>Purchase order<input name="purchaseOrderNumber" maxLength={80} placeholder="Optional" /></label><label>Place of supply<input name="placeOfSupply" maxLength={120} placeholder="State / region" /></label></>}
          {settings?.taxSystem === 'INDIA_GST' && <>
                <label>Recipient GSTIN<input name="recipientTaxRegistrationNumber" maxLength={32} placeholder="Optional" /></label>
            <label>Place-of-supply GST state code<input name="placeOfSupplyStateCode" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} required placeholder="e.g. 27" /></label>
            <label>Place-of-supply jurisdiction<select name="placeOfSupplyJurisdictionType" defaultValue={settings.registrationJurisdictionType.toLowerCase()}><option value="state">State</option><option value="union_territory">Union territory</option></select></label>
          </>}
          <label>Tax jurisdiction country code<input name="placeOfSupplyCountryCode" defaultValue={settings?.countryCode ?? ''} inputMode="text" pattern="[A-Za-z]{2}" maxLength={2} required /></label>
          <label>Reference<input name="referenceNumber" maxLength={80} placeholder="Optional reference" /></label>
          <label>Price treatment<select name="taxInclusive" defaultValue="false"><option value="false">Add tax to entered prices</option><option value="true">Entered prices include tax</option></select></label>
        </div>
        <LineItemsEditor
          lines={lines}
          products={products}
          taxProfiles={taxProfiles}
          change={changeLine}
          toggleTaxProfile={toggleTaxProfile}
          add={() => setLines((current) => [...current, emptyLine()])}
          remove={(key) => setLines((current) => current.length > 1 ? current.filter((line) => line.key !== key) : current)}
        />
        <div className="billing-form-grid billing-form-adjustments">
          <label>Invoice discount type<select value={discountType} onChange={(event) => setDiscountType(event.target.value as 'FIXED' | 'PERCENTAGE')}><option value="FIXED">Fixed amount</option><option value="PERCENTAGE">Percentage</option></select></label>
          <label>Invoice discount<input name="discountValue" type="number" min="0" step="0.0001" defaultValue="0" /></label>
          {kind === 'invoice' && <><label>Additional charges<input name="additionalCharges" type="number" min="0" step="0.0001" defaultValue="0" /></label><label>Shipping<input name="shippingAmount" type="number" min="0" step="0.0001" defaultValue="0" /></label><label>Round-off<input name="roundOff" type="number" step="0.0001" defaultValue="0" /></label></>}
          <label>Customer notes<textarea name="notes" rows={2} maxLength={4000} placeholder="Visible to the customer" /></label>
          {kind === 'invoice' && <label>Internal notes<textarea name="internalNotes" rows={2} maxLength={4000} placeholder="Never shown on printed invoice" /></label>}
          <label>Terms and conditions<textarea name="terms" rows={2} maxLength={6000} defaultValue={settings?.defaultTerms ?? ''} /></label>
        </div>
        <p className="billing-currency-note">Amounts are calculated securely using {settings?.currency ?? 'USD'} precision; the server is the source of truth.</p>
        {error && <p className="billing-inline-error" role="alert">{error}</p>}
        <footer>
          <button className="button button-secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className="button button-primary" type="submit" name="action" value="draft" disabled={busy}>{busy ? 'Saving…' : savedDraftId ? 'Save draft changes' : 'Save draft'}</button>
          {kind === 'invoice' && <button className="button button-primary billing-issue-button" type="submit" name="action" value="issue" disabled={busy}>{busy ? 'Working…' : savedDraftId ? 'Retry issue' : 'Save & issue'}</button>}
        </footer>
      </form>
    </section>
  </div>;
}

function PaymentDialog({ invoice, close, saved }: { invoice: BillingInvoice; close: () => void; saved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('UPI');
  const idempotencyKey = useRef('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    setBusy(true);
    setError('');
    try {
      await request(`/invoices/${invoice.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current },
        body: JSON.stringify({
          amount: String(values.get('amount') ?? ''),
          method,
          methodLabel: method === 'CUSTOM' ? String(values.get('methodLabel') ?? '').trim() : null,
          paymentDate: new Date(String(values.get('paymentDate') ?? '')).toISOString(),
          transactionReference: String(values.get('transactionReference') ?? '').trim() || null,
          notes: String(values.get('notes') ?? '').trim() || null,
        }),
      });
      saved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record this payment.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="dialog-backdrop billing-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="record-dialog billing-small-dialog" role="dialog" aria-modal="true" aria-labelledby="billing-payment-title">
      <header><div><span className="auth-step">RECEIPT IS CREATED AUTOMATICALLY</span><h2 id="billing-payment-title">Record a payment</h2><p>{invoice.invoiceNumber ?? 'Invoice'} · Balance {money(invoice.balanceDue, invoice.currency)}</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={close}>×</button></header>
      <form onSubmit={(event) => void submit(event)} onChange={() => { if (!busy) idempotencyKey.current = ''; }}>
        <div className="billing-form-grid">
          <label>Amount received<input name="amount" type="number" min="0.0001" max={invoice.balanceDue} step="0.0001" required /></label>
          <label>Payment method<select name="method" value={method} onChange={(event) => setMethod(event.target.value)}><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CREDIT_CARD">Credit card</option><option value="DEBIT_CARD">Debit card</option><option value="CHEQUE">Cheque</option><option value="PAYMENT_GATEWAY">Payment gateway</option><option value="OTHER">Other</option><option value="CUSTOM">Other (enter details)</option></select></label>
          {method === 'CUSTOM' && <><label className="billing-full-field">Payment method name<input autoFocus name="methodLabel" maxLength={80} required placeholder="e.g. Wire transfer" /></label><small className="billing-custom-method-help billing-full-field">This name is saved with the payment and shown on the receipt.</small></>}
          <label>Payment date<input name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
          <label>Transaction reference<input name="transactionReference" maxLength={120} placeholder="Optional" /></label>
          <label>Notes<textarea name="notes" rows={2} maxLength={2000} /></label>
        </div>
        {error && <p className="billing-inline-error" role="alert">{error}</p>}
        <footer><button className="button button-secondary" type="button" disabled={busy} onClick={close}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Recording…' : 'Record payment & receipt'}</button></footer>
      </form>
    </section>
  </div>;
}

function InlinePaymentForm({ invoice, close, saved }: { invoice: BillingInvoice; close: () => void; saved: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('UPI');
  const idempotencyKey = useRef('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    setBusy(true);
    setError('');
    try {
      await request(`/invoices/${invoice.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current },
        body: JSON.stringify({
          amount: String(values.get('amount') ?? ''),
          method,
          methodLabel: method === 'CUSTOM' ? String(values.get('methodLabel') ?? '').trim() : null,
          paymentDate: new Date(String(values.get('paymentDate') ?? '')).toISOString(),
          transactionReference: String(values.get('transactionReference') ?? '').trim() || null,
          notes: String(values.get('notes') ?? '').trim() || null,
        }),
      });
      await saved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record this payment.');
    } finally { setBusy(false); }
  }
  return <form className="billing-inline-payment-form" onSubmit={(event) => void submit(event)} onChange={() => { if (!busy) idempotencyKey.current = ''; }}>
    <div className="billing-form-grid">
      <label>Amount received<input name="amount" type="number" min="0.0001" max={invoice.balanceDue} step="0.0001" required /></label>
      <label>Payment method<select name="method" value={method} onChange={(event) => setMethod(event.target.value)}><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CREDIT_CARD">Credit card</option><option value="DEBIT_CARD">Debit card</option><option value="CHEQUE">Cheque</option><option value="PAYMENT_GATEWAY">Payment gateway</option><option value="OTHER">Other</option><option value="CUSTOM">Other (enter details)</option></select></label>
      {method === 'CUSTOM' && <><label className="billing-full-field">Payment method name<input autoFocus name="methodLabel" maxLength={80} required placeholder="e.g. Wire transfer" /></label><small className="billing-custom-method-help billing-full-field">This name is saved with the payment and shown on the receipt.</small></>}
      <label>Payment date<input name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
      <label>Transaction reference<input name="transactionReference" maxLength={120} placeholder="Optional" /></label>
      <label>Notes<textarea name="notes" rows={2} maxLength={2000} /></label>
    </div>
    {error && <p className="billing-inline-error" role="alert">{error}</p>}
    <footer><button className="button button-secondary" type="button" disabled={busy} onClick={close}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Recording…' : 'Record payment & receipt'}</button></footer>
  </form>;
}

function ProductDialog({ taxProfiles, close, saved }: { taxProfiles: BillingTaxProfile[]; close: () => void; saved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await request('/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: String(values.get('name') ?? '').trim(),
          sku: String(values.get('sku') ?? '').trim(),
          description: String(values.get('description') ?? '').trim() || null,
          category: String(values.get('category') ?? '').trim() || null,
          unit: String(values.get('unit') ?? 'unit').trim() || 'unit',
          sellingPrice: String(values.get('sellingPrice') ?? ''),
          purchasePrice: String(values.get('purchasePrice') ?? '') || null,
          taxRate: String(values.get('taxRate') ?? '0'),
          taxProfileIds: values.getAll('taxProfileIds').map(String),
          hsnSacCode: String(values.get('hsnSacCode') ?? '').trim() || null,
        }),
      });
      saved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this product.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="dialog-backdrop billing-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="record-dialog billing-small-dialog" role="dialog" aria-modal="true" aria-labelledby="billing-product-title">
      <header><div><span className="auth-step">PRODUCT CATALOGUE</span><h2 id="billing-product-title">Add product or service</h2><p>Product records are private to the active workspace.</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={close}>×</button></header>
      <form onSubmit={(event) => void submit(event)}>
        <div className="billing-form-grid">
          <label>Name<input name="name" required maxLength={160} autoFocus /></label>
          <label>SKU / code<input name="sku" required maxLength={64} /></label>
          <label>Selling price<input name="sellingPrice" type="number" min="0" step="0.0001" required /></label>
          <label>Purchase price<input name="purchasePrice" type="number" min="0" step="0.0001" /></label>
          <label>Tax rate %<input name="taxRate" type="number" min="0" max="100" step="0.0001" defaultValue="0" /></label>
          <fieldset className="billing-tax-profile-list">
            <legend>Tax profiles</legend>
            {taxProfiles.filter((profile) => profile.isActive).length
              ? taxProfiles.filter((profile) => profile.isActive).map((profile) => <label key={profile.id}>
                <input type="checkbox" name="taxProfileIds" value={profile.id} />
                <span>{profile.name} · {profile.rate}% ({profile.category.replace('_', ' ')})</span>
              </label>)
              : <small>Create tax profiles in the Tax profiles section to apply them to products.</small>}
          </fieldset>
          <label>Unit<input name="unit" maxLength={24} defaultValue="unit" /></label>
          <label>Category<input name="category" maxLength={120} /></label>
          <label>HSN / SAC<input name="hsnSacCode" maxLength={32} /></label>
          <label className="billing-full-field">Description<textarea name="description" rows={2} maxLength={4000} /></label>
        </div>
        {error && <p className="billing-inline-error" role="alert">{error}</p>}
        <footer><button className="button button-secondary" type="button" disabled={busy} onClick={close}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button></footer>
      </form>
    </section>
  </div>;
}

function SettingsForm({ settings, workspaceLogoData, saved }: {
  settings: BillingSettings;
  workspaceLogoData: string | null;
  saved: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invoiceTemplate, setInvoiceTemplate] = useState(settings.invoiceTemplate ?? 'classic');
  const [previewKind, setPreviewKind] = useState<'invoice' | 'quotation'>('invoice');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await request('/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: String(values.get('businessName') ?? '').trim() || null,
          businessEmail: String(values.get('businessEmail') ?? '').trim() || null,
          businessPhone: String(values.get('businessPhone') ?? '').trim() || null,
          businessAddress: String(values.get('businessAddress') ?? '').trim() || null,
          gstin: String(values.get('gstin') ?? '').trim() || null,
          registrationStateCode: String(values.get('registrationStateCode') ?? '').trim() || null,
          currency: String(values.get('currency') ?? settings.currency).toUpperCase(),
          currencyPrecision: Number(values.get('currencyPrecision') ?? settings.currencyPrecision),
          countryCode: String(values.get('countryCode') ?? settings.countryCode).toUpperCase(),
          taxSystem: String(values.get('taxSystem') ?? settings.taxSystem),
          registrationJurisdictionType: String(values.get('registrationJurisdictionType') ?? settings.registrationJurisdictionType),
          invoicePrefix: String(values.get('invoicePrefix') ?? '').trim(),
          quotePrefix: String(values.get('quotePrefix') ?? '').trim(),
          receiptPrefix: String(values.get('receiptPrefix') ?? '').trim(),
          defaultDueDays: Number(values.get('defaultDueDays') ?? 30),
          defaultTaxRate: String(values.get('defaultTaxRate') ?? '0'),
          defaultTerms: String(values.get('defaultTerms') ?? '').trim() || null,
          invoiceTemplate: String(values.get('invoiceTemplate') ?? 'classic'),
        }),
      });
      saved('Billing settings saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save billing settings.');
    } finally {
      setBusy(false);
    }
  }
  const templatePreviewInvoice: BillingInvoice = {
    id: 'template-preview',
    invoiceNumber: 'INV-0001',
    customerType: 'custom',
    customerName: 'Sample customer',
    customerEmail: 'customer@example.com',
    customerPhone: null,
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
    currency: settings.currency,
    status: 'draft',
    paymentStatus: 'unpaid',
    isOverdue: false,
    subtotal: '100.0000',
    discountAmount: '0.0000',
    taxAmount: '18.0000',
    withholdingAmount: '0.0000',
    additionalCharges: '0.0000',
    shippingAmount: '0.0000',
    roundOff: '0.0000',
    grandTotal: '118.0000',
    amountPaid: '0.0000',
    balanceDue: '118.0000',
    createdAt: new Date().toISOString(),
    taxInclusive: false,
    taxBreakdown: [],
    items: [{
      id: 'template-preview-line',
      itemName: 'Professional service',
      description: 'Sample invoice item',
      sku: null,
      hsnSacCode: null,
      quantity: '1.0000',
      unit: 'unit',
      unitPrice: '100.0000',
      discountAmount: '0.0000',
      discountType: 'fixed',
      discountValue: '0.0000',
      taxRate: '18.0000',
      taxProfileIds: [],
      taxBreakdown: [{ profileId: null, name: 'VAT', category: 'vat', component: null, rate: '18.0000', amount: '18.0000' }],
      taxAmount: '18.0000',
      withholdingAmount: '0.0000',
      lineTotal: '118.0000',
    }],
  };
  return <form className="billing-settings-form panel" onSubmit={(event) => void submit(event)}>
    <div className="billing-section-heading"><div><span className="auth-step">WORKSPACE CONFIGURATION</span><h2>Billing settings</h2><p>Invoice numbering, business details, currency, and tax defaults.</p></div></div>
    <div className="billing-form-grid">
      <label>Business name<input name="businessName" defaultValue={settings.businessName ?? ''} maxLength={160} /></label>
      <label>Business email<input name="businessEmail" type="email" defaultValue={settings.businessEmail ?? ''} maxLength={254} /></label>
      <label>Business phone<input name="businessPhone" defaultValue={settings.businessPhone ?? ''} maxLength={40} /></label>
      <label>Country code<input name="countryCode" defaultValue={settings.countryCode} maxLength={2} minLength={2} /></label>
      <label>Currency<input name="currency" defaultValue={settings.currency} maxLength={3} minLength={3} /></label>
      <label>Currency precision<select name="currencyPrecision" defaultValue={settings.currencyPrecision}><option value="0">0 decimals</option><option value="2">2 decimals</option><option value="3">3 decimals</option><option value="4">4 decimals</option></select></label>
      <label className="billing-tax-system-label"><span>Tax calculation system <InfoPopover title="Tax calculation system" interactive>
        This selects how taxes are calculated, not which individual taxes apply. Use Generic tax for VAT, sales tax, and other country-specific profiles. India GST calculates CGST with SGST/UTGST for intra-state supplies or IGST for inter-state supplies.
        Manage reusable rates in the Tax profiles section.
      </InfoPopover></span>
        <select name="taxSystem" defaultValue={settings.taxSystem}><option value="GENERIC">Generic tax</option><option value="INDIA_GST">India GST</option></select>
      </label>
      <label>Default tax rate %<input name="defaultTaxRate" type="number" min="0" max="100" step="0.0001" defaultValue={settings.defaultTaxRate} /></label>
      <label>GSTIN<input name="gstin" defaultValue={settings.gstin ?? ''} maxLength={32} /></label>
      <label>Registration GST state code<input name="registrationStateCode" defaultValue={settings.registrationStateCode ?? ''} inputMode="numeric" pattern="[0-9]{2}" maxLength={2} /></label>
      <label>Registration jurisdiction<select name="registrationJurisdictionType" defaultValue={settings.registrationJurisdictionType}><option value="STATE">State</option><option value="UNION_TERRITORY">Union territory</option></select></label>
      <label>Default due days<input name="defaultDueDays" type="number" min="0" max="365" defaultValue={settings.defaultDueDays} /></label>
      <fieldset className="billing-template-picker billing-full-field">
        <legend>Invoice template</legend>
        <p>Choose the layout used for invoices in this workspace.</p>
        <div className="billing-template-options">
          {invoiceTemplateOptions.map((option) => (
            <label className={`billing-template-option${invoiceTemplate === option.value ? ' selected' : ''}`} key={option.value}>
              <input
                type="radio"
                name="invoiceTemplate"
                value={option.value}
                aria-label={`${option.title} invoice template`}
                checked={invoiceTemplate === option.value}
                onChange={() => setInvoiceTemplate(option.value)}
              />
              <span className="billing-template-option-content">
                <InvoiceTemplateThumbnail template={option.value} title={option.title} />
                <span className="billing-template-option-copy">
                  <strong>{option.title}</strong>
                  <small>{option.description}</small>
                </span>
              </span>
            </label>
          ))}
        </div>
        <div className="billing-template-live-preview" aria-label={`Live ${previewKind} template preview`}>
          <div className="billing-row-actions" role="group" aria-label="Preview document type">
            <button type="button" aria-pressed={previewKind === 'invoice'} onClick={() => setPreviewKind('invoice')}>Invoice preview</button>
            <button type="button" aria-pressed={previewKind === 'quotation'} onClick={() => setPreviewKind('quotation')}>Quotation preview</button>
          </div>
          <InvoicePreview
            invoice={previewKind === 'invoice'
              ? templatePreviewInvoice
              : { ...templatePreviewInvoice, invoiceNumber: 'QUO-0001' }}
            settings={{ ...settings, invoiceTemplate }}
            workspaceLogoData={workspaceLogoData}
            documentKind={previewKind}
          />
        </div>
      </fieldset>
      <label>Invoice prefix<input name="invoicePrefix" defaultValue={settings.invoicePrefix} maxLength={12} required /></label>
      <label>Quotation prefix<input name="quotePrefix" defaultValue={settings.quotePrefix} maxLength={12} required /></label>
      <label>Receipt prefix<input name="receiptPrefix" defaultValue={settings.receiptPrefix} maxLength={12} required /></label>
      <label className="billing-full-field">Registered address<textarea name="businessAddress" rows={2} defaultValue={settings.businessAddress ?? ''} maxLength={4000} /></label>
      <label className="billing-full-field">Default payment terms<textarea name="defaultTerms" rows={3} defaultValue={settings.defaultTerms ?? ''} maxLength={6000} /></label>
    </div>
    {error && <p className="billing-inline-error" role="alert">{error}</p>}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save billing settings'}</button>
  </form>;
}

function TaxProfilesForm({ taxProfiles, saved }: { taxProfiles: BillingTaxProfile[]; saved: (message: string) => void }) {
  const [selectedTaxProfileId, setSelectedTaxProfileId] = useState('');
  const [profileName, setProfileName] = useState('');
  const [profileCategory, setProfileCategory] = useState<BillingTaxCategory>('vat');
  const [profileCountryCode, setProfileCountryCode] = useState('');
  const [profileRate, setProfileRate] = useState('0');
  const [profileEffectiveFrom, setProfileEffectiveFrom] = useState('');
  const [profileEffectiveUntil, setProfileEffectiveUntil] = useState('');
  const [profileIsActive, setProfileIsActive] = useState(true);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const selectedTaxProfile = taxProfiles.find((profile) => profile.id === selectedTaxProfileId) ?? null;

  useEffect(() => {
    setProfileName(selectedTaxProfile?.name ?? '');
    setProfileCategory(selectedTaxProfile?.category ?? 'vat');
    setProfileCountryCode(selectedTaxProfile?.countryCode ?? '');
    setProfileRate(selectedTaxProfile?.rate ?? '0');
    setProfileEffectiveFrom(selectedTaxProfile?.effectiveFrom ?? '');
    setProfileEffectiveUntil(selectedTaxProfile?.effectiveUntil ?? '');
    setProfileIsActive(selectedTaxProfile?.isActive ?? true);
  }, [selectedTaxProfile]);

  async function saveTaxProfile() {
    setProfileBusy(true);
    setProfileError('');
    try {
      const body = {
        name: profileName.trim(),
        category: profileCategory,
        countryCode: profileCountryCode.trim().toUpperCase() || null,
        rate: profileRate,
        effectiveFrom: profileEffectiveFrom || null,
        effectiveUntil: profileEffectiveUntil || null,
        isActive: profileIsActive,
      };
      const path = selectedTaxProfileId ? `/tax-profiles/${selectedTaxProfileId}` : '/tax-profiles';
      const result = await request<BillingTaxProfile>(path, {
        method: selectedTaxProfileId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setSelectedTaxProfileId(result.data.id);
      saved('Tax profile saved.');
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : 'Could not save this tax profile.');
    } finally {
      setProfileBusy(false);
    }
  }

  return <section className="billing-settings-form billing-tax-profiles-page panel" aria-labelledby="billing-tax-profiles-title">
    <div className="billing-section-heading"><div><span className="auth-step">WORKSPACE-WIDE TAX CATALOGUE</span><div className="billing-tax-profile-heading"><h2 id="billing-tax-profiles-title">Workspace tax profiles</h2><InfoPopover title="Workspace tax profiles">
      Save reusable VAT, GST, sales tax, cess, surcharge, excise, duty, withholding, or custom rates for this workspace. Set an optional two-letter country code and effective dates, then select the applicable profiles on products or invoice items. For India GST, select a GST profile; CGST/SGST/UTGST or IGST is calculated automatically from the registration and place-of-supply state codes. Profiles are isolated to this workspace.
    </InfoPopover></div><p>Manage reusable tax rates separately from invoice and business settings.</p></div></div>
    <div className="billing-tax-profile-editor">
      <div className="billing-form-grid">
        <label>Tax profile<select value={selectedTaxProfileId} onChange={(event) => setSelectedTaxProfileId(event.target.value)}>
          <option value="">Create new profile</option>
          {taxProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}{profile.isActive ? '' : ' (inactive)'}</option>)}
        </select></label>
        <label>Profile name<input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={120} /></label>
        <label>Tax category<select value={profileCategory} onChange={(event) => setProfileCategory(event.target.value as BillingTaxCategory)}>
          <option value="vat">VAT</option><option value="gst">GST</option><option value="sales_tax">Sales tax</option>
          <option value="cess">Cess</option><option value="surcharge">Surcharge</option><option value="excise">Excise</option>
          <option value="duty">Duty</option><option value="withholding">Withholding / retention</option><option value="custom">Custom</option>
        </select></label>
        <label>Country code (ISO-2)<input value={profileCountryCode} onChange={(event) => setProfileCountryCode(event.target.value.toUpperCase())} maxLength={2} placeholder="Blank = any country" /></label>
        <label>Rate %<input type="number" value={profileRate} onChange={(event) => setProfileRate(event.target.value)} min="0" max="100" step="0.0001" /></label>
        <label>Effective from<input type="date" value={profileEffectiveFrom} onChange={(event) => setProfileEffectiveFrom(event.target.value)} /></label>
        <label>Effective until<input type="date" value={profileEffectiveUntil} onChange={(event) => setProfileEffectiveUntil(event.target.value)} /></label>
        <label className="billing-tax-profile-active"><input type="checkbox" checked={profileIsActive} onChange={(event) => setProfileIsActive(event.target.checked)} /> Active for new documents</label>
      </div>
      {profileError && <p className="billing-inline-error" role="alert">{profileError}</p>}
      <button className="button button-secondary" type="button" disabled={profileBusy} onClick={() => void saveTaxProfile()}>{profileBusy ? 'Saving tax profile…' : selectedTaxProfile ? 'Save tax profile' : 'Add tax profile'}</button>
    </div>
    <p className="billing-settings-note">Tax is calculated from active workspace profiles saved on products or invoice lines. The CRM does not determine legal taxability, file returns, or automatically update tax rates.</p>
  </section>;
}

function InvoiceTemplateThumbnail({ template, title }: { template: BillingSettings['invoiceTemplate']; title: string }) {
  return <svg className={`billing-template-thumbnail billing-template-thumbnail-${template}`} viewBox="0 0 180 140" role="img" aria-label={`${title} invoice template preview`}>
    <rect className="invoice-thumb-paper" x="1" y="1" width="178" height="138" rx="3" />
    <path className="invoice-thumb-background-wave" d="M1 1h178v38c-30-18-48 12-82 1C63 28 33 53 1 36z" />
    <circle className="invoice-thumb-background-orb" cx="151" cy="21" r="25" />
    <rect className="invoice-thumb-accent-band" x="1" y="1" width="178" height="7" />
    <rect className="invoice-thumb-logo" x="12" y="17" width="36" height="9" rx="2" />
    <rect className="invoice-thumb-line" x="12" y="31" width="55" height="3" rx="1.5" />
    <text className="invoice-thumb-title" x="166" y="26" textAnchor="end">INVOICE</text>
    <rect className="invoice-thumb-line" x="12" y="43" width="156" height="1" />
    <rect className="invoice-thumb-line" x="12" y="52" width="42" height="3" rx="1.5" />
    <rect className="invoice-thumb-line" x="12" y="59" width="64" height="3" rx="1.5" />
    <rect className="invoice-thumb-table-head" x="12" y="71" width="156" height="14" rx="1.5" />
    <rect className="invoice-thumb-line" x="12" y="92" width="156" height="1" />
    <rect className="invoice-thumb-line" x="12" y="103" width="156" height="1" />
    <rect className="invoice-thumb-line" x="12" y="114" width="156" height="1" />
    <rect className="invoice-thumb-total" x="124" y="126" width="44" height="5" rx="2" />
  </svg>;
}

function InvoicePreview({ invoice, settings, workspaceLogoData, documentKind = 'invoice' }: {
  invoice: BillingInvoice;
  settings: BillingSettings | null;
  workspaceLogoData: string | null;
  documentKind?: 'invoice' | 'quotation';
}) {
  const currency = invoice.currency || settings?.currency || 'USD';
  const invoiceTemplate = resolveInvoiceTemplate(settings?.invoiceTemplate);
  const branding = resolveInvoiceBranding(settings, workspaceLogoData);
  return <article className={`billing-invoice-preview billing-invoice-template-${invoiceTemplate}`} aria-label={`${documentKind === 'invoice' ? 'Invoice' : 'Quotation'} preview`}>
    <header className="billing-invoice-preview-header">
      <div className="billing-invoice-preview-business">{branding.logoSrc
        ? <img src={branding.logoSrc} alt="Workspace logo" />
        : <div className="billing-invoice-preview-logo-placeholder"><Link href="/settings#workspace-logo-heading">Upload workspace logo</Link></div>}
        <div>{branding.businessName && <strong>{branding.businessName}</strong>}
        {settings?.businessAddress && <p>{settings.businessAddress}</p>}
        {settings?.businessEmail && <p>{settings.businessEmail}</p>}
        {settings?.businessPhone && <p>{settings.businessPhone}</p>}
        {settings?.gstin && <p>GSTIN: {settings.gstin}</p>}
      </div></div>
      <div className="billing-invoice-preview-meta"><span>{documentKind === 'invoice' ? 'INVOICE' : 'QUOTATION'}</span><strong>{invoice.invoiceNumber ?? (documentKind === 'invoice' ? 'Draft invoice' : 'Draft quotation')}</strong>
        <p>{documentKind === 'invoice' ? 'Issued' : 'Created'} {dateLabel(invoice.invoiceDate)}</p>
        <p>{documentKind === 'invoice' ? 'Due' : 'Valid until'} {dateLabel(invoice.dueDate)}</p>
        {documentKind === 'invoice' && invoice.purchaseOrderNumber && <p>PO {invoice.purchaseOrderNumber}</p>}
      </div>
    </header>
    <section className="billing-invoice-preview-customer"><span>Bill to</span><strong>{invoice.customerName}</strong>
      {invoice.customerEmail && <p>{invoice.customerEmail}</p>}
      {invoice.customerPhone && <p>{invoice.customerPhone}</p>}
      {invoice.recipientTaxRegistrationNumber && <p>GSTIN: {invoice.recipientTaxRegistrationNumber}</p>}
      {invoice.billingAddress && <p>{invoice.billingAddress}</p>}
    </section>
    {invoice.shippingAddress && <section className="billing-invoice-preview-customer"><span>Ship to</span><p>{invoice.shippingAddress}</p></section>}
    <div className="table-scroll"><table className="billing-invoice-preview-table"><thead><tr><th>ITEM</th><th>QUANTITY</th><th>UNIT PRICE</th><th>DISCOUNT</th><th>TAX</th><th>TOTAL</th></tr></thead><tbody>
      {invoice.items?.map((item) => <tr key={item.id}><td><strong>{item.itemName}</strong>{item.description && <small>{item.description}</small>}{item.hsnSacCode && <small>HSN/SAC {item.hsnSacCode}</small>}</td><td>{item.quantity} {item.unit}</td><td>{money(item.unitPrice, currency, settings?.currencyPrecision)}</td><td>{money(item.discountAmount, currency, settings?.currencyPrecision)}</td><td>{item.taxRate}%{item.taxBreakdown?.map((entry, index) => <small key={`${entry.profileId ?? entry.name}-${index}`}>{entry.component ?? entry.name} {entry.rate}% · {money(entry.amount, currency, settings?.currencyPrecision)}</small>)}</td><td>{money(item.lineTotal, currency, settings?.currencyPrecision)}</td></tr>)}
    </tbody></table></div>
    <dl className="billing-invoice-preview-totals">
      <div><dt>Subtotal</dt><dd>{money(invoice.subtotal, currency, settings?.currencyPrecision)}</dd></div>
      <div><dt>Discount</dt><dd>−{money(invoice.discountAmount, currency, settings?.currencyPrecision)}</dd></div>
      <div><dt>{invoice.taxInclusive ? 'Tax included' : 'Tax'}</dt><dd>{money(invoice.taxAmount, currency, settings?.currencyPrecision)}</dd></div>
      {Number(invoice.withholdingAmount) !== 0 && <div><dt>Withholding / retention</dt><dd>−{money(invoice.withholdingAmount, currency, settings?.currencyPrecision)}</dd></div>}
      {Number(invoice.additionalCharges) !== 0 && <div><dt>Additional charges</dt><dd>{money(invoice.additionalCharges, currency, settings?.currencyPrecision)}</dd></div>}
      {Number(invoice.shippingAmount) !== 0 && <div><dt>Shipping</dt><dd>{money(invoice.shippingAmount, currency, settings?.currencyPrecision)}</dd></div>}
      {Number(invoice.roundOff) !== 0 && <div><dt>Round-off</dt><dd>{money(invoice.roundOff, currency, settings?.currencyPrecision)}</dd></div>}
      <div className="billing-invoice-preview-grand"><dt>Total</dt><dd>{money(invoice.grandTotal, currency, settings?.currencyPrecision)}</dd></div>
      {documentKind === 'invoice' && <><div><dt>Received</dt><dd>{money(invoice.amountPaid, currency, settings?.currencyPrecision)}</dd></div>
      <div><dt>Balance due</dt><dd>{money(invoice.balanceDue, currency, settings?.currencyPrecision)}</dd></div></>}
    </dl>
    {invoice.notes && <section className="billing-invoice-preview-notes"><strong>Notes</strong><p>{invoice.notes}</p></section>}
    {(invoice.terms || settings?.defaultTerms) && <section className="billing-invoice-preview-notes"><strong>Terms and conditions</strong><p>{invoice.terms || settings?.defaultTerms}</p></section>}
    <p className="billing-invoice-preview-thanks">Thank you for your business.</p>
  </article>;
}

function InvoiceDetails({ invoice, settings, workspaceLogoData, canManagePayments, close, refresh, initialPreview = false }: {
  invoice: BillingInvoice;
  settings: BillingSettings | null;
  workspaceLogoData: string | null;
  canManagePayments: boolean;
  close: () => void;
  refresh: () => void;
  initialPreview?: boolean;
}) {
  const [current, setCurrent] = useState(invoice);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(initialPreview);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  useEffect(() => {
    let active = true;
    void request<BillingInvoice>(`/invoices/${invoice.id}`)
      .then((response) => { if (active) setCurrent(response.data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load invoice details.'); });
    return () => { active = false; };
  }, [invoice.id]);
  async function action(path: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      await request(path, { method: 'POST', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
      refresh();
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update this invoice.');
    } finally { setBusy(false); }
  }
  async function paymentSaved() {
    setShowPaymentForm(false);
    setError('');
    refresh();
    try {
      const result = await request<BillingInvoice>(`/invoices/${invoice.id}`);
      setCurrent(result.data);
    } catch {
      setError('Payment was recorded, but the updated invoice could not be loaded. Close and reopen this invoice to refresh it.');
    }
  }
  const canCancel = current.status === 'draft' || (current.status === 'issued' && Number(current.amountPaid) === 0);
  return <div className="dialog-backdrop billing-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="record-dialog billing-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="billing-detail-title">
      <header><div><span className="auth-step">{current.status.toUpperCase()} INVOICE</span><h2 id="billing-detail-title">{current.invoiceNumber ?? 'Draft invoice'}</h2><p>{current.customerName} · Due {dateLabel(current.dueDate)}</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={close}>×</button></header>
      <div className="billing-detail-content">
        {showPreview ? <InvoicePreview invoice={current} settings={settings} workspaceLogoData={workspaceLogoData} /> : <>
          <div className="billing-detail-stats"><div><span>Invoice total</span><strong>{money(current.grandTotal, current.currency, settings?.currencyPrecision)}</strong></div><div><span>Received</span><strong>{money(current.amountPaid, current.currency, settings?.currencyPrecision)}</strong></div><div><span>Balance due</span><strong>{money(current.balanceDue, current.currency, settings?.currencyPrecision)}</strong></div></div>
          <div className="table-scroll"><table className="billing-table"><thead><tr><th>ITEM</th><th>QTY</th><th>UNIT PRICE</th><th>DISCOUNT</th><th>TAX</th><th>TOTAL</th></tr></thead><tbody>{current.items?.map((item) => <tr key={item.id}><td><strong>{item.itemName}</strong>{item.description && <small>{item.description}</small>}</td><td>{item.quantity} {item.unit}</td><td>{money(item.unitPrice, current.currency, settings?.currencyPrecision)}</td><td>{money(item.discountAmount, current.currency, settings?.currencyPrecision)}</td><td>{item.taxRate}%</td><td>{money(item.lineTotal, current.currency, settings?.currencyPrecision)}</td></tr>)}</tbody></table></div>
          {canManagePayments && current.payments?.length ? <div className="billing-payment-history"><strong>Payment history</strong>{current.payments.map((payment) => <div key={payment.id}><span>{payment.paymentNumber} · {payment.methodLabel || payment.method.replace('_', ' ')} · {dateLabel(payment.paymentDate)}</span><b>{money(payment.amount, current.currency, settings?.currencyPrecision)} {payment.receipt && <small>Receipt {payment.receipt.receiptNumber}</small>}</b></div>)}</div> : null}
        </>}
        {canManagePayments && !showPreview && showPaymentForm && current.status === 'issued' && Number(current.balanceDue) > 0 && <section className="billing-inline-payment" aria-label="Record invoice payment">
          <div><span className="auth-step">RECEIPT IS CREATED AUTOMATICALLY</span><h3>Record a payment</h3><p>{current.invoiceNumber ?? 'Invoice'} · Balance {money(current.balanceDue, current.currency, settings?.currencyPrecision)}</p></div>
          <InlinePaymentForm invoice={current} close={() => setShowPaymentForm(false)} saved={paymentSaved} />
        </section>}
        {error && <p className="billing-inline-error" role="alert">{error}</p>}
      </div>
      <footer>
        <button className="button button-secondary" type="button" onClick={() => setShowPreview((visible) => !visible)}>{showPreview ? 'Back to details' : 'Preview invoice'}</button>
        {canManagePayments && current.status === 'issued' && Number(current.balanceDue) > 0 && <button className="button button-primary" type="button" aria-expanded={showPaymentForm} onClick={() => { setShowPreview(false); setShowPaymentForm((visible) => !visible); }}>{showPaymentForm ? 'Hide payment form' : 'Add payment'}</button>}
        <button className="button button-secondary" type="button" onClick={() => printInvoice(current, settings, workspaceLogoData)}>Print / save PDF</button>
        {current.customerEmail && <a className="button button-secondary" href={`mailto:${encodeURIComponent(current.customerEmail)}?subject=${encodeURIComponent(`Invoice ${current.invoiceNumber ?? ''}`)}`}>Email</a>}
        {current.status === 'draft' && <button className="button button-primary" type="button" disabled={busy} onClick={() => void action(`/invoices/${current.id}/issue`)}>Issue invoice</button>}
        {current.status === 'issued' && Number(current.balanceDue) > 0 && <button className="button button-primary" type="button" disabled={busy} onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Invoice ${current.invoiceNumber} for ${money(current.balanceDue, current.currency)} is due. Please contact us for payment details.`)}`, '_blank', 'noopener,noreferrer')}>Share on WhatsApp</button>}
        {canCancel && <button className="button button-danger" type="button" disabled={busy} onClick={() => { if (window.confirm(`Cancel ${current.invoiceNumber ?? 'this draft'}?`)) void action(`/invoices/${current.id}/cancel`, { reason: 'Cancelled by workspace user' }); }}>Cancel invoice</button>}
        <button className="button button-secondary" type="button" onClick={close}>Close</button>
      </footer>
    </section>
  </div>;
}

export default function BillingManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const [tab, setTab] = useState<BillingTab>('overview');
  const [dashboard, setDashboard] = useState<BillingDashboard | null>(null);
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [workspaceLogoData, setWorkspaceLogoData] = useState<string | null>(null);
  const [products, setProducts] = useState<BillingProduct[]>([]);
  const [taxProfiles, setTaxProfiles] = useState<BillingTaxProfile[]>([]);
  const [contacts, setContacts] = useState<BillingCustomer[]>([]);
  const [companies, setCompanies] = useState<BillingCustomer[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [quotations, setQuotations] = useState<BillingQuotation[]>([]);
  const [payments, setPayments] = useState<BillingPayment[]>([]);
  const [receipts, setReceipts] = useState<BillingReceipt[]>([]);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicePages, setInvoicePages] = useState(1);
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [quotePage, setQuotePage] = useState(1);
  const [quotePages, setQuotePages] = useState(1);
  const [quoteTotal, setQuoteTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [invoiceStatus, setInvoiceStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  useWorkspaceAutoRefresh(setRefresh);
  const [dialog, setDialog] = useState<'invoice' | 'quotation' | 'product' | null>(null);
  const [documentPrefill, setDocumentPrefill] = useState<BillingDocumentPrefill | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<BillingInvoice | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoice | null>(null);
  const [invoicePreview, setInvoicePreview] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const availableTabs = useMemo((): Array<{ id: BillingTab; label: string; icon: string }> => {
    const tabs: Array<{ id: BillingTab; label: string; icon: string }> = [
      { id: 'overview', label: 'Overview', icon: '◫' },
      { id: 'invoices', label: 'Invoices', icon: '▤' },
      { id: 'quotations', label: 'Quotations', icon: '▧' },
      { id: 'payments', label: 'Payments', icon: '↔' },
      { id: 'receipts', label: 'Receipts', icon: '▧' },
      { id: 'products', label: 'Products & services', icon: '◇' },
      { id: 'settings', label: 'Billing settings', icon: '⚙' },
      { id: 'tax-profiles', label: 'Tax profiles', icon: '%' },
    ];
    return tabs.filter((item) => enabledFeatures?.includes(`billing.${item.id === 'products' ? 'products_services' : item.id === 'tax-profiles' ? 'settings' : item.id}`) === true);
  }, [enabledFeatures]);

  useEffect(() => {
    if (!enabledFeatures) return;
    setTab((current) => availableTabs.some((item) => item.id === current) ? current : availableTabs[0]?.id ?? 'overview');
  }, [availableTabs, enabledFeatures]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedKind = params.get('newDocument');
    if (requestedKind !== 'invoice' && requestedKind !== 'quotation') return;
    if (!enabledFeatures) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    const requiredFeature = requestedKind === 'invoice' ? 'billing.invoices' : 'billing.quotations';
    if (!enabledFeatures.includes(requiredFeature)) {
      sessionStorage.removeItem(BILLING_DOCUMENT_PREFILL_KEY);
      setError(`This workspace does not have ${requestedKind === 'invoice' ? 'invoices' : 'quotations'} enabled.`);
      return;
    }
    try {
      const raw = sessionStorage.getItem(BILLING_DOCUMENT_PREFILL_KEY);
      sessionStorage.removeItem(BILLING_DOCUMENT_PREFILL_KEY);
      if (!raw) throw new Error('Customer details were not available to start this document.');
      const value: unknown = JSON.parse(raw);
      let activeOrganizationId = '';
      try {
        const savedOrganization = sessionStorage.getItem('myr.organization');
        const organization = savedOrganization ? JSON.parse(savedOrganization) as { id?: unknown } : null;
        if (typeof organization?.id === 'string') activeOrganizationId = organization.id;
      } catch {
        activeOrganizationId = '';
      }
      if (!isRecord(value) || typeof value.organizationId !== 'string' || value.organizationId !== activeOrganizationId) {
        throw new Error('The active workspace changed. Reopen the record and try again.');
      }
      if (typeof value.customerName !== 'string' || !value.customerName.trim()
        || !['contact', 'company', 'custom'].includes(String(value.customerType))
        || (value.customerType !== 'custom' && typeof value.customerId !== 'string')) {
        throw new Error('Customer details were invalid. Reopen the record and try again.');
      }
      setDocumentPrefill({
        organizationId: value.organizationId,
        customerType: value.customerType as BillingCustomerType,
        ...(typeof value.customerId === 'string' ? { customerId: value.customerId } : {}),
        customerName: value.customerName.trim(),
        customerEmail: typeof value.customerEmail === 'string' ? value.customerEmail : null,
        customerPhone: typeof value.customerPhone === 'string' ? value.customerPhone : null,
        billingAddress: typeof value.billingAddress === 'string' ? value.billingAddress : null,
      });
      setDialog(requestedKind);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the customer details for this document.');
    }
  }, [enabledFeatures]);

  useEffect(() => {
    const clearWorkspaceData = () => {
      sessionStorage.removeItem(BILLING_DOCUMENT_PREFILL_KEY);
      setSelectedInvoice(null); setInvoicePreview(false); setPaymentInvoice(null); setDialog(null);
      setDashboard(null); setSettings(null); setProducts([]); setTaxProfiles([]); setContacts([]); setCompanies([]);
      setDocumentPrefill(null);
      setWorkspaceLogoData(null);
      setInvoices([]); setQuotations([]); setPayments([]); setReceipts([]);
      setInvoicePage(1); setQuotePage(1); setNotice(''); setError(''); setLoading(true);
      setRefresh((value) => value + 1);
    };
    const refreshDemoData = () => setRefresh((value) => value + 1);
    const refreshWorkspaceProfile = () => setRefresh((value) => value + 1);
    window.addEventListener('myr:organization-changed', clearWorkspaceData);
    window.addEventListener('myr:demo-data-changed', refreshDemoData);
    window.addEventListener('myr:workspace-profile-changed', refreshWorkspaceProfile);
    return () => {
      window.removeEventListener('myr:organization-changed', clearWorkspaceData);
      window.removeEventListener('myr:demo-data-changed', refreshDemoData);
      window.removeEventListener('myr:workspace-profile-changed', refreshWorkspaceProfile);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function load() {
      if (!enabledFeatures) {
        setLoading(false);
        return;
      }
      if (!availableTabs.length) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const [dashboardResult, settingsResult, productsResult, customersResult, workspaceSettingsResponse, taxProfilesResult] = await Promise.all([
          enabledFeatures.includes('billing.overview')
            ? request<BillingDashboard>('/dashboard', { signal: controller.signal })
            : Promise.resolve(null),
          enabledFeatures.includes('billing.settings')
            ? request<BillingSettings>('/settings', { signal: controller.signal })
            : Promise.resolve(null),
          enabledFeatures.includes('billing.products_services') &&
            (tab === 'products' || enabledFeatures.includes('billing.invoices') || enabledFeatures.includes('billing.quotations'))
            ? request<BillingProduct[]>('/products', { signal: controller.signal })
            : Promise.resolve(null),
          enabledFeatures.includes('billing.invoices') || enabledFeatures.includes('billing.quotations')
            ? request<{ contacts: BillingCustomer[]; companies: BillingCustomer[] }>('/customers', { signal: controller.signal })
            : Promise.resolve(null),
          enabledFeatures.includes('settings.workspace_logo')
            ? crmApiFetch('/settings', { signal: controller.signal })
            : Promise.resolve(null),
          ['billing.invoices', 'billing.quotations', 'billing.products_services', 'billing.settings']
            .some((feature) => enabledFeatures.includes(feature))
            ? request<BillingTaxProfile[]>('/tax-profiles', { signal: controller.signal })
            : Promise.resolve(null),
        ]);
        if (!active) return;
        setDashboard(dashboardResult?.data ?? null);
        setSettings(settingsResult?.data ?? null);
        setProducts(productsResult?.data ?? []);
        setTaxProfiles(taxProfilesResult?.data ?? []);
        setContacts(customersResult?.data.contacts ?? []);
        setCompanies(customersResult?.data.companies ?? []);
        if (workspaceSettingsResponse) {
          const workspaceSettingsPayload: unknown = await workspaceSettingsResponse.json();
          if (!workspaceSettingsResponse.ok) throw new Error(errorMessage(workspaceSettingsPayload));
          if (!isRecord(workspaceSettingsPayload) || !isRecord(workspaceSettingsPayload.data)) throw new Error('Workspace settings returned an invalid response.');
          const logoValue = workspaceSettingsPayload.data.workspaceLogoData;
          if (logoValue !== null && typeof logoValue !== 'string') throw new Error('Workspace logo data returned an invalid response.');
          setWorkspaceLogoData(typeof logoValue === 'string' ? logoValue : null);
        } else {
          setWorkspaceLogoData(null);
        }
        if (tab === 'invoices') {
          const params = new URLSearchParams({ page: String(invoicePage), pageSize: '10', status: invoiceStatus });
          if (query.trim()) params.set('q', query.trim());
          const result = await request<BillingInvoice[]>(`/invoices?${params}`, { signal: controller.signal });
          if (active) { setInvoices(result.data); setInvoicePages(result.meta?.totalPages ?? 1); setInvoiceTotal(result.meta?.total ?? 0); }
        } else if (tab === 'quotations') {
          const params = new URLSearchParams({ page: String(quotePage), pageSize: '10' });
          if (query.trim()) params.set('q', query.trim());
          const result = await request<BillingQuotation[]>(`/quotations?${params}`, { signal: controller.signal });
          if (active) { setQuotations(result.data); setQuotePages(result.meta?.totalPages ?? 1); setQuoteTotal(result.meta?.total ?? 0); }
        } else if (tab === 'payments') {
          const result = await request<BillingPayment[]>('/payments', { signal: controller.signal });
          if (active) setPayments(result.data);
        } else if (tab === 'receipts') {
          const result = await request<BillingReceipt[]>('/receipts', { signal: controller.signal });
          if (active) setReceipts(result.data);
        } else if (tab === 'products') {
          const params = productQuery.trim() ? `?q=${encodeURIComponent(productQuery.trim())}` : '';
          const result = await request<BillingProduct[]>(`/products${params}`, { signal: controller.signal });
          if (active) setProducts(result.data);
        }
      } catch (cause) {
        if (active && !(cause instanceof Error && cause.name === 'AbortError')) {
          setError(cause instanceof Error ? cause.message : 'Could not load billing data.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; controller.abort(); };
  }, [tab, invoicePage, quotePage, query, invoiceStatus, productQuery, refresh, enabledFeatures]);

  const currency = settings?.currency ?? dashboard?.currency ?? 'USD';
  const metrics = useMemo(() => [
    { label: 'Total invoiced', value: dashboard?.invoiced ?? '0', icon: '↗', tone: 'violet' },
    { label: 'Received', value: dashboard?.received ?? '0', icon: '✓', tone: 'mint' },
    { label: 'Outstanding', value: dashboard?.outstanding ?? '0', icon: '◷', tone: 'amber' },
    { label: 'Overdue', value: dashboard?.overdueAmount ?? '0', icon: '!', tone: 'rose' },
  ], [dashboard]);

  function saved(message: string) {
    setDialog(null); setDocumentPrefill(null); setPaymentInvoice(null); setSelectedInvoice(null); setInvoicePreview(false);
    setNotice(message);
    setRefresh((value) => value + 1);
  }

  function openInvoiceDialog() {
    setDocumentPrefill(null);
    setDialog('invoice');
  }

  function closeDocumentDialog() {
    setDialog(null);
    setDocumentPrefill(null);
  }

  async function issueInvoice(invoice: BillingInvoice) {
    try {
      await request(`/invoices/${invoice.id}/issue`, { method: 'POST' });
      saved(`${invoice.invoiceNumber ?? 'Invoice'} was issued.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not issue invoice.'); }
  }

  async function updateQuote(quote: BillingQuotation, status: 'SENT' | 'ACCEPTED') {
    try {
      if (status === 'ACCEPTED' && quote.status !== 'sent') {
        await request(`/quotations/${quote.id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'SENT' }) });
      }
      await request(`/quotations/${quote.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      setNotice(status === 'SENT' ? 'Quotation marked as sent.' : 'Quotation accepted.');
      setRefresh((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update quotation.'); }
  }

  async function convertQuote(quote: BillingQuotation) {
    try {
      await request<BillingInvoice>(`/quotations/${quote.id}/convert`, { method: 'POST' });
      setNotice('Accepted quotation converted to an issued invoice.');
      setTab('invoices'); setInvoicePage(1); setRefresh((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not convert quotation.'); }
  }

  async function saveSettings(message: string) {
    setNotice(message);
    setRefresh((value) => value + 1);
  }

  async function billingExportDataset(): Promise<ExportDataset> {
    if (tab === 'overview') {
      if (!dashboard) throw new Error('Billing overview data is not available.');
      return {
        fileName: `leadpilot-billing-overview-${new Date().toISOString().slice(0, 10)}`,
        title: 'Billing overview',
        headers: ['Metric', 'Value'],
        rows: [
          ['Currency', dashboard.currency], ['Invoices', dashboard.invoices], ['Invoiced', dashboard.invoiced],
          ['Received', dashboard.received], ['Outstanding', dashboard.outstanding], ['Overdue amount', dashboard.overdueAmount],
          ['Overdue count', dashboard.overdueCount], ['Paid invoices', dashboard.paidCount],
          ['Partially paid invoices', dashboard.partiallyPaidCount], ['Unpaid invoices', dashboard.unpaidCount],
          ...dashboard.monthlyRevenue.map((point) => [`Revenue ${point.month}`, point.amount]),
        ],
      };
    }

    if (tab === 'invoices') {
      const invoices: BillingInvoice[] = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page += 1) {
        const params = new URLSearchParams({ page: String(page), pageSize: '100', status: invoiceStatus });
        if (query.trim()) params.set('q', query.trim());
        const result = await request<BillingInvoice[]>(`/invoices?${params}`);
        invoices.push(...result.data);
        totalPages = Math.max(1, result.meta?.totalPages ?? 1);
      }
      const fullInvoices: BillingInvoice[] = [];
      for (let index = 0; index < invoices.length; index += 5) {
        fullInvoices.push(...await Promise.all(invoices.slice(index, index + 5).map(async (invoice) => {
          const result = await request<BillingInvoice>(`/invoices/${invoice.id}`);
          return result.data;
        })));
      }
      return {
        fileName: `leadpilot-invoices-${new Date().toISOString().slice(0, 10)}`,
        title: 'Invoice register with line items and payments',
        headers: [
          'Invoice ID', 'Invoice number', 'Customer type', 'Customer', 'Customer email', 'Customer phone',
          'Invoice date', 'Due date', 'Currency', 'Status', 'Payment status', 'Subtotal', 'Discount',
          'Tax', 'Withholding', 'Additional charges', 'Shipping', 'Round off', 'Grand total', 'Amount paid',
          'Balance due', 'Overdue', 'Purchase order', 'Reference', 'Billing address', 'Shipping address',
          'Place of supply', 'Tax inclusive', 'Tax breakdown', 'Notes', 'Terms', 'Line items', 'Payments',
        ],
        rows: fullInvoices.map((invoice) => [
          invoice.id, invoice.invoiceNumber, invoice.customerType, invoice.customerName, invoice.customerEmail,
          invoice.customerPhone, invoice.invoiceDate, invoice.dueDate, invoice.currency, invoice.status,
          invoice.paymentStatus, invoice.subtotal, invoice.discountAmount, invoice.taxAmount,
          invoice.withholdingAmount, invoice.additionalCharges, invoice.shippingAmount, invoice.roundOff,
          invoice.grandTotal, invoice.amountPaid, invoice.balanceDue, invoice.isOverdue,
          invoice.purchaseOrderNumber, invoice.referenceNumber, invoice.billingAddress, invoice.shippingAddress,
          invoice.placeOfSupply, invoice.taxInclusive, invoice.taxBreakdown,
          invoice.notes, invoice.terms, invoice.items, invoice.payments,
        ]),
      };
    }

    if (tab === 'quotations') {
      const quotations: BillingQuotation[] = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page += 1) {
        const params = new URLSearchParams({ page: String(page), pageSize: '100' });
        if (query.trim()) params.set('q', query.trim());
        const result = await request<BillingQuotation[]>(`/quotations?${params}`);
        quotations.push(...result.data);
        totalPages = Math.max(1, result.meta?.totalPages ?? 1);
      }
      return {
        fileName: `leadpilot-quotations-${new Date().toISOString().slice(0, 10)}`,
        title: 'Quotation register',
        headers: ['ID', 'Quotation number', 'Customer', 'Customer email', 'Valid until', 'Currency', 'Status', 'Subtotal', 'Discount', 'Tax', 'Grand total', 'Converted invoice ID', 'Created at'],
        rows: quotations.map((quote) => [quote.id, quote.quotationNumber, quote.customerName, quote.customerEmail, quote.validUntil, quote.currency, quote.status, quote.subtotal, quote.discountAmount, quote.taxAmount, quote.grandTotal, quote.convertedInvoiceId, quote.createdAt]),
      };
    }

    if (tab === 'payments') {
      const result = await request<BillingPayment[]>('/payments');
      return {
        fileName: `leadpilot-payments-${new Date().toISOString().slice(0, 10)}`,
        title: 'Payment register',
        headers: ['ID', 'Payment number', 'Customer', 'Invoice number', 'Amount', 'Currency', 'Payment date', 'Method', 'Transaction reference', 'Receipt number'],
        rows: result.data.map((payment) => [payment.id, payment.paymentNumber, payment.customerName, payment.invoiceNumber, payment.amount, payment.currency, payment.paymentDate, payment.methodLabel || payment.method, payment.transactionReference, payment.receiptNumber]),
      };
    }

    if (tab === 'receipts') {
      const result = await request<BillingReceipt[]>('/receipts');
      return {
        fileName: `leadpilot-receipts-${new Date().toISOString().slice(0, 10)}`,
        title: 'Receipt register',
        headers: ['ID', 'Receipt number', 'Customer', 'Invoice number', 'Amount', 'Currency', 'Payment date', 'Method', 'Transaction reference', 'Previous balance', 'Remaining balance', 'Notes'],
        rows: result.data.map((receipt) => [receipt.id, receipt.receiptNumber, receipt.customerName, receipt.invoiceNumber, receipt.amount, receipt.currency, receipt.paymentDate, receipt.methodLabel || receipt.method, receipt.transactionReference, receipt.previousBalance, receipt.remainingBalance, receipt.notes]),
      };
    }

    if (tab === 'products') {
      const result = await request<BillingProduct[]>('/products');
      return {
        fileName: `leadpilot-products-services-${new Date().toISOString().slice(0, 10)}`,
        title: 'Products and services',
        headers: ['ID', 'Name', 'SKU', 'Description', 'Category', 'Unit', 'Selling price', 'Purchase price', 'Tax rate', 'Tax profiles', 'HSN/SAC code', 'Active'],
        rows: result.data.map((product) => [product.id, product.name, product.sku, product.description, product.category, product.unit, product.sellingPrice, product.purchasePrice, product.taxRate, product.taxProfileIds, product.hsnSacCode, product.isActive]),
      };
    }

    throw new Error('Choose a billing section with records to export.');
  }

  return <section className="billing-feature">
    <header className="billing-page-heading">
      <div><p className="date-label">WORKSPACE / FINANCE</p><h1>Billing &amp; Invoicing</h1><p className="welcome-copy">Create invoices, track collections, and keep every customer balance in sync.</p></div>
      <div className="billing-heading-actions">
        {!['settings', 'tax-profiles'].includes(tab) && enabledFeatures?.includes(`billing.${tab === 'overview' ? 'overview' : tab === 'products' ? 'products_services' : tab}`) && <ExportMenu dataset={billingExportDataset} disabled={loading || tab === 'overview' && !dashboard} />}
        {enabledFeatures?.includes('billing.quotations') && <button className="button button-secondary" type="button" onClick={() => setDialog('quotation')}>＋ New quotation</button>}
        {enabledFeatures?.includes('billing.invoices') && <button className="button button-primary" type="button" onClick={openInvoiceDialog}>＋ Create invoice</button>}
      </div>
    </header>
    <nav className="billing-tabs" aria-label="Billing sections">
      {availableTabs.map((item) => <button key={item.id} type="button" className={tab === item.id ? 'active' : ''} aria-current={tab === item.id ? 'page' : undefined} onClick={() => { setTab(item.id); setQuery(''); }}>{item.icon}<span>{item.label}</span></button>)}
    </nav>
    {!enabledFeatures && <div className="panel billing-loading" role="status">Checking billing feature access…</div>}
    {enabledFeatures && !availableTabs.length && <div className="panel billing-empty"><strong>No billing features are included in this workspace plan.</strong></div>}
    {notice && <div className="module-notice billing-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
    {error && <div className="leads-error billing-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setError(''); setRefresh((value) => value + 1); }}>Retry</button></div>}
    {loading && !dashboard && <div className="panel billing-loading" role="status">Loading workspace billing data…</div>}

    {tab === 'overview' && dashboard && <div className="billing-dashboard">
      <div className="billing-metrics">{metrics.map((metric) => <article className={`billing-metric billing-metric-${metric.tone}`} key={metric.label}><span className="billing-metric-icon">{metric.icon}</span><div><span>{metric.label}</span><strong>{money(metric.value, currency, settings?.currencyPrecision)}</strong><small>{metric.label === 'Overdue' ? `${dashboard.overdueCount} invoices past due` : `${dashboard.invoices} issued invoices`}</small></div></article>)}</div>
      <div className="billing-dashboard-grid">
        <section className="panel billing-chart-panel"><div className="billing-section-heading"><div><span className="auth-step">COLLECTIONS</span><h2>Monthly revenue</h2><p>Payments recorded in the last six months</p></div><span className="billing-chart-caption">{currency}</span></div>
          <div className="billing-chart" role="img" aria-label="Monthly revenue chart">{dashboard.monthlyRevenue.map((point) => {
            const maximum = Math.max(1, ...dashboard.monthlyRevenue.map((row) => Number(row.amount) || 0));
            const height = Math.max(4, (Number(point.amount) / maximum) * 100);
            return <div className="billing-chart-column" key={point.month}><span title={money(point.amount, currency, settings?.currencyPrecision)} style={{ height: `${height}%` }} /><small>{point.month}</small></div>;
          })}</div>
        </section>
        <section className="panel billing-status-panel"><div className="billing-section-heading"><div><span className="auth-step">INVOICE STATUS</span><h2>Collection snapshot</h2></div></div>
          <div className="billing-status-row"><span><i className="paid" />Paid</span><strong>{dashboard.paidCount}</strong></div>
          <div className="billing-status-row"><span><i className="partial" />Partially paid</span><strong>{dashboard.partiallyPaidCount}</strong></div>
          <div className="billing-status-row"><span><i className="unpaid" />Unpaid</span><strong>{dashboard.unpaidCount}</strong></div>
          {enabledFeatures?.includes('billing.invoices') && <button className="billing-text-link" type="button" onClick={() => { setTab('invoices'); setInvoiceStatus('OVERDUE'); }}>Review overdue invoices <span>→</span></button>}
        </section>
      </div>
      {enabledFeatures?.includes('billing.invoices') && <section className="panel billing-recent-panel"><div className="billing-section-heading"><div><span className="auth-step">RECENT ACTIVITY</span><h2>Latest invoices</h2></div><button className="billing-text-link" type="button" onClick={() => setTab('invoices')}>View all →</button></div>
        {dashboard.recentInvoices.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>ISSUED</th><th>STATUS</th><th>TOTAL</th></tr></thead><tbody>{dashboard.recentInvoices.map((invoice) => <tr key={invoice.id} onClick={() => { setInvoicePreview(false); setSelectedInvoice(invoice); }}><td><strong>{invoice.invoiceNumber ?? 'Draft'}</strong></td><td>{invoice.customerName}</td><td>{dateLabel(invoice.invoiceDate)}</td><td><span className={`billing-status-badge billing-status-${invoice.isOverdue ? 'overdue' : invoice.paymentStatus}`}>{invoice.isOverdue ? 'Overdue' : invoice.paymentStatus.replace('_', ' ')}</span></td><td>{money(invoice.grandTotal, invoice.currency, settings?.currencyPrecision)}</td></tr>)}</tbody></table></div> : <div className="billing-empty"><span>▤</span><strong>No invoices yet</strong><p>Create your first invoice to see financial activity here.</p>{enabledFeatures?.includes('billing.invoices') && <button className="button button-primary" type="button" onClick={openInvoiceDialog}>Create invoice</button>}</div>}
      </section>}
    </div>}

    {tab === 'invoices' && <section className="panel billing-list-panel">
      <div className="billing-list-toolbar"><div><span className="auth-step">WORKSPACE RECORDS</span><h2>Invoices <small>{invoiceTotal}</small></h2></div><div className="billing-list-filters"><label className="module-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => { setQuery(event.target.value); setInvoicePage(1); }} placeholder="Search invoice or customer…" aria-label="Search invoices" /></label><select aria-label="Filter invoices" value={invoiceStatus} onChange={(event) => { setInvoiceStatus(event.target.value); setInvoicePage(1); }}><option value="ALL">All invoices</option><option value="DRAFT">Draft</option><option value="ISSUED">Issued</option><option value="PAID">Paid</option><option value="PARTIALLY_PAID">Partially paid</option><option value="UNPAID">Unpaid</option><option value="OVERDUE">Overdue</option><option value="CANCELLED">Cancelled</option></select></div></div>
      {invoices.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>DATE / DUE</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td><button className="billing-record-link" type="button" onClick={() => { setInvoicePreview(false); setSelectedInvoice(invoice); }}>{invoice.invoiceNumber ?? 'Draft'}</button></td><td>{invoice.customerName}</td><td>{dateLabel(invoice.invoiceDate)}<small>Due {dateLabel(invoice.dueDate)}</small></td><td>{money(invoice.grandTotal, invoice.currency, settings?.currencyPrecision)}</td><td>{money(invoice.amountPaid, invoice.currency, settings?.currencyPrecision)}</td><td>{money(invoice.balanceDue, invoice.currency, settings?.currencyPrecision)}</td><td><span className={`billing-status-badge billing-status-${invoice.isOverdue ? 'overdue' : invoice.status === 'cancelled' ? 'cancelled' : invoice.paymentStatus}`}>{invoice.isOverdue ? 'Overdue' : invoice.status === 'draft' ? 'Draft' : invoice.paymentStatus.replace('_', ' ')}</span></td><td><div className="billing-row-actions"><button type="button" onClick={() => { setInvoicePreview(false); setSelectedInvoice(invoice); }}>View</button><button type="button" onClick={() => { setInvoicePreview(true); setSelectedInvoice(invoice); }}>Preview</button>{invoice.status === 'draft' && <button type="button" onClick={() => void issueInvoice(invoice)}>Issue</button>}{enabledFeatures?.includes('billing.payments') && invoice.status === 'issued' && Number(invoice.balanceDue) > 0 && <button type="button" onClick={() => setPaymentInvoice(invoice)}>Payment</button>}</div></td></tr>)}</tbody></table></div> : !loading && <div className="billing-empty"><span>▤</span><strong>{query ? 'No matching invoices' : 'No invoices in this view'}</strong><p>Try changing the status filter or create an invoice.</p>{!query && enabledFeatures?.includes('billing.invoices') && <button className="button button-primary" type="button" onClick={openInvoiceDialog}>Create invoice</button>}</div>}
      <div className="module-table-footer"><span>Showing {invoices.length} of {invoiceTotal} invoices</span><div className="table-pagination"><button type="button" disabled={invoicePage <= 1 || loading} onClick={() => setInvoicePage((page) => page - 1)}>Previous</button><span>Page {invoicePage} of {Math.max(1, invoicePages)}</span><button type="button" disabled={invoicePage >= invoicePages || loading} onClick={() => setInvoicePage((page) => page + 1)}>Next</button></div></div>
    </section>}

    {tab === 'quotations' && <section className="panel billing-list-panel">
      <div className="billing-list-toolbar"><div><span className="auth-step">ESTIMATES</span><h2>Quotations <small>{quoteTotal}</small></h2></div><div className="billing-list-filters"><label className="module-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => { setQuery(event.target.value); setQuotePage(1); }} placeholder="Search quotations…" aria-label="Search quotations" /></label><button className="button button-primary" type="button" onClick={() => setDialog('quotation')}>＋ New quotation</button></div></div>
      {quotations.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>QUOTE</th><th>CUSTOMER</th><th>CREATED</th><th>VALID UNTIL</th><th>TOTAL</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{quotations.map((quote) => <tr key={quote.id}><td><strong>{quote.quotationNumber ?? 'Draft quote'}</strong></td><td>{quote.customerName}</td><td>{dateLabel(quote.createdAt)}</td><td>{dateLabel(quote.validUntil)}</td><td>{money(quote.grandTotal, quote.currency, settings?.currencyPrecision)}</td><td><span className={`billing-status-badge billing-status-${quote.status}`}>{quote.status}</span></td><td><div className="billing-row-actions">{quote.status === 'draft' && <button type="button" onClick={() => void updateQuote(quote, 'SENT')}>Mark sent</button>}{quote.status === 'sent' && <button type="button" onClick={() => void updateQuote(quote, 'ACCEPTED')}>Accept</button>}{quote.status === 'accepted' && enabledFeatures?.includes('billing.invoices') && <button type="button" onClick={() => void convertQuote(quote)}>Convert</button>}{quote.status === 'converted' && <span>Converted</span>}</div></td></tr>)}</tbody></table></div> : !loading && <div className="billing-empty"><span>▧</span><strong>No quotations yet</strong><p>Build an estimate and convert it after the customer accepts.</p><button className="button button-primary" type="button" onClick={() => setDialog('quotation')}>Create quotation</button></div>}
      <div className="module-table-footer"><span>Showing {quotations.length} of {quoteTotal} quotations</span><div className="table-pagination"><button type="button" disabled={quotePage <= 1 || loading} onClick={() => setQuotePage((page) => page - 1)}>Previous</button><span>Page {quotePage} of {Math.max(1, quotePages)}</span><button type="button" disabled={quotePage >= quotePages || loading} onClick={() => setQuotePage((page) => page + 1)}>Next</button></div></div>
    </section>}

    {tab === 'payments' && <section className="panel billing-list-panel">
      <div className="billing-list-toolbar"><div><span className="auth-step">COLLECTION HISTORY</span><h2>Payments</h2></div></div>
      {payments.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>PAYMENT</th><th>CUSTOMER</th><th>INVOICE</th><th>DATE</th><th>METHOD</th><th>AMOUNT</th><th>RECEIPT</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td><strong>{payment.paymentNumber}</strong></td><td>{payment.customerName}</td><td>{payment.invoiceNumber ?? '—'}</td><td>{dateLabel(payment.paymentDate)}</td><td>{payment.methodLabel || payment.method.replace('_', ' ')}</td><td>{money(payment.amount, payment.currency, settings?.currencyPrecision)}</td><td>{payment.receiptNumber ?? '—'}</td></tr>)}</tbody></table></div> : !loading && <div className="billing-empty"><span>↔</span><strong>No payments recorded</strong><p>Record a payment from an issued invoice to generate a receipt.</p>{enabledFeatures?.includes('billing.invoices') && <button className="billing-text-link" type="button" onClick={() => setTab('invoices')}>Open invoices →</button>}</div>}
    </section>}

    {tab === 'receipts' && <section className="panel billing-list-panel">
      <div className="billing-list-toolbar"><div><span className="auth-step">COLLECTION RECORDS</span><h2>Receipts</h2></div></div>
      {receipts.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>RECEIPT</th><th>CUSTOMER</th><th>INVOICE</th><th>DATE</th><th>METHOD</th><th>AMOUNT</th><th>BALANCE AFTER</th></tr></thead><tbody>{receipts.map((receipt) => <tr key={receipt.id}><td><strong>{receipt.receiptNumber}</strong></td><td>{receipt.customerName}</td><td>{receipt.invoiceNumber}</td><td>{dateLabel(receipt.paymentDate)}</td><td>{receipt.methodLabel || receipt.method.replace('_', ' ')}</td><td>{money(receipt.amount, receipt.currency, settings?.currencyPrecision)}</td><td>{money(receipt.remainingBalance, receipt.currency, settings?.currencyPrecision)}</td></tr>)}</tbody></table></div> : !loading && <div className="billing-empty"><span>▧</span><strong>No receipts yet</strong><p>Every recorded payment creates a linked receipt.</p></div>}
    </section>}

    {tab === 'products' && <section className="panel billing-list-panel">
      <div className="billing-list-toolbar"><div><span className="auth-step">CATALOGUE</span><h2>Products &amp; services <small>{products.length}</small></h2></div><div className="billing-list-filters"><label className="module-search"><span aria-hidden="true">⌕</span><input value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="Search products…" aria-label="Search products" /></label><button className="button button-primary" type="button" onClick={() => setDialog('product')}>＋ Add product</button></div></div>
      {products.length ? <div className="table-scroll"><table className="billing-table"><thead><tr><th>PRODUCT / SERVICE</th><th>SKU</th><th>CATEGORY</th><th>UNIT PRICE</th><th>TAX</th><th>STATUS</th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong>{product.description && <small>{product.description}</small>}</td><td>{product.sku}</td><td>{product.category ?? '—'}</td><td>{money(product.sellingPrice, currency, settings?.currencyPrecision)}</td><td>{product.taxRate}%</td><td><span className={`billing-status-badge ${product.isActive ? 'billing-status-paid' : 'billing-status-cancelled'}`}>{product.isActive ? 'Active' : 'Inactive'}</span></td></tr>)}</tbody></table></div> : !loading && <div className="billing-empty"><span>◇</span><strong>No products or services yet</strong><p>Add reusable catalogue items to speed up invoice creation.</p><button className="button button-primary" type="button" onClick={() => setDialog('product')}>Add product</button></div>}
    </section>}

    {tab === 'settings' && settings && <SettingsForm settings={settings} workspaceLogoData={workspaceLogoData} saved={saveSettings} />}
    {tab === 'tax-profiles' && <TaxProfilesForm taxProfiles={taxProfiles} saved={setNotice} />}

    {dialog === 'invoice' || dialog === 'quotation' ? <DocumentDialog
      kind={dialog}
      contacts={contacts}
      companies={companies}
      products={products}
      taxProfiles={taxProfiles}
      settings={settings}
      prefill={documentPrefill}
      close={closeDocumentDialog}
      saved={saved}
    /> : null}
    {dialog === 'product' && <ProductDialog taxProfiles={taxProfiles} close={() => setDialog(null)} saved={() => saved('Product saved to this workspace.')} />}
    {paymentInvoice && enabledFeatures?.includes('billing.payments') && <PaymentDialog invoice={paymentInvoice} close={() => setPaymentInvoice(null)} saved={() => saved('Payment recorded and receipt generated.')} />}
    {selectedInvoice && <InvoiceDetails key={selectedInvoice.id} invoice={selectedInvoice} settings={settings} workspaceLogoData={workspaceLogoData} canManagePayments={enabledFeatures?.includes('billing.payments') === true} initialPreview={invoicePreview} close={() => { setSelectedInvoice(null); setInvoicePreview(false); }} refresh={() => setRefresh((value) => value + 1)} />}
  </section>;
}
