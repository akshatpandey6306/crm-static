export type BillingDocumentKind = 'invoice' | 'quotation';
export type BillingCustomerType = 'contact' | 'company' | 'custom';

export type BillingDocumentPrefill = {
  organizationId: string;
  customerType: BillingCustomerType;
  customerId?: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  billingAddress: string | null;
};

export const BILLING_DOCUMENT_PREFILL_KEY = 'myr.billing.documentPrefill';

function activeOrganizationId() {
  try {
    const saved = sessionStorage.getItem('myr.organization');
    const organization = saved ? JSON.parse(saved) as { id?: unknown } : null;
    return typeof organization?.id === 'string' ? organization.id : '';
  } catch {
    return '';
  }
}

export function launchBillingDocument(
  kind: BillingDocumentKind,
  prefill: Omit<BillingDocumentPrefill, 'organizationId'>,
  expectedOrganizationId?: string,
) {
  const organizationId = activeOrganizationId();
  if (!organizationId || (expectedOrganizationId && organizationId !== expectedOrganizationId)) {
    throw new Error('The active workspace changed. Reopen this record and try again.');
  }
  sessionStorage.setItem(BILLING_DOCUMENT_PREFILL_KEY, JSON.stringify({ ...prefill, organizationId }));
  window.location.assign(`/billing-invoicing?newDocument=${kind}`);
}
