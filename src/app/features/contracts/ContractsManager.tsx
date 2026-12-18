'use client';

import { FormEvent, useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';

type Contract = {
  id: string;
  contractNumber: string;
  title: string;
  status: 'draft' | 'active' | 'pending_renewal' | 'expired' | 'cancelled';
  value: string;
  currency: string;
  startDate: string;
  endDate: string | null;
  renewalReminderDays: number[];
  owner: string;
  company: { id: string; name: string } | null;
  deal: { id: string; name: string } | null;
};

type CompanyOption = { id: string; name: string };
type DealOption = { id: string; name: string; company: CompanyOption | null };
type PageInfo = { total: number; totalPages: number };

const statuses: Contract['status'][] = ['draft', 'active', 'pending_renewal', 'expired', 'cancelled'];
const nextStatuses: Record<Contract['status'], Contract['status'][]> = {
  draft: ['active', 'cancelled'],
  active: ['pending_renewal', 'expired', 'cancelled'],
  pending_renewal: ['active', 'expired', 'cancelled'],
  expired: [],
  cancelled: [],
};

function isRelatedRecord(value: unknown): value is { id: string; name: string } {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.name === 'string';
}

function isContract(value: unknown): value is Contract {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.contractNumber === 'string' && typeof record.title === 'string' &&
    typeof record.status === 'string' && statuses.includes(record.status as Contract['status']) &&
    typeof record.value === 'string' && typeof record.currency === 'string' &&
    typeof record.startDate === 'string' && (record.endDate === null || typeof record.endDate === 'string') &&
    Array.isArray(record.renewalReminderDays) && typeof record.owner === 'string' &&
    (record.company === null || isRelatedRecord(record.company)) && (record.deal === null || isRelatedRecord(record.deal));
}

function getError(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return 'Could not save the contract.';
  const error = (payload as { error?: { message?: unknown } }).error;
  return typeof error?.message === 'string' ? error.message : 'Could not save the contract.';
}

export default function ContractsManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const featureAccessReady = enabledFeatures !== null;
  const contractsManageEnabled = enabledFeatures?.includes('contracts.manage') === true;
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [deals, setDeals] = useState<DealOption[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<CompanyOption | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<DealOption | null>(null);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo>({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [savingStatusId, setSavingStatusId] = useState('');

  useEffect(() => {
    if (!featureAccessReady) return;
    if (!contractsManageEnabled) {
      setContracts([]);
      setPageInfo({ total: 0, totalPages: 1 });
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void crmApiFetch(`/contracts?page=${page}&pageSize=25`, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(getError(payload));
        const envelope = payload as { data?: unknown; meta?: { total?: unknown; totalPages?: unknown } };
        if (!Array.isArray(envelope.data) || !envelope.data.every(isContract) ||
          typeof envelope.meta?.total !== 'number' || typeof envelope.meta.totalPages !== 'number') {
          throw new Error('The contracts API returned an invalid response.');
        }
        setContracts(envelope.data);
        setPageInfo({ total: envelope.meta.total, totalPages: Math.max(1, envelope.meta.totalPages) });
      })
      .catch((cause) => {
        if (!(cause instanceof Error && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Could not load contracts.');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [featureAccessReady, contractsManageEnabled, page, refresh]);

  useEffect(() => {
    if (!featureAccessReady || !contractsManageEnabled) {
      setCompanies([]);
      setDeals([]);
      setOptionsLoading(false);
      return;
    }
    const controller = new AbortController();
    setOptionsLoading(true);
    void Promise.all([
      crmApiFetch('/companies?page=1&pageSize=100&sortBy=name&sortOrder=asc', { signal: controller.signal }),
      crmApiFetch('/deals?page=1&pageSize=100&sortBy=name&sortOrder=asc', { signal: controller.signal }),
    ]).then(async ([companyResponse, dealResponse]) => {
      const [companyPayload, dealPayload] = await Promise.all([companyResponse.json(), dealResponse.json()]);
      if (!companyResponse.ok) throw new Error(getError(companyPayload));
      if (!dealResponse.ok) throw new Error(getError(dealPayload));
      const companyData = (companyPayload as { data?: unknown }).data;
      const dealData = (dealPayload as { data?: unknown }).data;
      if (!Array.isArray(companyData) || !companyData.every(isRelatedRecord) ||
        !Array.isArray(dealData) || !dealData.every((value) => {
          if (!isRelatedRecord(value)) return false;
          const record = value as DealOption;
          return record.company === null || isRelatedRecord(record.company);
        })) {
        throw new Error('The linked company or deal options returned an invalid response.');
      }
      setCompanies(companyData as CompanyOption[]);
      setDeals(dealData as DealOption[]);
    }).catch((cause) => {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Could not load linked record options.');
    }).finally(() => setOptionsLoading(false));
    return () => controller.abort();
  }, [featureAccessReady, contractsManageEnabled, refresh]);

  useEffect(() => {
    const resetWorkspaceData = () => {
      setContracts([]);
      setCompanies([]);
      setDeals([]);
      setSelectedCompany(null);
      setSelectedDeal(null);
      setPage(1);
      setPageInfo({ total: 0, totalPages: 1 });
      setError('');
      setNotice('');
      setRefresh((value) => value + 1);
    };
    window.addEventListener('myr:organization-changed', resetWorkspaceData);
    return () => window.removeEventListener('myr:organization-changed', resetWorkspaceData);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      contractNumber: String(form.get('contractNumber') ?? '').trim(),
      title: String(form.get('title') ?? '').trim(),
      status: String(form.get('status') ?? 'draft'),
      value: String(form.get('value') ?? '0'),
      currency: String(form.get('currency') ?? 'USD'),
      startDate: String(form.get('startDate') ?? ''),
      endDate: String(form.get('endDate') ?? '') || null,
      companyId: selectedCompany?.id ?? null,
      dealId: selectedDeal?.id ?? null,
      renewalReminderDays: String(form.get('renewalReminderDays') ?? '30,7').split(',').map((value) => Number(value.trim())).filter(Number.isFinite),
    };
    setError('');
    try {
      const response = await crmApiFetch('/contracts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(getError(payload));
      formElement.reset();
      setSelectedCompany(null);
      setSelectedDeal(null);
      setNotice('Contract created.');
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the contract.');
    }
  }

  async function changeStatus(contract: Contract, status: Contract['status']) {
    if (status === contract.status || savingStatusId) return;
    setSavingStatusId(contract.id);
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch(`/contracts/${contract.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(getError(payload));
      const updated = typeof payload === 'object' && payload !== null ? (payload as { data?: unknown }).data : undefined;
      if (!isContract(updated)) throw new Error('The contracts API returned an invalid response.');
      setContracts((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice('Contract status updated.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the contract.');
    } finally {
      setSavingStatusId('');
    }
  }

  const companyOptions = selectedCompany && !companies.some((company) => company.id === selectedCompany.id)
    ? [selectedCompany, ...companies]
    : companies;

  if (!enabledFeatures) return <section className="leads-page"><p role="status">Loading workspace access…</p></section>;
  if (!contractsManageEnabled) {
    return <section className="leads-page"><h1>Contracts unavailable</h1><p>This feature is not included in the workspace plan. Ask your platform administrator to enable it.</p></section>;
  }

  return (
    <section className="leads-page">
      <div className="leads-page-heading"><div><p className="date-label">WORKSPACE / CONTRACTS</p><h1>Contracts</h1><p className="welcome-copy">Track contract terms, ownership, and renewal reminders.</p></div></div>
      {notice && <p className="module-notice" role="status">{notice}</p>}
      {error && <p className="lead-form-error" role="alert">{error}</p>}
      <form className="panel" onSubmit={(event) => void create(event)}>
        <div className="record-dialog-fields">
          <label>Contract number<input name="contractNumber" required maxLength={80} /></label>
          <label>Title<input name="title" required maxLength={160} /></label>
          <label>Company<select value={selectedCompany?.id ?? ''} disabled={optionsLoading} onChange={(event) => {
            const company = companies.find((item) => item.id === event.target.value) ?? null;
            setSelectedCompany(company);
            setSelectedDeal(null);
          }}><option value="">No company linked</option>{companyOptions.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
          <label>Deal<select value={selectedDeal?.id ?? ''} disabled={optionsLoading} onChange={(event) => {
            const deal = deals.find((item) => item.id === event.target.value) ?? null;
            setSelectedDeal(deal);
            if (deal?.company && !selectedCompany) setSelectedCompany(deal.company);
          }}><option value="">No deal linked</option>{deals.filter((deal) => !selectedCompany || deal.company?.id === selectedCompany.id).map((deal) => <option key={deal.id} value={deal.id}>{deal.name}</option>)}</select></label>
          <label>Status<select name="status"><option value="draft">Draft</option><option value="active">Active</option><option value="pending_renewal">Pending renewal</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select></label>
          <label>Value<input name="value" type="number" min="0" step="0.01" defaultValue="0" /></label>
          <label>Currency<input name="currency" defaultValue="USD" maxLength={3} /></label>
          <label>Start date<input name="startDate" type="date" required /></label>
          <label>End date<input name="endDate" type="date" /></label>
          <label>Reminder days<input name="renewalReminderDays" defaultValue="30,7" placeholder="30,7" /></label>
        </div>
        <footer><button className="button button-primary" type="submit">Create contract</button></footer>
      </form>
      <section className="panel" aria-label="Contract list">
        <div className="panel-heading"><div><p>RENEWALS</p><h2>Workspace contracts</h2></div><span>{pageInfo.total}</span></div>
        {loading ? <p className="empty-state">Loading contracts…</p> : contracts.length === 0 ? <p className="empty-state">No contracts yet.</p> :
          <div className="table-scroll"><table><thead><tr><th>Contract</th><th>Status</th><th>Company</th><th>Deal</th><th>Value</th><th>Renewal</th><th>Owner</th></tr></thead><tbody>
            {contracts.map((contract) => <tr key={contract.id}>
              <td><strong>{contract.title}</strong><small>{contract.contractNumber}</small></td>
              <td><select aria-label={`Status for ${contract.title}`} value={contract.status} disabled={savingStatusId !== '' || nextStatuses[contract.status].length === 0} onChange={(event) => void changeStatus(contract, event.target.value as Contract['status'])}>
                {[contract.status, ...nextStatuses[contract.status]].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
              </select></td>
              <td>{contract.company?.name ?? '—'}</td><td>{contract.deal?.name ?? '—'}</td>
              <td>{contract.currency} {contract.value}</td><td>{contract.endDate ?? '—'}</td><td>{contract.owner}</td>
            </tr>)}
          </tbody></table></div>}
        {!loading && <div className="module-table-footer"><span>Showing {contracts.length} of {pageInfo.total} contracts</span><div className="table-pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button><span>Page {page} of {pageInfo.totalPages}</span><button type="button" disabled={page >= pageInfo.totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>}
      </section>
    </section>
  );
}
