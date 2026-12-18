'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ActionMenu from './ActionMenu';
import PipelineDistributionChart from './PipelineDistributionChart';
import PieBarChart from './PieBarChart';
import { crmApiFetch } from '../../lib/api-client';
import { useWorkspaceModuleAccess } from './WorkspaceModuleAccess';
import { useWorkspaceAutoRefresh } from './WorkspaceAutoRefresh';
import { formatConvertedWorkspaceCurrency, useWorkspaceCurrency, useWorkspaceExchangeRate } from '../../lib/use-workspace-currency';
import NavigationIcon from './NavigationIcon';

type Summary = {
  metrics: {
    totalLeads: number;
    openDeals: number;
    openPipelineValue: string;
    wonRevenue: string;
    openActivities: number;
    completedActivities: number;
  };
  dealsByStatus: Array<{ status: string; count: number; value: string }>;
  leadsByStatus: Array<{ status: string; count: number }>;
};

type SalesPeriod = '30d' | '90d' | '12m';
type SalesPeriodData = {
  leadsCreated: number;
  convertedLeads: number;
  conversionRate: number;
  dealsCreated: number;
  wonDeals: number;
  lostDeals: number;
  winRate: number;
  averageWonDealValue: string;
  activitiesCreated: number;
  leadsByStatus: Array<{ status: string; count: number }>;
};
type SalesAnalytics = {
  period: SalesPeriod;
  range: { from: string; to: string; previousFrom: string; previousTo: string };
  current: SalesPeriodData;
  previous: SalesPeriodData;
  leadAging: Array<{ label: string; count: number }>;
};

type PipelineStage = { id: string; name: string; position: number };
type Pipeline = { id: string; name: string; isDefault: boolean; stages: PipelineStage[] };
type Deal = {
  id: string;
  name: string;
  value: string;
  closeDate: string | null;
  company: { name: string } | null;
  pipeline: { id: string; name: string };
  stage: PipelineStage;
  owner: string;
};

type Activity = {
  id: string;
  title: string;
  type: string;
  status: string;
  dueAt: string | null;
  createdAt: string;
  createdByName: string;
  assignedToName: string | null;
  relatedToName: string | null;
};

type DashboardData = {
  summary: Summary;
  pipelines: Pipeline[];
  deals: Deal[];
  recentActivities: Activity[];
  upcomingActivities: Activity[];
};

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Could not load dashboard data.';
  const result = payload as { error?: { message?: unknown }; message?: unknown };
  const message = result.error?.message ?? result.message;
  return typeof message === 'string' ? message : 'Could not load dashboard data.';
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—';
}

function dateLabel(value: string | null) {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No due date';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

function periodComparison(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 'No change from prior period' : `+${current} from prior period`;
  const change = Math.round(((current - previous) / previous) * 100);
  return `${change > 0 ? '+' : ''}${change}% vs prior period`;
}

function rateComparison(current: number, previous: number) {
  const difference = Number((current - previous).toFixed(1));
  return `${difference > 0 ? '+' : ''}${difference} percentage points vs prior period`;
}

async function getData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await crmApiFetch(path, { signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(errorMessage(payload));
  return payload as T;
}

export default function DashboardLivePanels() {
  const workspaceCurrency = useWorkspaceCurrency();
  const exchangeRate = useWorkspaceExchangeRate(workspaceCurrency);
  const currency = (value: string | number) => formatConvertedWorkspaceCurrency(value, workspaceCurrency, exchangeRate);
  const enabledModules = useWorkspaceModuleAccess();
  const modulesReady = enabledModules !== null;
  const leadsEnabled = enabledModules?.includes('leads') ?? false;
  const dealsEnabled = enabledModules?.includes('deals') ?? false;
  const activitiesEnabled = enabledModules?.includes('activities') ?? false;
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [salesPeriod, setSalesPeriod] = useState<SalesPeriod>('30d');
  const [salesAnalytics, setSalesAnalytics] = useState<SalesAnalytics | null>(null);
  useWorkspaceAutoRefresh(setRefresh);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function load() {
      if (!modulesReady) return;
      setLoading(true);
      setError('');
      const [summaryResult, pipelinesResult, dealsResult, recentResult, upcomingResult, salesAnalyticsResult] = await Promise.allSettled([
        getData<{ data: Summary }>('/dashboard/summary', controller.signal),
        dealsEnabled ? getData<{ data: Pipeline[] }>('/pipelines', controller.signal) : Promise.resolve({ data: [] as Pipeline[] }),
        dealsEnabled ? getData<{ data: Deal[] }>('/deals?page=1&pageSize=100&sortBy=createdAt&sortOrder=desc', controller.signal) : Promise.resolve({ data: [] as Deal[] }),
        activitiesEnabled ? getData<{ data: Activity[] }>('/activities?page=1&pageSize=4&sortBy=createdAt&sortOrder=desc', controller.signal) : Promise.resolve({ data: [] as Activity[] }),
        activitiesEnabled ? getData<{ data: Activity[] }>('/activities?status=open&page=1&pageSize=4&sortBy=dueAt&sortOrder=asc', controller.signal) : Promise.resolve({ data: [] as Activity[] }),
        getData<{ data: SalesAnalytics }>(`/dashboard/analytics?period=${salesPeriod}`, controller.signal),
      ]);
      if (!active || controller.signal.aborted) return;
      const emptySummary: Summary = { metrics: { totalLeads: 0, openDeals: 0, openPipelineValue: '0', wonRevenue: '0', openActivities: 0, completedActivities: 0 }, dealsByStatus: [], leadsByStatus: [] };
      const firstFailure = [summaryResult, pipelinesResult, dealsResult, recentResult, upcomingResult, salesAnalyticsResult].find((result) => result.status === 'rejected');
      const reason = firstFailure?.status === 'rejected' ? firstFailure.reason : null;
      setData({
        summary: summaryResult.status === 'fulfilled' ? summaryResult.value.data : emptySummary,
        pipelines: pipelinesResult.status === 'fulfilled' ? pipelinesResult.value.data : [],
        deals: dealsResult.status === 'fulfilled' ? dealsResult.value.data : [],
        recentActivities: recentResult.status === 'fulfilled' ? recentResult.value.data : [],
        upcomingActivities: upcomingResult.status === 'fulfilled' ? upcomingResult.value.data : [],
      });
      setSalesAnalytics(salesAnalyticsResult.status === 'fulfilled' ? salesAnalyticsResult.value.data : null);
      if (reason) setError(reason instanceof Error && reason.message.includes('fetch') ? 'Could not reach the CRM API. Check that the API server is running.' : reason instanceof Error ? reason.message : 'Some overview data could not be loaded.');
      setLoading(false);
    }
    void load();
    return () => { active = false; controller.abort(); };
  }, [activitiesEnabled, dealsEnabled, modulesReady, refresh, salesPeriod]);

  useEffect(() => {
    const refreshDemoData = () => setRefresh((value) => value + 1);
    window.addEventListener('myr:demo-data-changed', refreshDemoData);
    window.addEventListener('myr:organization-changed', refreshDemoData);
    return () => {
      window.removeEventListener('myr:demo-data-changed', refreshDemoData);
      window.removeEventListener('myr:organization-changed', refreshDemoData);
    };
  }, []);

  const metrics = data?.summary.metrics;
  const dealOutcomes = data?.summary.dealsByStatus ?? [];
  const totalValue = dealOutcomes.reduce((total, item) => total + Number(item.value || 0), 0);
  const largestOutcome = dealOutcomes.reduce<(typeof dealOutcomes)[number] | null>(
    (largest, item) => !largest || Number(item.value) > Number(largest.value) ? item : largest,
    null,
  );
  const selectedPipeline = data?.pipelines.find((pipeline) => pipeline.isDefault) ?? data?.pipelines[0] ?? null;
  const pipelineStages = [...(selectedPipeline?.stages ?? [])].sort((first, second) => first.position - second.position);
  const pipelineDeals = data?.deals.filter((deal) => deal.pipeline.id === selectedPipeline?.id) ?? [];
  const outcomeColors: Record<string, string> = { open: '#7457E8', won: '#2DB69A', lost: '#F07867' };
  const metricCards = [
    ...(leadsEnabled ? [
    { label: 'Total leads', value: loading ? '…' : String(metrics?.totalLeads ?? 0), note: 'Active workspace leads', icon: 'users', tone: 'mint', href: '/leads' },
    ] : []),
    ...(dealsEnabled ? [
    { label: 'Open deals', value: loading ? '…' : String(metrics?.openDeals ?? 0), note: 'Active opportunities', icon: 'briefcase', tone: 'peach', href: '/deals?status=open' },
    { label: 'Pipeline value', value: loading ? '…' : currency(metrics?.openPipelineValue ?? 0), note: 'Value of open deals', icon: 'coins', tone: 'lavender', href: '/deals?status=open' },
    { label: 'Won revenue', value: loading ? '…' : currency(metrics?.wonRevenue ?? 0), note: 'Value of won deals', icon: 'trophy', tone: 'yellow', href: '/deals?status=won' },
    ] : []),
  ];

  if (!modulesReady) return null;
  const showDealPanels = dealsEnabled;
  const showActivityPanel = activitiesEnabled;
  const periodName = salesPeriod === '30d' ? 'Last 30 days' : salesPeriod === '90d' ? 'Last 90 days' : 'Last 365 days';

  return <>
    {error && <div className="leads-error" role="alert"><span>{error}</span>{error.toLowerCase().includes('authenticated') || error.toLowerCase().includes('token') ? <Link href="/sign-in">Sign in</Link> : <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>}</div>}

    {metricCards.length > 0 && <section className="overview-performance" aria-label="Workspace performance">
      <div className="metric-grid" aria-label="CRM summary" aria-busy={loading}>
        {metricCards.map((metric) => <Link className="metric-card metric-card-link" key={metric.label} href={metric.href} aria-label={`View ${metric.label} in ${metric.href === '/leads' ? 'Leads' : 'Deals'}`}>
          <div className="metric-top"><span>{metric.label}</span><span className={`metric-icon ${metric.tone}`} aria-hidden="true"><NavigationIcon name={metric.icon} /></span></div>
          <div className="metric-value">{metric.value}</div>
          <div className="metric-foot"><span>{metric.note}</span></div>
        </Link>)}
      </div>
    </section>}

    {(leadsEnabled || dealsEnabled || activitiesEnabled) && <section className="panel dashboard-sales-analytics" aria-label="Sales analytics">
      <header className="dashboard-panel-heading">
        <div><span className="dashboard-eyebrow">PERFORMANCE TRENDS</span><h2>Sales analytics</h2><p>{periodName} in workspace calendar time compared with the previous equivalent period</p></div>
        <label className="dashboard-period-select">Reporting period
          <select aria-label="Sales analytics reporting period" value={salesPeriod} onChange={(event) => setSalesPeriod(event.target.value as SalesPeriod)}>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="12m">Last 365 days</option>
          </select>
        </label>
      </header>
      <div className="dashboard-analytics-grid" aria-busy={loading}>
        {leadsEnabled && <article className="dashboard-analytics-metric"><span>New leads</span><strong>{loading ? '…' : salesAnalytics?.current.leadsCreated ?? 0}</strong><small>{salesAnalytics ? periodComparison(salesAnalytics.current.leadsCreated, salesAnalytics.previous.leadsCreated) : 'Period comparison unavailable'}</small></article>}
        {dealsEnabled && <>
          <article className="dashboard-analytics-metric"><span>Deals created</span><strong>{loading ? '…' : salesAnalytics?.current.dealsCreated ?? 0}</strong><small>{salesAnalytics ? periodComparison(salesAnalytics.current.dealsCreated, salesAnalytics.previous.dealsCreated) : 'Period comparison unavailable'}</small></article>
          <article className="dashboard-analytics-metric"><span>Won / lost deals closed in period</span><strong>{loading ? '…' : `${salesAnalytics?.current.wonDeals ?? 0} / ${salesAnalytics?.current.lostDeals ?? 0}`}</strong><small>{salesAnalytics ? periodComparison(salesAnalytics.current.wonDeals, salesAnalytics.previous.wonDeals) : 'Period comparison unavailable'}</small></article>
          <article className="dashboard-analytics-metric"><span>Win rate</span><strong>{loading ? '…' : `${salesAnalytics?.current.winRate ?? 0}%`}</strong><small>{salesAnalytics ? rateComparison(salesAnalytics.current.winRate, salesAnalytics.previous.winRate) : 'Period comparison unavailable'}</small></article>
          <article className="dashboard-analytics-metric"><span>Average won deal</span><strong>{loading ? '…' : currency(salesAnalytics?.current.averageWonDealValue ?? 0)}</strong><small>{salesAnalytics ? periodComparison(Number(salesAnalytics.current.averageWonDealValue), Number(salesAnalytics.previous.averageWonDealValue)) : 'Period comparison unavailable'}</small></article>
        </>}
        {activitiesEnabled && <article className="dashboard-analytics-metric"><span>Activities created</span><strong>{loading ? '…' : salesAnalytics?.current.activitiesCreated ?? 0}</strong><small>{salesAnalytics ? periodComparison(salesAnalytics.current.activitiesCreated, salesAnalytics.previous.activitiesCreated) : 'Period comparison unavailable'}</small></article>}
      </div>
      {leadsEnabled && <PieBarChart
        title={`${periodName} lead status mix`}
        unit="leads"
        eyebrow="LEAD STATUS MIX"
        description="Leads created in this period, grouped by their current status."
        items={(salesAnalytics?.current.leadsByStatus ?? []).map((item) => ({ label: item.status.replace(/\b\w/g, (letter) => letter.toUpperCase()), value: item.count, color: ({ new: '#7457E8', contacted: '#E0AA37', qualified: '#2DB69A', disqualified: '#F07867' } as Record<string, string>)[item.status] ?? '#7457E8' }))}
      />}
      {leadsEnabled && <div className="dashboard-analytics-grid">
        <article className="dashboard-analytics-metric"><span>Lead conversion</span><strong>{loading ? '…' : `${salesAnalytics?.current.convertedLeads ?? 0} / ${salesAnalytics?.current.leadsCreated ?? 0}`}</strong><small>{salesAnalytics ? `${salesAnalytics.current.conversionRate}% converted in this cohort` : 'Period comparison unavailable'}</small></article>
        <article className="dashboard-analytics-metric"><span>Open lead aging</span><strong>{loading ? '…' : salesAnalytics?.leadAging.reduce((total, item) => total + item.count, 0) ?? 0}</strong><small>Open leads by days since creation</small></article>
      </div>}
      {leadsEnabled && <PieBarChart
        title="Lead conversion funnel"
        unit="leads"
        eyebrow="LEAD CONVERSION"
        description="Leads created in this period and those with a persisted conversion record."
        items={[
          { label: 'Created', value: salesAnalytics?.current.leadsCreated ?? 0, color: '#7457E8' },
          { label: 'Converted', value: salesAnalytics?.current.convertedLeads ?? 0, color: '#2DB69A' },
        ]}
      />}
      {leadsEnabled && <PieBarChart
        title="Open lead aging"
        unit="leads"
        eyebrow="LEAD AGE"
        description="Open leads grouped by days since creation; converted and disqualified leads are excluded."
        items={(salesAnalytics?.leadAging ?? []).map((item, index) => ({ label: item.label, value: item.count, color: ['#7457E8', '#E0AA37', '#F07867', '#B34747'][index] ?? '#7457E8' }))}
      />}
    </section>}

    {(showDealPanels || showActivityPanel) && (
      <section className={`dashboard-main-layout${showDealPanels && showActivityPanel ? '' : ' dashboard-main-layout-single'}`}>
        <div className="dashboard-primary-column">
          {showDealPanels && (
            <article className="panel dashboard-pipeline-panel" aria-label="Sales pipeline">
              <header className="dashboard-panel-heading">
                <div>
                  <span className="dashboard-eyebrow">SALES PIPELINE</span>
                  <h2>{selectedPipeline?.name ?? 'Sales pipeline'}</h2>
                  <p>{loading ? 'Loading deals…' : `${pipelineDeals.length} deals in this pipeline`}</p>
                </div>
                <Link className="dashboard-panel-action" href="/deals">Open deals <span aria-hidden="true">↗</span></Link>
              </header>
              <div className="dashboard-pipeline-scroll" aria-label="Pipeline stages" aria-busy={loading}>
                {pipelineStages.length > 0 ? (
                  <div className="dashboard-pipeline-lanes">
                    {pipelineStages.map((stage, index) => {
                      const stageDeals = pipelineDeals.filter((deal) => deal.stage.id === stage.id);
                      const stageValue = stageDeals.reduce((total, deal) => total + Number(deal.value), 0);
                      return (
                        <section className={`dashboard-pipeline-lane dashboard-lane-tone-${index % 4}`} key={stage.id}>
                          <header>
                            <div><strong>{stage.name}</strong><span>{stageDeals.length} {stageDeals.length === 1 ? 'deal' : 'deals'}</span></div>
                            <b>{currency(String(stageValue))}</b>
                          </header>
                          <div className="dashboard-deal-cards">
                            {stageDeals.map((deal) => (
                              <Link className="dashboard-deal-card" href="/deals" key={deal.id} aria-label={`View ${deal.name} in deals`}>
                                <span className="dashboard-deal-company">{deal.company?.name ?? 'No company linked'}</span>
                                <strong>{deal.name}</strong>
                                <span className="dashboard-deal-value">{currency(deal.value)}</span>
                                <span className="dashboard-deal-owner"><i aria-hidden="true">{initials(deal.owner)}</i>{deal.owner}</span>
                              </Link>
                            ))}
                            {!stageDeals.length && <p className="dashboard-lane-empty">No deals in this stage</p>}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <p className="dashboard-pipeline-empty">{loading ? 'Loading pipeline…' : 'No pipeline stages are available yet.'}</p>
                )}
              </div>
            </article>
          )}

          {(showDealPanels || activitiesEnabled) && (
            <div className={`dashboard-support-grid${showDealPanels && activitiesEnabled ? '' : ' dashboard-support-grid-single'}`}>
              {showDealPanels && (
                <article className="panel dashboard-revenue-panel">
                  <header className="dashboard-panel-heading">
                    <div><span className="dashboard-eyebrow">OPPORTUNITY VALUE</span><h2>Deal value by status</h2><p>Live totals across open and closed deals</p></div>
                    <Link className="dashboard-panel-action" href="/deals">Details <span aria-hidden="true">↗</span></Link>
                  </header>
                  <div className="pipeline-total"><strong>{loading ? '…' : currency(totalValue)}</strong><span className="muted-copy">total deal value</span></div>
                  <PipelineDistributionChart formatValue={currency} items={dealOutcomes.map((item) => ({ label: item.status.replace(/\b\w/g, (letter) => letter.toUpperCase()), value: Number(item.value), color: outcomeColors[item.status] ?? '#7457E8' }))} />
                  <div className="pipeline-footer"><span>{largestOutcome ? <>Largest category <b>{largestOutcome.status}</b> · {totalValue ? `${((Number(largestOutcome.value) / totalValue) * 100).toFixed(1)}%` : '0%'} of total</> : 'No deal data yet'}</span></div>
                </article>
              )}

              {activitiesEnabled && (
                <section className="panel tasks-panel dashboard-upcoming-panel" id="activities">
                  <header className="dashboard-panel-heading">
                    <div><span className="dashboard-eyebrow">YOUR WORK</span><h2>Upcoming activities</h2><p>{loading ? 'Loading open activities…' : `${metrics?.openActivities ?? 0} open or in-progress activities`}</p></div>
                    <Link className="dashboard-panel-action" href="/activities">All activities <span aria-hidden="true">↗</span></Link>
                  </header>
                  <div className="task-list" aria-busy={loading}>
                    {data?.upcomingActivities.map((activity) => (
                      <div className="task-item" key={activity.id}>
                        <span className="task-check" aria-hidden="true" />
                        <div className="task-copy"><strong>{activity.title}</strong><span>{dateLabel(activity.dueAt)}{activity.assignedToName ? ` · ${activity.assignedToName}` : ''}</span></div>
                        <span className={`task-tag task-${activity.type.toLowerCase()}`}>{activity.type.replace(/\b\w/g, (letter) => letter.toUpperCase())}</span>
                        <ActionMenu label={`More options for ${activity.title}`} destination="/activities" copyText={activity.title} buttonClass="row-more" />
                      </div>
                    ))}
                    {!loading && !error && !data?.upcomingActivities.length && <p className="muted-copy">No open activities yet.</p>}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {showActivityPanel && (
          <aside className="panel activity-panel dashboard-activity-rail" aria-label="Recent activity timeline">
            <header className="dashboard-panel-heading">
              <div><span className="dashboard-eyebrow">ACTIVITY TIMELINE</span><h2>Recent activities</h2><p>Latest updates in this workspace</p></div>
              <ActionMenu label="More activity options" destination="/activities" copyText="Recent activities" />
            </header>
            <div className="activity-list" aria-busy={loading}>
              {data?.recentActivities.map((activity) => (
                <div className="activity-item" key={activity.id}>
                  <span className="avatar avatar-blue">{initials(activity.createdByName)}</span>
                  <div className="activity-copy"><p><strong>{activity.createdByName}</strong> added a {activity.type.replaceAll('_', ' ')} <b>{activity.title}</b>{activity.relatedToName ? <> for <b>{activity.relatedToName}</b></> : null}</p><span>{dateLabel(activity.createdAt)}</span></div>
                </div>
              ))}
              {!loading && !error && !data?.recentActivities.length && <p className="muted-copy">No activities recorded yet.</p>}
              {loading && <p className="muted-copy">Loading activities…</p>}
            </div>
            <Link className="panel-link" href="/activities">View all activities <span aria-hidden="true">↗</span></Link>
          </aside>
        )}
      </section>
    )}

    {leadsEnabled && <PieBarChart
      title="Lead status distribution"
      unit="leads"
      description="Select a status to view the matching workspace leads."
      items={(data?.summary.leadsByStatus ?? []).map((item) => ({
        label: item.status.replace(/\b\w/g, (letter) => letter.toUpperCase()),
        value: item.count,
        color: ({ new: '#7457E8', contacted: '#E0AA37', qualified: '#2DB69A', disqualified: '#F07867' } as Record<string, string>)[item.status] ?? '#7457E8',
        href: `/leads?statuses=${encodeURIComponent(item.status)}`,
      }))}
    />}
  </>;
}
