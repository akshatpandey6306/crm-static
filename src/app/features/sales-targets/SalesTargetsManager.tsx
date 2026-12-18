'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';

type SalesTarget = {
  id: string;
  name: string;
  period: 'monthly' | 'quarterly' | 'yearly';
  scope: 'owner' | 'team' | 'organization';
  periodStart: string;
  periodEnd: string;
  targetAmount: string;
  targetConfig: { stageProbabilities?: Record<string, number> };
};

type Forecast = {
  targetAmount: number;
  weightedPipeline: number;
  attainment: number;
  gap: number;
  targets: Array<{ id: string; name: string; targetAmount: number; weightedPipeline: number; attainment: number }>;
};

type TargetOptions = {
  currentUserId: string;
  members: Array<{ userId: string; name: string }>;
  departments: Array<{ id: string; name: string }>;
};

function isTarget(value: unknown): value is SalesTarget {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.name === 'string' && typeof record.period === 'string' &&
    typeof record.scope === 'string' && typeof record.periodStart === 'string' && typeof record.periodEnd === 'string' &&
    typeof record.targetAmount === 'string' && typeof record.targetConfig === 'object';
}

function isTargetOptions(value: unknown): value is TargetOptions {
  if (typeof value !== 'object' || value === null) return false;
  const options = value as Record<string, unknown>;
  return typeof options.currentUserId === 'string' && Array.isArray(options.members) && Array.isArray(options.departments) &&
    options.members.every((member) => typeof member === 'object' && member !== null &&
      typeof (member as Record<string, unknown>).userId === 'string' && typeof (member as Record<string, unknown>).name === 'string') &&
    options.departments.every((department) => typeof department === 'object' && department !== null &&
      typeof (department as Record<string, unknown>).id === 'string' && typeof (department as Record<string, unknown>).name === 'string');
}

function getError(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return 'Could not save the sales target.';
  const error = (payload as { error?: { message?: unknown } }).error;
  return typeof error?.message === 'string' ? error.message : 'Could not save the sales target.';
}

function defaultPeriod() {
  const now = new Date();
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10),
  };
}

export default function SalesTargetsManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const defaults = useMemo(defaultPeriod, []);
  const [targets, setTargets] = useState<SalesTarget[]>([]);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [periodStart, setPeriodStart] = useState(defaults.start);
  const [periodEnd, setPeriodEnd] = useState(defaults.end);
  const [targetPage, setTargetPage] = useState(1);
  const [targetTotal, setTargetTotal] = useState(0);
  const [targetTotalPages, setTargetTotalPages] = useState(1);
  const [targetScope, setTargetScope] = useState<SalesTarget['scope']>('owner');
  const [targetOptions, setTargetOptions] = useState<TargetOptions | null>(null);
  const [selectedOwnerUserId, setSelectedOwnerUserId] = useState('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!enabledFeatures) return;
    if (!enabledFeatures.includes('sales_targets.forecasting')) {
      setTargets([]);
      setForecast(null);
      setTargetTotal(0);
      setError('');
      return;
    }
    const controller = new AbortController();
    void Promise.all([
      crmApiFetch(`/sales-targets?page=${targetPage}&pageSize=25`, { signal: controller.signal }),
      crmApiFetch(`/sales-targets/forecast?periodStart=${periodStart}&periodEnd=${periodEnd}`, { signal: controller.signal }),
    ]).then(async ([targetResponse, forecastResponse]) => {
      const targetPayload: unknown = await targetResponse.json();
      const forecastPayload: unknown = await forecastResponse.json();
      if (!targetResponse.ok) throw new Error(getError(targetPayload));
      if (!forecastResponse.ok) throw new Error(getError(forecastPayload));
      const targetEnvelope = targetPayload as { data?: unknown; meta?: { total?: unknown; totalPages?: unknown } };
      if (!Array.isArray(targetEnvelope.data) || !targetEnvelope.data.every(isTarget) ||
        typeof targetEnvelope.meta?.total !== 'number' || typeof targetEnvelope.meta.totalPages !== 'number') {
        throw new Error('The sales targets API returned an invalid response.');
      }
      setTargets(targetEnvelope.data);
      setTargetTotal(targetEnvelope.meta.total);
      setTargetTotalPages(Math.max(1, targetEnvelope.meta.totalPages));
      setForecast((forecastPayload as { data: Forecast }).data);
    }).catch((cause) => {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Could not load sales targets.');
    });
    return () => controller.abort();
  }, [enabledFeatures, periodStart, periodEnd, refresh, targetPage]);

  useEffect(() => {
    if (!enabledFeatures) return;
    if (!enabledFeatures.includes('sales_targets.forecasting')) {
      setTargetOptions(null);
      setOptionsLoading(false);
      return;
    }
    let controller = new AbortController();
    const loadOptions = async (signal: AbortSignal) => {
      setOptionsLoading(true);
      try {
        const response = await crmApiFetch('/sales-targets/options', { signal });
        if (response.status === 403) {
          setTargetOptions(null);
          setTargetScope('owner');
          return;
        }
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(getError(payload));
        const data = (payload as { data?: unknown }).data;
        if (!isTargetOptions(data)) {
          throw new Error('The target assignment options returned an invalid response.');
        }
        setTargetOptions(data);
        setSelectedOwnerUserId(data.currentUserId);
      } catch (cause) {
        if (!(cause instanceof Error && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Could not load target assignment options.');
      } finally {
        setOptionsLoading(false);
      }
    };
    void loadOptions(controller.signal);
    const reload = () => {
      controller.abort();
      controller = new AbortController();
      setTargetOptions(null);
      setTargetScope('owner');
      setSelectedOwnerUserId('');
      setSelectedDepartmentId('');
      setError('');
      void loadOptions(controller.signal);
    };
    window.addEventListener('myr:organization-changed', reload);
    return () => {
      controller.abort();
      window.removeEventListener('myr:organization-changed', reload);
    };
  }, [enabledFeatures]);

  useEffect(() => {
    const refreshWorkspaceData = () => {
      setTargets([]);
      setForecast(null);
      setTargetTotal(0);
      setTargetTotalPages(1);
      setError('');
      setNotice('');
      setTargetPage(1);
      setRefresh((value) => value + 1);
    };
    window.addEventListener('myr:organization-changed', refreshWorkspaceData);
    return () => window.removeEventListener('myr:organization-changed', refreshWorkspaceData);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    let targetConfig: unknown = {};
    try { targetConfig = JSON.parse(String(form.get('targetConfig') ?? '{}')); }
    catch { setError('Stage probabilities must be valid JSON.'); return; }
    const body = {
      name: String(form.get('name') ?? '').trim(),
      period: String(form.get('period') ?? 'monthly'),
      scope: targetScope,
      periodStart: String(form.get('periodStart') ?? ''),
      periodEnd: String(form.get('periodEnd') ?? ''),
      targetAmount: String(form.get('targetAmount') ?? '0'),
      targetConfig,
      ...(targetScope === 'owner' && targetOptions ? { ownerUserId: selectedOwnerUserId } : {}),
      ...(targetScope === 'team' ? { departmentId: selectedDepartmentId } : {}),
    };
    setError('');
    try {
      const response = await crmApiFetch('/sales-targets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(getError(payload));
      formElement.reset();
      setTargetScope('owner');
      setSelectedOwnerUserId(targetOptions?.currentUserId ?? '');
      setSelectedDepartmentId('');
      setNotice('Sales target created.');
      setTargetPage(1);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the sales target.');
    }
  }

  if (!enabledFeatures) return <section className="leads-page"><p role="status">Loading workspace access…</p></section>;
  if (!enabledFeatures.includes('sales_targets.forecasting')) {
    return <section className="leads-page"><h1>Sales targets unavailable</h1><p>This feature is not included in the workspace plan. Ask your platform administrator to enable it.</p></section>;
  }

  return (
    <section className="leads-page">
      <div className="leads-page-heading"><div><p className="date-label">WORKSPACE / SALES TARGETS</p><h1>Sales targets &amp; forecasting</h1><p className="welcome-copy">Set targets and compare them with weighted open pipeline.</p></div></div>
      {notice && <p className="module-notice" role="status">{notice}</p>}
      {error && <p className="lead-form-error" role="alert">{error}</p>}
      <section className="metric-grid" aria-label="Forecast summary">
        <article className="metric-card"><span>Target</span><strong>{forecast?.targetAmount.toLocaleString() ?? '—'}</strong></article>
        <article className="metric-card"><span>Weighted pipeline</span><strong>{forecast?.weightedPipeline.toLocaleString() ?? '—'}</strong></article>
        <article className="metric-card"><span>Attainment</span><strong>{forecast ? `${(forecast.attainment * 100).toFixed(1)}%` : '—'}</strong></article>
      </section>
      <div className="panel">
        <label>Forecast start<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
        <label>Forecast end<input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
      </div>
      <form className="panel" onSubmit={(event) => void create(event)}>
        <div className="record-dialog-fields">
          <label>Name<input name="name" required maxLength={160} /></label>
          <label>Period<select name="period"><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
          <label>Scope<select name="scope" value={targetScope} disabled={optionsLoading} onChange={(event) => setTargetScope(event.target.value as SalesTarget['scope'])}>
            <option value="owner">Owner</option>
            {targetOptions && <><option value="team" disabled={targetOptions.departments.length === 0}>Team</option><option value="organization">Organization</option></>}
          </select></label>
          {targetScope === 'owner' && targetOptions && <label>Owner<select aria-label="Target owner" value={selectedOwnerUserId} onChange={(event) => setSelectedOwnerUserId(event.target.value)} required>
            <option value="">Choose an owner</option>{targetOptions.members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
          </select></label>}
          {targetScope === 'team' && targetOptions && <label>Team<select aria-label="Target team" value={selectedDepartmentId} onChange={(event) => setSelectedDepartmentId(event.target.value)} required>
            <option value="">Choose a team</option>{targetOptions.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select></label>}
          <label>Start date<input name="periodStart" type="date" defaultValue={defaults.start} required /></label>
          <label>End date<input name="periodEnd" type="date" defaultValue={defaults.end} required /></label>
          <label>Target amount<input name="targetAmount" type="number" min="0" step="0.01" required /></label>
          <label>Stage probabilities<textarea name="targetConfig" defaultValue='{"stageProbabilities":{}}' rows={3} /></label>
        </div>
        <footer><button className="button button-primary" type="submit">Create target</button></footer>
      </form>
      <section className="panel" aria-label="Sales target list">
        <div className="panel-heading"><div><p>PERFORMANCE</p><h2>Targets</h2></div><span>{targetTotal}</span></div>
        {targets.length === 0 ? <p className="empty-state">No sales targets yet.</p> :
          <div className="table-scroll"><table><thead><tr><th>Target</th><th>Period</th><th>Scope</th><th>Amount</th></tr></thead><tbody>
            {targets.map((target) => <tr key={target.id}><td><strong>{target.name}</strong></td><td>{target.periodStart} – {target.periodEnd}</td><td>{target.scope}</td><td>{target.targetAmount}</td></tr>)}
          </tbody></table></div>}
        {targetTotal > 0 && <div className="module-table-footer"><span>Showing {targets.length} of {targetTotal} targets</span><div className="table-pagination"><button type="button" disabled={targetPage <= 1} onClick={() => setTargetPage((current) => Math.max(1, current - 1))}>Previous</button><span>Page {targetPage} of {targetTotalPages}</span><button type="button" disabled={targetPage >= targetTotalPages} onClick={() => setTargetPage((current) => current + 1)}>Next</button></div></div>}
      </section>
    </section>
  );
}
