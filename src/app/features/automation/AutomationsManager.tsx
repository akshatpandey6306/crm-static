"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { crmApiFetch } from "../../../lib/api-client";
import { useWorkspaceAutoRefresh } from "../../components/WorkspaceAutoRefresh";
import { useWorkspaceFeatureAccess, useWorkspaceModuleAccess } from "../../components/WorkspaceModuleAccess";
import InfoPopover from "../../components/InfoPopover";
import ExportMenu from "../../components/ExportMenu";
import type { ExportDataset } from "../../../lib/data-export";

type Trigger = "lead_created" | "lead_status_changed";
type LeadStatus = "new" | "contacted" | "qualified" | "disqualified";
type Priority = "low" | "normal" | "high";
type AutomationRule = {
  id: string;
  name: string;
  trigger: Trigger;
  triggerStatus: LeadStatus | null;
  activityTitle: string;
  activityPriority: Priority;
  dueInDays: number;
  enabled: boolean;
  runCount: number;
  lastRunAt: string | null;
};
type AutomationRun = {
  id: string;
  leadName: string;
  leadCompany: string;
  taskId: string | null;
  status: "pending" | "running" | "succeeded" | "failed";
  attempts: number;
  canRetry: boolean;
  failureMessage: string | null;
  finishedAt: string | null;
  ranAt: string;
};

const statuses: LeadStatus[] = ["new", "contacted", "qualified", "disqualified"];
const priorities: Priority[] = ["low", "normal", "high"];

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") return "Something went wrong. Please try again.";
  const error = payload as { error?: { message?: unknown }; message?: unknown };
  const message = error.error?.message ?? error.message;
  return typeof message === "string" ? message : "Something went wrong. Please try again.";
}

function triggerDescription(rule: AutomationRule) {
  return rule.trigger === "lead_created"
    ? "When a lead is created"
    : `When a lead becomes ${rule.triggerStatus ?? "—"}`;
}

function formatLabel(value: string) {
  return value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function formatLastRun(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Never";
}

export default function AutomationsManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const enabledModules = useWorkspaceModuleAccess();
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [trigger, setTrigger] = useState<Trigger>("lead_created");
  const [triggerStatus, setTriggerStatus] = useState<LeadStatus>("qualified");
  const [starterRecipe, setStarterRecipe] = useState("custom");
  const [ruleName, setRuleName] = useState("");
  const [activityTitle, setActivityTitle] = useState("Follow up with {{leadName}}");
  const [activityPriority, setActivityPriority] = useState<Priority>("normal");
  const [dueInDays, setDueInDays] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  useWorkspaceAutoRefresh(setRefresh);
  const [canManage, setCanManage] = useState(false);
  const [expandedRuleId, setExpandedRuleId] = useState("");
  const [runsByRule, setRunsByRule] = useState<Record<string, AutomationRun[]>>({});
  const [loadingRunsFor, setLoadingRunsFor] = useState("");
  const [retryingRunId, setRetryingRunId] = useState("");

  function applyStarterRecipe(recipe: string) {
    setStarterRecipe(recipe);
    if (recipe === "new-lead-follow-up") {
      setRuleName("New lead follow-up");
      setTrigger("lead_created");
      setTriggerStatus("qualified");
      setActivityTitle("Follow up with {{leadName}}");
      setActivityPriority("normal");
      setDueInDays(1);
    } else if (recipe === "qualified-demo-prep") {
      setRuleName("Qualified lead demo preparation");
      setTrigger("lead_status_changed");
      setTriggerStatus("qualified");
      setActivityTitle("Prepare demo for {{leadName}}");
      setActivityPriority("high");
      setDueInDays(2);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    crmApiFetch("/auth/me", { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok || !payload || typeof payload !== "object" || !("organizations" in payload) || !Array.isArray(payload.organizations)) return;
        let selectedOrganizationId = "";
        try {
          const stored = sessionStorage.getItem("myr.organization");
          const parsed = stored ? JSON.parse(stored) as { id?: unknown } : null;
          if (parsed && typeof parsed.id === "string") selectedOrganizationId = parsed.id;
        } catch { /* Ignore invalid cached organization data. */ }
        const selected = (payload.organizations as { id?: unknown; role?: unknown }[]).find((organization) => organization.id === selectedOrganizationId)
          ?? (payload.organizations as { id?: unknown; role?: unknown }[])[0];
        if (!controller.signal.aborted && selected && typeof selected.role === "string") {
          setCanManage(["owner", "admin", "sales_manager"].includes(selected.role));
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await crmApiFetch("/automations", { signal: controller.signal });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (
          !payload
          || typeof payload !== "object"
          || !("data" in payload)
          || !Array.isArray(payload.data)
        ) {
          throw new Error("The CRM API returned an invalid automation list.");
        }
        if (!cancelled) setRules(payload.data as AutomationRule[]);
      } catch (caught) {
        if (cancelled || (caught instanceof Error && caught.name === "AbortError")) return;
        setError(caught instanceof Error ? caught.message : "Could not load automations.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [refresh]);

  async function createRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = {
      name: ruleName.trim(),
      trigger,
      triggerStatus: trigger === "lead_status_changed" ? triggerStatus : null,
      activityTitle: activityTitle.trim(),
      activityPriority,
      dueInDays,
    };
    setSaving(true);
    setError("");
    try {
      const response = await crmApiFetch("/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setShowForm(false);
      setNotice("Automation rule created.");
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create this automation.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule: AutomationRule) {
    setError("");
    try {
      const response = await crmApiFetch(`/automations/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`${rule.name} ${rule.enabled ? "paused" : "enabled"}.`);
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update this automation.");
    }
  }

  async function archiveRule(rule: AutomationRule) {
    if (!window.confirm(`Archive "${rule.name}"? It will stop running.`)) return;
    setError("");
    try {
      const response = await crmApiFetch(`/automations/${rule.id}`, { method: "DELETE" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`${rule.name} was archived.`);
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not archive this automation.");
    }
  }

  async function toggleRuns(rule: AutomationRule, forceRefresh = false) {
    if (!forceRefresh && expandedRuleId === rule.id) {
      setExpandedRuleId("");
      return;
    }
    setExpandedRuleId(rule.id);
    if (!forceRefresh && rule.id in runsByRule) return;
    setLoadingRunsFor(rule.id);
    setError("");
    try {
      const response = await crmApiFetch(`/automations/${rule.id}/runs`);
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
        throw new Error("The CRM API returned invalid automation run history.");
      }
      setRunsByRule((current) => ({ ...current, [rule.id]: payload.data as AutomationRun[] }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load automation runs.");
      setExpandedRuleId("");
    } finally {
      setLoadingRunsFor("");
    }
  }

  async function retryRun(rule: AutomationRule, run: AutomationRun) {
    setRetryingRunId(run.id);
    setError("");
    try {
      const response = await crmApiFetch(`/automations/${rule.id}/runs/${run.id}/retry`, { method: "POST" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice("Retry queued. The background worker will process it shortly.");
      setRunsByRule((current) => ({
        ...current,
        [rule.id]: (current[rule.id] ?? []).map((item) => item.id === run.id
          ? { ...item, status: "pending", canRetry: false, failureMessage: null, finishedAt: null }
          : item),
      }));
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not queue this automation run.");
    } finally {
      setRetryingRunId("");
    }
  }

  async function automationExportDataset(): Promise<ExportDataset> {
    const response = await crmApiFetch("/automations");
    const payload: unknown = await response.json();
    if (!response.ok) throw new Error(errorMessage(payload));
    if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
      throw new Error("The CRM API returned an invalid automation export.");
    }
    const exportRules = payload.data as AutomationRule[];
    const headers = ["Record type", "Rule", "Trigger", "Trigger status", "Activity title", "Priority", "Due in days", "Enabled", "Run count", "Last run", "Lead", "Company", "Run status", "Attempts", "Task ID", "Finished at", "Run at", "Failure"];
    const exportRows: unknown[][] = exportRules.map((rule) => [
      "Rule", rule.name, rule.trigger, rule.triggerStatus, rule.activityTitle, rule.activityPriority, rule.dueInDays, rule.enabled, rule.runCount, rule.lastRunAt,
      "", "", "", "", "", "", "", "",
    ]);
    if (enabledFeatures?.includes("automation.run_history")) {
      for (const rule of exportRules) {
        const runResponse = await crmApiFetch(`/automations/${rule.id}/runs`);
        const runPayload: unknown = await runResponse.json();
        if (!runResponse.ok) throw new Error(errorMessage(runPayload));
        if (!runPayload || typeof runPayload !== "object" || !("data" in runPayload) || !Array.isArray(runPayload.data)) {
          throw new Error("The CRM API returned invalid automation run history.");
        }
        for (const run of runPayload.data as AutomationRun[]) {
          exportRows.push([
            "Run", rule.name, "", "", "", "", "", "", "", "",
            run.leadName, run.leadCompany, run.status, run.attempts, run.taskId, run.finishedAt, run.ranAt, run.failureMessage,
          ]);
        }
      }
    }
    return {
      fileName: `leadpilot-automation-${new Date().toISOString().slice(0, 10)}`,
      title: "Automation rules and runs",
      headers,
      rows: exportRows,
    };
  }

  return (
    <section className="automation-feature">
      <div className="leads-page-heading">
        <div>
          <p className="date-label">WORKSPACE / AUTOMATION</p>
          <div className="automation-title-line">
            <h1>Automation</h1>
            <InfoPopover title="Automation basics">
              Automation watches supported lead events and creates follow-up tasks for your team. It runs once per matching lead, records success or failure, and does not send emails or retry failures automatically. Review the rule preview before creating it.
            </InfoPopover>
          </div>
          <p className="welcome-copy">Create follow-up tasks automatically when leads enter your workflow.</p>
        </div>
        <div className="leads-header-actions">
        {enabledModules?.includes("automation") && <ExportMenu dataset={automationExportDataset} disabled={loading || rules.length === 0} />}
        {canManage && <button className="button button-primary" type="button" onClick={() => { setError(""); setShowForm((value) => !value); }}>
          <span aria-hidden="true">＋</span> {showForm ? "Cancel" : "Create rule"}
        </button>}
        </div>
      </div>

      <section className="automation-overview" aria-label="How automation works">
        <div className="automation-overview-copy">
          <span className="automation-overview-kicker">AUTOMATION FLOW</span>
          <h2>From lead event to recorded outcome</h2>
          <p>Every matching lead event is queued once, processed in the background, and saved with its result.</p>
        </div>
        <ol className="automation-flow-steps">
          <li><span>1</span><strong>Lead event</strong><small>Created or status changed</small></li>
          <li><span>2</span><strong>Follow-up task</strong><small>Assigned to the active lead owner</small></li>
          <li><span>3</span><strong>Run outcome</strong><small>Success or failure is recorded</small></li>
        </ol>
        {enabledFeatures === null ? (
          <p className="automation-access-note" role="status">Checking run-history access…</p>
        ) : enabledFeatures.includes("automation.run_history") ? (
          <p className="automation-access-note is-enabled">Run history is enabled. Open a rule’s runs to inspect outcomes.</p>
        ) : (
          <p className="automation-access-note">Run history is not enabled for this workspace plan. Ask a platform admin about this feature.</p>
        )}
      </section>

      {notice && <div className="module-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
      {error && <div className="leads-error" role="alert"><span>{error}</span>{error.includes("sign in") || error.includes("Authenticated") ? <Link href="/sign-in">Sign in</Link> : <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>}</div>}

      {showForm && canManage && (
        <form className="panel automation-form" onSubmit={(event) => void createRule(event)}>
          <div className="automation-form-heading">
            <div><h2>Build an automation</h2><p>Choose when it runs, then define the task it creates. You can edit or pause the rule later.</p></div>
            <InfoPopover title="What can this rule do?">
              Current rules support two lead triggers and one action: create a task. The task is assigned to the active lead owner, if available. The preview below describes the saved behavior.
            </InfoPopover>
          </div>
          <label className="automation-starter">
            Start with a recipe
            <select aria-label="Start with a recipe" value={starterRecipe} onChange={(event) => applyStarterRecipe(event.target.value)}>
              <option value="custom">Build my own</option>
              <option value="new-lead-follow-up">New lead follow-up (next day)</option>
              <option value="qualified-demo-prep">Qualified lead demo preparation (2 days)</option>
            </select>
            <small>Recipes fill in editable defaults; they do not create rules until you submit.</small>
          </label>
          <div className="automation-form-grid">
            <section className="automation-builder-step">
              <h3><span>1</span> When should it run?</h3>
              <label>Rule name<input name="name" value={ruleName} onChange={(event) => { setRuleName(event.target.value); setStarterRecipe("custom"); }} required maxLength={120} placeholder="New lead follow-up" /></label>
              <label>Trigger<select value={trigger} onChange={(event) => { setTrigger(event.target.value as Trigger); setStarterRecipe("custom"); }}><option value="lead_created">When a lead is created</option><option value="lead_status_changed">When a lead reaches a status</option></select></label>
              {trigger === "lead_status_changed" && <label>Run when status becomes<select name="triggerStatus" value={triggerStatus} onChange={(event) => { setTriggerStatus(event.target.value as LeadStatus); setStarterRecipe("custom"); }}>{statuses.map((status) => <option key={status} value={status}>{formatLabel(status)}</option>)}</select></label>}
            </section>
            <section className="automation-builder-step">
              <h3><span>2</span> What should happen?</h3>
              <label>Task title<input name="activityTitle" value={activityTitle} onChange={(event) => { setActivityTitle(event.target.value); setStarterRecipe("custom"); }} required maxLength={160} /><small>Use <code>{"{{leadName}}"}</code> to insert the lead’s name.</small></label>
              <label>Task priority<select name="activityPriority" value={activityPriority} onChange={(event) => { setActivityPriority(event.target.value as Priority); setStarterRecipe("custom"); }}>{priorities.map((priority) => <option key={priority} value={priority}>{formatLabel(priority)}</option>)}</select></label>
              <label>Task due in days<input name="dueInDays" type="number" min={0} max={365} value={dueInDays} onChange={(event) => { setDueInDays(Number(event.target.value)); setStarterRecipe("custom"); }} required /><small>Use 0 for today. Tasks go to the lead owner when one is assigned.</small></label>
            </section>
            <section className="automation-builder-preview" aria-live="polite">
              <strong>Rule preview</strong>
              <p>
                When {trigger === "lead_created" ? "a lead is created" : `a lead reaches ${formatLabel(triggerStatus)}`},
                {" "}create “{activityTitle.replace(/\{\{leadName\}\}/g, "[lead name]") || "Untitled task"}”
                {" "}with {formatLabel(activityPriority)} priority, due {dueInDays === 0 ? "today" : `in ${dueInDays} ${dueInDays === 1 ? "day" : "days"}`}.
              </p>
            </section>
          </div>
          <div className="automation-form-footer"><span>Rules run once per matching lead. Review the preview before saving; failed runs are recorded and not retried automatically.</span><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Creating…" : "Create automation"}</button></div>
        </form>
      )}

      <section className="panel automation-list" aria-label="Automation rules">
        <header className="automation-list-heading"><div><h2>Your rules</h2><p>{loading ? "Loading rules…" : `${rules.length} ${rules.length === 1 ? "rule" : "rules"} in this organization`}</p></div><span className="automation-secure-label">Organization scoped</span></header>
        {loading ? (
          <div className="automation-empty" role="status">Loading automations…</div>
        ) : rules.length === 0 ? (
          <div className="automation-empty"><span aria-hidden="true">✳</span><strong>No automation rules yet</strong><p>Create a rule to add follow-up tasks when leads are created or change status.</p></div>
        ) : (
          <div className="automation-rule-list">
            {rules.map((rule) => (
              <article className="automation-rule" key={rule.id}>
                <div className="automation-rule-icon" aria-hidden="true">✳</div>
                <div className="automation-rule-main">
                  <div className="automation-rule-title"><h3>{rule.name}</h3><span className={`automation-state${rule.enabled ? " is-enabled" : ""}`}>{rule.enabled ? "Active" : "Paused"}</span></div>
                  <p>{triggerDescription(rule)} <span aria-hidden="true">→</span> Create task: <strong>{rule.activityTitle}</strong></p>
                  <small>{rule.activityPriority} priority · Due in {rule.dueInDays} {rule.dueInDays === 1 ? "day" : "days"} · Last run: {formatLastRun(rule.lastRunAt)}</small>
                </div>
                <div className="automation-rule-stats"><strong>{rule.runCount}</strong><span>{rule.runCount === 1 ? "run" : "runs"}</span></div>
                <div className="automation-rule-actions">
                  {enabledFeatures?.includes("automation.run_history") && <button type="button" onClick={() => void toggleRuns(rule)} aria-expanded={expandedRuleId === rule.id} aria-label={`${expandedRuleId === rule.id ? "Hide" : "View"} runs for ${rule.name}`}>{expandedRuleId === rule.id ? "Hide runs" : "View runs"}</button>}
                  {canManage && <>
                    <button type="button" onClick={() => void toggleRule(rule)} aria-label={`${rule.enabled ? "Pause" : "Enable"} ${rule.name}`}>{rule.enabled ? "Pause" : "Enable"}</button>
                    <button type="button" className="automation-archive" onClick={() => void archiveRule(rule)} aria-label={`Archive ${rule.name}`}>Archive</button>
                  </>}
                </div>
                {expandedRuleId === rule.id && enabledFeatures?.includes("automation.run_history") && <div className="automation-run-history" aria-label={`Recent runs for ${rule.name}`}>
                  <div className="automation-run-history-heading"><h4>Recent runs</h4><button type="button" onClick={() => void toggleRuns(rule, true)} disabled={loadingRunsFor === rule.id}>Refresh</button></div>
                  {loadingRunsFor === rule.id ? <p role="status">Loading runs…</p> : (runsByRule[rule.id] ?? []).length === 0 ? <p>This rule has not run yet.</p> : <ul>{runsByRule[rule.id].map((run) => <li key={run.id}>
                    <span><strong>{run.leadName}</strong>{run.leadCompany ? ` · ${run.leadCompany}` : ""}</span>
                    <span className={`automation-state is-${run.status}`}>{run.status}</span>
                    <time dateTime={run.finishedAt ?? run.ranAt}>{formatLastRun(run.finishedAt ?? run.ranAt)}</time>
                    <small>Attempt {run.attempts} of 3</small>
                    {run.failureMessage && <small>{run.failureMessage}</small>}
                    {run.canRetry && canManage && <button type="button" className="automation-retry" onClick={() => void retryRun(rule, run)} disabled={retryingRunId === run.id} aria-label={`Retry failed run for ${run.leadName}`}>{retryingRunId === run.id ? "Queueing…" : "Retry run"}</button>}
                  </li>)}</ul>}
                </div>}
              </article>
            ))}
          </div>
        )}
      </section>
      <p className="automation-footnote">Rules run once per lead. Failed runs are visible in run history and are not retried automatically.</p>
    </section>
  );
}
