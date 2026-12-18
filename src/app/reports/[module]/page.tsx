'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import ExportMenu from '../../components/ExportMenu';
import type { ExportDataset } from '../../../lib/data-export';
import { getWorkspaceExportBranding } from '../../../lib/workspace-export-branding';
import { formatConvertedWorkspaceCurrency, useWorkspaceCurrency, useWorkspaceExchangeRate } from '../../../lib/use-workspace-currency';
import { useWorkspaceFeatureAccess, useWorkspaceModuleAccess } from '../../components/WorkspaceModuleAccess';
import { WorkspaceAutoRefreshControl } from '../../components/WorkspaceAutoRefresh';
import styles from './report.module.css';
import ClearModuleDataButton from './ClearModuleDataButton';

type Row = { status: string; count: number; value?: string };
type ReportFilters = { from: string; to: string; category: string };
const emptyFilters: ReportFilters = { from: '', to: '', category: '' };
type Summary = {
  leadsByStatus: Row[]; dealsByStatus: Row[]; activitiesByStatus: Row[];
  moduleReports: { contactsByOwner: Row[]; companiesByStatus: Row[]; vendorsByStatus: Row[]; automationsByStatus: Row[]; emailsByStatus: Row[]; invoicesByStatus: Row[]; teamByRole: Row[]; pipelinesByType: Row[]; auditByAction: Row[] };
};

const titles: Record<string, string> = {
  leads: 'Leads', deals: 'Deals', activities: 'Activities', contacts: 'Contacts', companies: 'Companies',
  vendors: 'Vendors', automation: 'Automation', email: 'Email', 'billing-invoicing': 'Billing & invoicing',
  team: 'Team', pipelines: 'Pipelines', 'audit-logs': 'Audit logs',
};
const colors = [
  'var(--green)',
  'color-mix(in srgb, var(--green) 82%, white)',
  'color-mix(in srgb, var(--green) 66%, white)',
  'color-mix(in srgb, var(--green) 50%, var(--crm-ink))',
  'color-mix(in srgb, var(--green) 36%, var(--crm-ink))',
  'color-mix(in srgb, var(--green) 24%, var(--crm-ink))',
  'var(--green-dark)',
];
const circumference = 2 * Math.PI * 42;

function arcPath(startPercent: number, endPercent: number, outerRadius = 84, innerRadius = 48) {
  const point = (radius: number, percent: number) => {
    const angle = (percent * 3.6 - 90) * Math.PI / 180;
    return [100 + radius * Math.cos(angle), 100 + radius * Math.sin(angle)];
  };
  const startOuter = point(outerRadius, startPercent);
  const endOuter = point(outerRadius, endPercent);
  const endInner = point(innerRadius, endPercent);
  const startInner = point(innerRadius, startPercent);
  const large = endPercent - startPercent > 50 ? 1 : 0;
  return `M ${startOuter[0]} ${startOuter[1]} A ${outerRadius} ${outerRadius} 0 ${large} 1 ${endOuter[0]} ${endOuter[1]} L ${endInner[0]} ${endInner[1]} A ${innerRadius} ${innerRadius} 0 ${large} 0 ${startInner[0]} ${startInner[1]} Z`;
}

export default function ModuleReportPage() {
  const params = useParams<{ module: string }>();
  const moduleName = params.module;
  const title = titles[moduleName];
  const enabledModules = useWorkspaceModuleAccess();
  const enabledFeatures = useWorkspaceFeatureAccess();
  const currency = useWorkspaceCurrency();
  const exchangeRate = useWorkspaceExchangeRate(currency);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<ReportFilters>(emptyFilters);
  const [activeFilters, setActiveFilters] = useState<ReportFilters>(emptyFilters);
  const [filterError, setFilterError] = useState('');

  useEffect(() => {
    let controller: AbortController | null = null;
    const load = () => {
      if (!enabledFeatures) return;
      controller?.abort();
      controller = new AbortController();
      const requestController = controller;
      setSummary(null);
      setError('');
      if (!enabledFeatures.includes(`reports.module.${moduleName}`)) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const query = new URLSearchParams({ module: moduleName });
      if (activeFilters.from) query.set('from', activeFilters.from);
      if (activeFilters.to) query.set('to', activeFilters.to);
      crmApiFetch(`/reports/summary?${query}`, { signal: requestController.signal })
        .then(async (response) => {
          const payload = await response.json();
          if (!response.ok) throw new Error(payload?.error?.message || 'Could not load this report.');
          if (!requestController.signal.aborted) setSummary(payload.data as Summary);
        })
        .catch((cause: unknown) => {
          if (!requestController.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load this report.');
        })
        .finally(() => { if (!requestController.signal.aborted) setLoading(false); });
    };
    load();
    window.addEventListener('myr:organization-changed', load);
    window.addEventListener('myr:workspace-refresh', load);
    return () => { window.removeEventListener('myr:organization-changed', load); window.removeEventListener('myr:workspace-refresh', load); controller?.abort(); };
  }, [moduleName, enabledFeatures, activeFilters.from, activeFilters.to]);

  const rows = useMemo(() => {
    const data = summary?.moduleReports;
    if (!summary || !data) return [];
    const selected: Record<string, Row[]> = {
      leads: summary.leadsByStatus,
      deals: summary.dealsByStatus,
      activities: summary.activitiesByStatus,
      contacts: data.contactsByOwner,
      companies: data.companiesByStatus,
      vendors: data.vendorsByStatus,
      automation: data.automationsByStatus,
      email: data.emailsByStatus,
      'billing-invoicing': data.invoicesByStatus,
      team: data.teamByRole,
      pipelines: data.pipelinesByType,
      'audit-logs': data.auditByAction,
    };
    return selected[moduleName] ?? [];
  }, [moduleName, summary]);

  const filteredRows = activeFilters.category ? rows.filter((row) => row.status === activeFilters.category) : rows;
  const total = filteredRows.reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(1, ...filteredRows.map((row) => row.count));
  const categoryLabel = (row: Row) => moduleName === 'contacts'
    ? `Owner ${rows.findIndex(({ status }) => status === row.status) + 1}`
    : row.status.replaceAll('_', ' ');
  let offset = 0;
  const pie = filteredRows.map((row, index) => {
    const start = offset;
    offset += total ? row.count / total * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${offset}%`;
  }).join(', ');
  const points = filteredRows.map((row, index) => {
    const x = filteredRows.length < 2 ? 300 : 28 + index * 544 / (filteredRows.length - 1);
    const y = 178 - row.count / max * 142;
    return `${x},${y}`;
  }).join(' ');
  const radialRows = filteredRows.map((row) => ({ ...row, percent: total ? row.count / total * 100 : 0 }));
  let sunburstOffset = 0;
  const sunburst = filteredRows.map((row, index) => {
    const start = sunburstOffset;
    sunburstOffset += total ? row.count / total * 100 : 0;
    return { ...row, start, end: sunburstOffset, color: colors[index % colors.length] };
  });
  const circleTiles = filteredRows.map((row, index) => {
    const angle = filteredRows.length < 2 ? 0 : index * Math.PI * 2 / filteredRows.length - Math.PI / 2;
    const percent = total ? row.count / total * 100 : 0;
    return { ...row, x: 110 + (filteredRows.length < 2 ? 0 : 60 * Math.cos(angle)), y: 110 + (filteredRows.length < 2 ? 0 : 60 * Math.sin(angle)), radius: 10 + Math.sqrt(percent) * 3, color: colors[index % colors.length] };
  });

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.from && filters.to && filters.from > filters.to) {
      setFilterError('The start date must be on or before the end date.');
      return;
    }
    setFilterError('');
    setActiveFilters({ ...filters });
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setActiveFilters(emptyFilters);
    setFilterError('');
  }

  async function reportExportDataset(): Promise<ExportDataset> {
    const categoryFilter = activeFilters.category
      ? categoryLabel(rows.find(({ status }) => status === activeFilters.category) ?? { status: activeFilters.category, count: 0 })
      : '';
    const exportRows = filteredRows.map((row) => [
      title,
      categoryLabel(row),
      row.count,
      `${total ? (row.count / total * 100).toFixed(1) : '0.0'}%`,
      row.value === undefined ? '' : formatConvertedWorkspaceCurrency(row.value, currency, exchangeRate),
      activeFilters.from,
      activeFilters.to,
      categoryFilter,
    ]);
    const branding = await getWorkspaceExportBranding();
    return {
      fileName: `${moduleName}-report-${new Date().toISOString().slice(0, 10)}`,
      title: `${title} report`,
      headers: [
        'Module',
        'Category',
        'Record count',
        'Share of filtered total',
        'Value',
        'Created from',
        'Created to',
        'Category filter',
      ],
      rows: exportRows,
      ...branding,
    };
  }

  if (!title) return <main className={styles.page}><h1>Report not found</h1><Link href="/reports">Back to reports</Link></main>;
  const requiredModule: Record<string, string> = { leads: 'leads', deals: 'deals', activities: 'activities', contacts: 'contacts', companies: 'companies', vendors: 'vendors', automation: 'automation', email: 'email', 'billing-invoicing': 'billing-invoicing', team: 'team', pipelines: 'deals', 'audit-logs': 'audit-logs' };
  if (enabledModules === null || enabledFeatures === null) return <main className={styles.page}><p className={styles.empty}>Checking workspace access…</p></main>;
  if (!enabledFeatures.includes(`reports.module.${moduleName}`)) return <main className={styles.page}><h1>Report unavailable</h1><p>This report is not included in your workspace plan.</p><Link href="/reports">Back to available reports</Link></main>;
  if (!enabledModules.includes(requiredModule[moduleName])) return <main className={styles.page}><h1>Report unavailable</h1><p>This module isn’t included in your workspace access.</p><Link href="/reports">Back to available reports</Link></main>;
  return <main className={styles.page} data-report-module={moduleName}>
    <nav className={styles.breadcrumb}><Link href="/reports">Reports</Link><span>›</span><span>{title}</span></nav>
    <header className={styles.header}><div><p>WORKSPACE / REPORTS / {title.toUpperCase()}</p><h1>{title} report</h1><span>Live workspace data, grouped by {moduleName === 'contacts' ? 'record owner' : 'status'}.</span></div><Link className={styles.back} href="/reports">← Back to reports</Link></header>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <form className={styles.filters} onSubmit={applyFilters} aria-label="Report filters">
      <label>Created from<input type="date" value={filters.from} onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))} /></label>
      <label>Created to<input type="date" value={filters.to} onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))} /></label>
      <label>Category
        <select value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}>
          <option value="">All categories</option>
          {rows.map((row) => <option key={row.status} value={row.status}>{categoryLabel(row)}</option>)}
        </select>
      </label>
      <div className={styles.filterActions}>
        <button className="button button-primary" type="submit" disabled={loading}>Apply filters</button>
        <button className="button button-secondary" type="button" onClick={clearFilters} disabled={loading}>Clear</button>
        <ExportMenu dataset={reportExportDataset} label="Export filtered report" disabled={loading || !filteredRows.length} />
      </div>
      <p className={styles.filterHint}>Date filters use the workspace time zone and record creation date.</p>
      {filterError && <p className={styles.filterError} role="alert">{filterError}</p>}
    </form>
    <section className={styles.stats} aria-busy={loading}>
      <article><span>Total records</span><strong>{loading ? '…' : total.toLocaleString()}</strong></article>
      <article><span>Categories</span><strong>{loading ? '…' : filteredRows.length.toLocaleString()}</strong></article>
      {moduleName === 'deals' && <article><span>Won value</span><strong>{loading ? '…' : formatConvertedWorkspaceCurrency(filteredRows.find((row) => row.status === 'won')?.value ?? '0', currency, exchangeRate)}</strong></article>}
      {moduleName === 'billing-invoicing' && <article><span>Invoice value</span><strong>{loading ? '…' : formatConvertedWorkspaceCurrency(filteredRows.reduce((sum, row) => sum + Number(row.value ?? 0), 0), currency, exchangeRate)}</strong></article>}
    </section>
    {loading ? <p className={styles.empty}>Loading {title.toLowerCase()} report…</p> : !filteredRows.length ? <p className={styles.empty}>No {title.toLowerCase()} records match these filters.</p> : <section className={styles.charts}>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>BAR CHART</small><h2>{title} by {moduleName === 'contacts' ? 'owner' : 'status'}</h2></div><b>{total.toLocaleString()} total</b></div>
        <div className={styles.bars}>{filteredRows.map((row, index) => <div className={styles.barRow} key={row.status}><div><span>{categoryLabel(row)}</span><strong>{row.count.toLocaleString()}</strong></div><div className={styles.track}><i style={{ width: `${row.count / max * 100}%`, background: colors[index % colors.length] }} /></div></div>)}</div>
      </article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>LINE CHART</small><h2>{title} trend by category</h2></div><b>{filteredRows.length} categories</b></div>
        <svg className={styles.lineChart} viewBox="0 0 600 220" role="img" aria-label={`${title} record counts across categories`}><line x1="20" y1="190" x2="580" y2="190" /><line x1="20" y1="28" x2="20" y2="190" /><polyline points={points} />{filteredRows.map((row, index) => { const x = filteredRows.length < 2 ? 300 : 28 + index * 544 / (filteredRows.length - 1); const y = 178 - row.count / max * 142; return <circle key={row.status} cx={x} cy={y} r="5" aria-label={`${row.status}: ${row.count}`} />; })}</svg>
        <div className={styles.lineLabels}>{filteredRows.map((row) => <span key={row.status}>{categoryLabel(row)}</span>)}</div>
      </article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>SHARE OF TOTAL</small><h2>{title} distribution</h2></div></div><div className={styles.pieWrap}><div className={styles.pie} style={{ background: `conic-gradient(${pie})` }} role="img" aria-label={`${title} distribution chart`} /><ul className={styles.legend}>{filteredRows.map((row, index) => <li key={row.status}><i style={{ background: colors[index % colors.length] }} /><span>{categoryLabel(row)}</span><strong>{total ? Math.round(row.count / total * 100) : 0}%</strong></li>)}</ul></div></article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>SUNBURST</small><h2>{title} by category</h2></div><b>{total.toLocaleString()} records</b></div><div className={styles.sunburstWrap}><svg className={styles.sunburst} viewBox="0 0 200 200" role="img" aria-label={`${title} sunburst chart`}>{sunburst.map((row) => <path key={row.status} d={row.end - row.start >= 99.9 ? '' : arcPath(row.start, row.end)} fill={row.color} />)}{sunburst.length === 1 && <circle cx="100" cy="100" r="66" fill="none" stroke="var(--green)" strokeWidth="36" />}<circle cx="100" cy="100" r="43" fill="var(--surface)" /><text x="100" y="96" textAnchor="middle">{total.toLocaleString()}</text><text x="100" y="112" textAnchor="middle">TOTAL</text></svg></div></article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>RADIAL BREAKDOWN</small><h2>{title} share by category</h2></div></div><div className={styles.radialGrid}>{radialRows.map((row, index) => <div className={styles.radialItem} key={row.status}><svg viewBox="0 0 100 100" role="img" aria-label={`${categoryLabel(row)}: ${Math.round(row.percent)} percent`}><circle className={styles.radialTrack} cx="50" cy="50" r="42" /><circle className={styles.radialValue} cx="50" cy="50" r="42" style={{ strokeDasharray: `${circumference * row.percent / 100} ${circumference}`, stroke: colors[index % colors.length] }} /><text x="50" y="54">{Math.round(row.percent)}%</text></svg><span>{categoryLabel(row)}</span></div>)}</div></article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>TREEMAP</small><h2>{title} record share</h2></div></div><div className={styles.treeMap}>{filteredRows.map((row, index) => { const columns = Math.max(2, Math.round(row.count / total * 12)); const rowSpan = Math.max(2, Math.round(row.count / total * 8)); return <div key={row.status} style={{ gridColumn: `span ${columns}`, gridRow: `span ${rowSpan}`, background: `color-mix(in srgb, ${colors[index % colors.length]} 18%, var(--surface))`, borderColor: colors[index % colors.length] }}><strong>{categoryLabel(row)}</strong><span>{row.count} · {Math.round(row.count / total * 100)}%</span></div>; })}</div></article>
      <article className={styles.chartCard}><div className={styles.chartTitle}><div><small>CIRCULAR TREEMAP</small><h2>{title} by category</h2></div></div><svg className={styles.circleTree} viewBox="0 0 220 220" role="img" aria-label={`${title} circular treemap sized by record count`}>{circleTiles.map((tile) => <g key={tile.status}><circle cx={tile.x} cy={tile.y} r={tile.radius} fill={`color-mix(in srgb, ${tile.color} 28%, var(--surface))`} stroke={tile.color} /><text x={tile.x} y={tile.y - 2}>{categoryLabel(tile)}</text><text className={styles.circleTreeCount} x={tile.x} y={tile.y + 11}>{tile.count}</text></g>)}</svg></article>
    </section>}
    {['leads', 'deals', 'activities', 'contacts', 'companies', 'vendors', 'automation', 'email', 'billing-invoicing', 'audit-logs'].includes(moduleName) && <ClearModuleDataButton module={moduleName} title={title} />}
    <p className={styles.note}>Charts use active workspace records and refresh each time you open the report.</p>
  </main>;
}
