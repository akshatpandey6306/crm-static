'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import ExportMenu from '../../components/ExportMenu';
import { getWorkspaceExportBranding } from '../../../lib/workspace-export-branding';
import type { ExportDataset } from '../../../lib/data-export';
import styles from './ReportsManager.module.css';
import { formatConvertedWorkspaceCurrency, useWorkspaceCurrency, useWorkspaceExchangeRate } from '../../../lib/use-workspace-currency';
import { useWorkspaceFeatureAccess, useWorkspaceModuleAccess } from '../../components/WorkspaceModuleAccess';
import { useWorkspaceAutoRefresh } from '../../components/WorkspaceAutoRefresh';

type Summary = {
  generatedAt: string;
  metrics: {
    totalLeads: number;
    openDeals: number;
    openPipelineValue: string;
    wonRevenue: string;
    openActivities: number;
    completedActivities: number;
  };
  leadsByStatus: Array<{ status: string; count: number }>;
  dealsByStatus: Array<{ status: string; count: number; value?: string }>;
  activitiesByStatus: Array<{ status: string; count: number }>;
  moduleReports?: { contactsByOwner: Array<{status:string;count:number}>; companiesByStatus: Array<{status:string;count:number}>; vendorsByStatus: Array<{status:string;count:number}>; automationsByStatus: Array<{status:string;count:number}>; emailsByStatus: Array<{status:string;count:number}>; invoicesByStatus: Array<{status:string;count:number;value?:string}>; teamByRole: Array<{status:string;count:number}>; pipelinesByType: Array<{status:string;count:number}>; auditByAction: Array<{status:string;count:number}> };
};

function normalizeSummary(value: unknown): Summary {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const metricsSource = source.metrics && typeof source.metrics === 'object' ? source.metrics as Record<string, unknown> : {};
  const moduleSource = source.moduleReports && typeof source.moduleReports === 'object' ? source.moduleReports as Record<string, unknown> : {};
  const rows = (input: unknown): Array<{ status: string; count: number; value?: string }> => Array.isArray(input)
    ? input.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      const row = entry as Record<string, unknown>;
      return [{ status: typeof row.status === 'string' ? row.status : 'unknown', count: Number(row.count) || 0, ...(row.value === undefined ? {} : { value: String(row.value) }) }];
    })
    : [];
  const number = (key: string) => Number(metricsSource[key]) || 0;
  return {
    generatedAt: typeof source.generatedAt === 'string' ? source.generatedAt : new Date().toISOString(),
    metrics: { totalLeads: number('totalLeads'), openDeals: number('openDeals'), openPipelineValue: String(metricsSource.openPipelineValue ?? '0'), wonRevenue: String(metricsSource.wonRevenue ?? '0'), openActivities: number('openActivities'), completedActivities: number('completedActivities') },
    leadsByStatus: rows(source.leadsByStatus), dealsByStatus: rows(source.dealsByStatus), activitiesByStatus: rows(source.activitiesByStatus),
    moduleReports: {
      contactsByOwner: rows(moduleSource.contactsByOwner), companiesByStatus: rows(moduleSource.companiesByStatus),
      vendorsByStatus: rows(moduleSource.vendorsByStatus), automationsByStatus: rows(moduleSource.automationsByStatus),
      emailsByStatus: rows(moduleSource.emailsByStatus), invoicesByStatus: rows(moduleSource.invoicesByStatus),
      teamByRole: rows(moduleSource.teamByRole), pipelinesByType: rows(moduleSource.pipelinesByType), auditByAction: rows(moduleSource.auditByAction),
    },
  };
}

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Something went wrong. Please try again.';
  const result = payload as { error?: { message?: unknown }; message?: unknown };
  const message = result.error?.message ?? result.message;
  return typeof message === 'string' ? message : 'Something went wrong. Please try again.';
}

function label(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function ReportsManager() {
  const workspaceCurrency = useWorkspaceCurrency();
  const exchangeRate = useWorkspaceExchangeRate(workspaceCurrency);
  const enabledModules = useWorkspaceModuleAccess();
  const enabledFeatures = useWorkspaceFeatureAccess();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModuleReportsUpgrade, setShowModuleReportsUpgrade] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useWorkspaceAutoRefresh(setRefresh);
  const [selectedReport, setSelectedReport] = useState('leads');

  useEffect(() => {
    let controller: AbortController | null = null;
    let active = true;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const requestController = controller;
      if (!enabledFeatures) return;
      setLoading(true);
      setError('');
      setSummary(null);
      try {
        if (!enabledFeatures.includes('reports.overall')) {
          setLoading(false);
          return;
        }
        const response = await crmApiFetch('/reports/summary', { signal: requestController.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (active) setSummary(normalizeSummary(payload?.data));
      } catch (cause) {
        if (!active || (cause instanceof Error && cause.name === 'AbortError')) return;
        setError(cause instanceof Error && cause.message.includes('fetch')
          ? 'Could not reach the CRM API. Start the API server and try again.'
          : cause instanceof Error ? cause.message : 'Could not load reports.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    window.addEventListener('myr:organization-changed', load);
    return () => { active = false; window.removeEventListener('myr:organization-changed', load); controller?.abort(); };
  }, [refresh, enabledFeatures]);

  const maximum = Math.max(
    1,
    ...(summary?.leadsByStatus.map((item) => item.count) ?? []),
    ...(summary?.dealsByStatus.map((item) => item.count) ?? []),
    ...(summary?.activitiesByStatus.map((item) => item.count) ?? []),
  );

  function reportRows<T extends { status: string; count: number }>(items: T[], value?: (item: T) => string) {
    if (!items.length) return <p className={styles.empty}>No active records yet.</p>;
    return <ul className={styles.breakdown}>{items.map((item) => <li key={item.status}>
      <div className={styles.rowLabel}><span>{label(item.status)}</span><strong>{item.count}{value ? ` · ${value(item)}` : ''}</strong></div>
      <div className={styles.track} role="progressbar" aria-label={`${label(item.status)} count`} aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={item.count}>
        <span style={{ width: `${Math.min(100, item.count / maximum * 100)}%` }} />
      </div>
    </li>)}</ul>;
  }

  const metrics = summary?.metrics;
  const overallReportDataset = async (): Promise<ExportDataset> => {
    if (!summary) throw new Error('The overall report is not ready to export.');
    const branding = await getWorkspaceExportBranding();
    const rows: unknown[][] = [
      ['Overview', 'Active leads', metrics?.totalLeads ?? 0, '', ''],
      ['Overview', 'Open deals', metrics?.openDeals ?? 0, '', ''],
      ['Overview', 'Open pipeline value', '', formatConvertedWorkspaceCurrency(metrics?.openPipelineValue ?? '0', workspaceCurrency, exchangeRate), ''],
      ['Overview', 'Won revenue', '', formatConvertedWorkspaceCurrency(metrics?.wonRevenue ?? '0', workspaceCurrency, exchangeRate), ''],
      ['Overview', 'Open activities', metrics?.openActivities ?? 0, '', ''],
      ['Overview', 'Completed activities', metrics?.completedActivities ?? 0, '', ''],
    ];
    const addBreakdown = (section: string, items: Array<{ status: string; count: number; value?: string }>) => {
      const total = items.reduce((sum, item) => sum + item.count, 0);
      for (const item of items) {
        rows.push([
          section,
          label(item.status),
          item.count,
          item.value === undefined ? '' : formatConvertedWorkspaceCurrency(item.value, workspaceCurrency, exchangeRate),
          `${total ? (item.count / total * 100).toFixed(1) : '0.0'}%`,
        ]);
      }
    };
    addBreakdown('Leads by status', summary.leadsByStatus);
    addBreakdown('Deals by status', summary.dealsByStatus);
    addBreakdown('Activities by status', summary.activitiesByStatus);
    if (summary.moduleReports) {
      const sections: Array<[string, Array<{ status: string; count: number; value?: string }>]> = [
        ['Contacts by owner', summary.moduleReports.contactsByOwner],
        ['Companies by status', summary.moduleReports.companiesByStatus],
        ['Vendors by status', summary.moduleReports.vendorsByStatus],
        ['Automation by status', summary.moduleReports.automationsByStatus],
        ['Email by status', summary.moduleReports.emailsByStatus],
        ['Invoices by status', summary.moduleReports.invoicesByStatus],
        ['Team by role', summary.moduleReports.teamByRole],
        ['Pipelines by type', summary.moduleReports.pipelinesByType],
        ['Audit logs by action', summary.moduleReports.auditByAction],
      ];
      for (const [section, items] of sections) addBreakdown(section, items);
    }
    return {
      fileName: `workspace-overall-report-${new Date().toISOString().slice(0, 10)}`,
      title: 'Workspace overall report',
      headers: ['Section', 'Metric / category', 'Record count', 'Value', 'Share'],
      rows,
      ...branding,
    };
  };
  const allModuleCards: Array<[string, string, string, number | undefined]> = [
    ['leads', 'leads', 'Leads', summary?.metrics.totalLeads],
    ['deals', 'deals', 'Deals', summary?.dealsByStatus.reduce((total, item) => total + item.count, 0)],
    ['activities', 'activities', 'Activities', summary?.activitiesByStatus.reduce((total, item) => total + item.count, 0)],
    ['contacts', 'contacts', 'Contacts', summary?.moduleReports?.contactsByOwner.reduce((sum, item) => sum + item.count, 0)],
    ['companies', 'companies', 'Companies', summary?.moduleReports?.companiesByStatus.reduce((sum, item) => sum + item.count, 0)],
    ['vendors', 'vendors', 'Vendors', summary?.moduleReports?.vendorsByStatus.reduce((sum, item) => sum + item.count, 0)],
    ['automation', 'automation', 'Automation', summary?.moduleReports?.automationsByStatus.reduce((sum, item) => sum + item.count, 0)],
    ['email', 'email', 'Email', summary?.moduleReports?.emailsByStatus.reduce((sum, item) => sum + item.count, 0)],
    ['billing-invoicing', 'billing-invoicing', 'Billing & invoicing', summary?.moduleReports?.invoicesByStatus.reduce((sum, item) => sum + item.count, 0)],
    ['team', 'team', 'Team', summary?.moduleReports?.teamByRole.reduce((sum, item) => sum + item.count, 0)],
    ['pipelines', 'deals', 'Pipelines', summary?.moduleReports?.pipelinesByType.reduce((sum, item) => sum + item.count, 0)],
    ['audit-logs', 'audit-logs', 'Audit logs', summary?.moduleReports?.auditByAction.reduce((sum, item) => sum + item.count, 0)],
  ];
  const moduleCards = enabledModules === null || enabledFeatures === null ? [] : allModuleCards.filter(
    ([slug, feature]) => enabledModules.includes(feature) && enabledFeatures.includes(`reports.module.${slug}`),
  );
  const hasOverallReport = enabledFeatures?.includes('reports.overall') === true;
  const canShowReportsModule = enabledModules?.includes('reports') === true && enabledFeatures !== null;

  return <section className={styles.feature}>
    <header className={styles.heading}>
      <div><p className="date-label">WORKSPACE / REPORTS</p><h1>Reports</h1><p className="welcome-copy">A live view of pipeline, lead, and team activity.</p></div>
      <div className={styles.headingActions}>
        {hasOverallReport && <ExportMenu dataset={overallReportDataset} label="Export overall report" disabled={loading || !summary} />}
        {hasOverallReport && <button className="button button-secondary" type="button" onClick={() => setRefresh((value) => value + 1)} disabled={loading} aria-label="Refresh reports">↻ Refresh</button>}
      </div>
    </header>
    {enabledFeatures === null && <p className={styles.empty}>Checking report access…</p>}
    {enabledFeatures !== null && !hasOverallReport && !moduleCards.length && <p className={styles.empty}>No report features are included in this workspace plan.</p>}
    {canShowReportsModule && <section aria-labelledby="module-reports-title">
      <div className={styles.moduleHeading}><div><p>WORKSPACE ACTIVITY</p><h2 id="module-reports-title">Reports by module</h2></div><span>LIVE RECORD COUNTS</span></div>
      {moduleCards.length ? <div className={styles.reportPicker} aria-busy={loading}>
        <label htmlFor="module-report-select">Choose a module report<select id="module-report-select" value={moduleCards.some(([slug]) => slug === selectedReport) ? selectedReport : moduleCards[0]?.[0] ?? ''} onChange={(event) => setSelectedReport(event.target.value)}>{moduleCards.map(([slug, , name]) => <option key={slug} value={slug}>{name}</option>)}</select></label>
        {moduleCards.map(([slug, , name, count]) => slug === (moduleCards.some(([itemSlug]) => itemSlug === selectedReport) ? selectedReport : moduleCards[0]?.[0]) ? <div className={styles.selectedReport} key={slug}><span>{loading ? 'Loading…' : `${Number(count ?? 0).toLocaleString()} records`}</span><Link className="button button-primary" href={`/reports/${slug}`}>Open {name} report</Link></div> : null)}
      </div> : <div className={styles.reportLocked}>
        <div><strong>Module-wise reports are locked</strong><span>Upgrade to Business to see reports by module.</span></div>
        <button className={styles.reportLockButton} type="button" aria-label="Upgrade to Business for module-wise reports" onClick={() => setShowModuleReportsUpgrade(true)}>🔒</button>
      </div>}
    </section>}
    {error && <div className="leads-error" role="alert"><span>{error}</span>{error.toLowerCase().includes('token') || error.toLowerCase().includes('authenticated') ? <Link href="/sign-in">Sign in</Link> : <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>}</div>}
    {hasOverallReport && enabledModules?.some((module) => ['leads', 'deals', 'activities'].includes(module)) && <div className={styles.metricGrid} aria-label="Workspace report metrics" aria-busy={loading}>
      {enabledModules?.includes('deals') && <><article className={styles.metric}><span>Open pipeline</span><strong>{loading ? '...' : formatConvertedWorkspaceCurrency(metrics?.openPipelineValue ?? '0', workspaceCurrency, exchangeRate)}</strong><small>{metrics?.openDeals ?? 0} open deals</small></article>
      <article className={styles.metric}><span>Won revenue</span><strong>{loading ? '...' : formatConvertedWorkspaceCurrency(metrics?.wonRevenue ?? '0', workspaceCurrency, exchangeRate)}</strong><small>From won deals</small></article></>}
      {enabledModules?.includes('leads') && <article className={styles.metric}><span>Active leads</span><strong>{loading ? '...' : metrics?.totalLeads ?? 0}</strong><small>Across all lead statuses</small></article>}
      {enabledModules?.includes('activities') && <><article className={styles.metric}><span>Open activities</span><strong>{loading ? '...' : metrics?.openActivities ?? 0}</strong><small>Open or in progress</small></article>
      <article className={styles.metric}><span>Completed activities</span><strong>{loading ? '...' : metrics?.completedActivities ?? 0}</strong><small>Marked completed</small></article></>}
    </div>}
    {hasOverallReport && <div className={styles.reportGrid} aria-busy={loading}>
      {enabledModules?.includes('leads') && <section className={styles.reportPanel} aria-labelledby="lead-breakdown-title"><div className={styles.panelHeading}><div><p>ACQUISITION</p><h2 id="lead-breakdown-title">Lead status</h2></div><span>LEADS</span></div>{loading ? <p className={styles.empty}>Loading report...</p> : reportRows(summary?.leadsByStatus ?? [])}</section>}
      {enabledModules?.includes('deals') && <section className={styles.reportPanel} aria-labelledby="deal-breakdown-title"><div className={styles.panelHeading}><div><p>PIPELINE</p><h2 id="deal-breakdown-title">Deal outcomes</h2></div><span>DEALS</span></div>{loading ? <p className={styles.empty}>Loading report...</p> : reportRows(summary?.dealsByStatus ?? [], (item) => formatConvertedWorkspaceCurrency(item.value ?? '0', workspaceCurrency, exchangeRate))}</section>}
      {enabledModules?.includes('activities') && <section className={styles.reportPanel} aria-labelledby="activity-breakdown-title"><div className={styles.panelHeading}><div><p>TEAM WORKLOAD</p><h2 id="activity-breakdown-title">Activity status</h2></div><span>ACTIVITIES</span></div>{loading ? <p className={styles.empty}>Loading report...</p> : reportRows(summary?.activitiesByStatus ?? [])}</section>}
    </div>}
    {summary?.generatedAt && <p className={styles.timestamp}>Updated {new Date(summary.generatedAt).toLocaleString()}</p>}
    {showModuleReportsUpgrade && <div className={styles.upgradeBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowModuleReportsUpgrade(false); }}>
      <section className={styles.upgradeDialog} role="dialog" aria-modal="true" aria-labelledby="module-reports-upgrade-title">
        <button className={styles.upgradeClose} type="button" aria-label="Close dialog" onClick={() => setShowModuleReportsUpgrade(false)}>×</button>
        <span className={styles.upgradeLock} aria-hidden="true">🔒</span>
        <h2 id="module-reports-upgrade-title">Upgrade to Business</h2>
        <p>Upgrade this workspace to Business to see module-wise reports. Workspace data and settings remain isolated to this workspace.</p>
        <Link className="button button-primary" href="/settings/billing">View upgrade options</Link>
      </section>
    </div>}
  </section>;
}
