'use client';

import { useSearchParams } from 'next/navigation';

import { Fragment, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createWorkspaceDialogPortal } from '../../components/WorkspaceDialogPortal';
import { useWorkspaceAutoRefresh } from '../../components/WorkspaceAutoRefresh';
import Link from 'next/link';
import { crmApiFetch } from '../../../lib/api-client';
import { launchBillingDocument } from '../../../lib/billing-prefill';
import { phoneDialHref, whatsappHref } from '../../../lib/phone-dial';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';
import { parseCsv } from '../../../lib/csv';
import ExportMenu from '../../components/ExportMenu';
import type { ExportDataset } from '../../../lib/data-export';
import { readWorkspacePreference, writeWorkspacePreference } from '../../../lib/workspace-preferences';
import LeadCsvImport from './LeadCsvImport';
import { LeadCapacityMeter, useLeadCapacity } from './LeadCapacity';
import { getVisibleLeadColumns, standardLeadColumns, type LeadColumn } from './lead-columns';
import RadialBarChart from '../../components/RadialBarChart';
import PieBarChart from '../../components/PieBarChart';
import type { DistributionDatum } from '../../components/chart-types';
import { parseLeadStatuses } from './lead-query';

type LeadSource = string;
type LeadConversionTarget = 'COMPANY' | 'CONTACT';
type Lead = { id: string; name: string; company: string; conversionTarget?: LeadConversionTarget; phone?: string; email?: string; source: LeadSource; status: string; owner: string; ownerRole?: string; ownerUserId?: string; createdAt: string; updatedAt: string; customFields?: Record<string, string> };
type LeadDraft = Pick<Lead, 'name' | 'company' | 'conversionTarget' | 'source' | 'status' | 'phone' | 'email'> & { customFields: Record<string, string> };
type LeadAssignee = { id: string; name: string };
type LeadCustomField = { key: string; label: string; type: 'text' | 'number' | 'date' };
type LeadConfiguration = { statuses: string[]; fields: LeadCustomField[]; canManage: boolean };
type AssignmentPlan = {
  scope: 'selected' | 'all';
  assignedCount: number;
  assigneeCount: number;
  assignments: { leadId: string; name: string; currentOwner: string; ownerUserId: string; owner: string }[];
};
type LeadFilterOption = { value: string; label: string };

const sourceLabels: Record<LeadSource, string> = { website: 'Website', facebook: 'Facebook', instagram: 'Instagram', meta_ads: 'Meta Ads', google: 'Google', referral: 'Referral', linkedin: 'LinkedIn', other: 'Other' };
const statusLabels: Record<string, string> = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', disqualified: 'Disqualified' };

function LeadFilterSelect({ label, value, options, onChange, compact = false }: { label: string; value: string; options: LeadFilterOption[]; onChange: (value: string) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selectedOption = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnFocusOutside = (event: FocusEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('focusin', closeOnFocusOutside);
    document.addEventListener('keydown', closeOnEscape);
    optionRefs.current[selectedIndex]?.focus();
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('focusin', closeOnFocusOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, selectedIndex]);

  function moveFocus(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = (index + direction + options.length) % options.length;
      optionRefs.current[nextIndex]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      optionRefs.current[event.key === 'Home' ? 0 : options.length - 1]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  return <div className={`lead-filter-select${compact ? ' lead-filter-select-compact' : ''}`}>
    <span className={compact ? 'sr-only' : 'lead-filter-select-label'}>{label}</span>
    <div className="lead-filter-select-control" ref={rootRef}>
      <button
        ref={triggerRef}
        className="lead-filter-select-trigger"
        type="button"
        aria-label={`${label}: ${selectedOption?.label ?? value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span>{selectedOption?.label ?? value}</span><span className="lead-filter-select-arrow" aria-hidden="true">⌄</span>
      </button>
      {open && <div id={listboxId} className="lead-filter-select-menu" role="listbox" aria-label={label}>
        {options.map((option, index) => <button
          key={option.value}
          ref={(element) => { optionRefs.current[index] = element; }}
          type="button"
          role="option"
          aria-selected={option.value === value}
          onClick={() => {
            onChange(option.value);
            setOpen(false);
            triggerRef.current?.focus();
          }}
          onKeyDown={(event) => moveFocus(event, index)}
        >{option.label}</button>)}
      </div>}
    </div>
  </div>;
}

function LeadFilterMultiSelect({ label, options, selectedValues, onChange, emptyMessage, emptySelectionLabel, actionLabel, onAction, layout = 'list', compact = false, buttonLabel }: {
  label: string;
  options: LeadFilterOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  emptyMessage?: string;
  emptySelectionLabel: string;
  actionLabel?: string;
  onAction?: () => void;
  layout?: 'list' | 'grid';
  compact?: boolean;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const summary = !options.length && emptyMessage
    ? emptyMessage
    : selectedValues.length
      ? `${selectedValues.length} selected`
      : emptySelectionLabel;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnFocusOutside = (event: FocusEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('focusin', closeOnFocusOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('focusin', closeOnFocusOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function toggle(value: string) {
    onChange(selectedValues.includes(value)
      ? selectedValues.filter((item) => item !== value)
      : [...selectedValues, value]);
  }

  return <div className={`lead-filter-multiselect${compact ? ' lead-filter-multiselect-compact' : ''}${buttonLabel ? ' lead-filter-columns-control' : ''}`}>
    <span className={compact ? 'sr-only' : undefined}>{label}</span>
    <div className="lead-filter-select-control" ref={rootRef}>
      <button
        ref={triggerRef}
        className="lead-filter-select-trigger"
        type="button"
        aria-label={`${label}: ${summary}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{buttonLabel ?? summary}</span><span className="lead-filter-select-arrow" aria-hidden="true">⌄</span>
      </button>
      {open && <div id={panelId} className={`lead-filter-multiselect-menu${layout === 'grid' ? ' lead-filter-multiselect-menu-grid' : ''}`} role="group" aria-label={`${label} options`}>
        {options.map((option) => <label key={option.value}>
          <input type="checkbox" checked={selectedValues.includes(option.value)} onChange={() => toggle(option.value)} />
        <span>{option.label}</span>
        </label>)}
        {!options.length && <p className="lead-filter-empty" role="status">{emptyMessage}</p>}
        {actionLabel && onAction && <button className="lead-add-column" type="button" onClick={() => { setOpen(false); onAction(); }}>{actionLabel}</button>}
      </div>}
    </div>
  </div>;
}

function renderLeadColumn(lead: Lead, column: LeadColumn, openLead: (lead: Lead) => void) {
  switch (column.key) {
    case 'name':
      return <td className="lead-name-cell"><span className="module-record-mark">{lead.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}</span><button className="lead-open-detail" type="button" onClick={() => openLead(lead)}>{lead.name}</button></td>;
    case 'company':
      return <td>{lead.company || '—'}</td>;
    case 'source':
      return <td><span className={sourceClass(lead.source)}>{sourceLabel(lead.source)}</span></td>;
    case 'status':
      return <td><span className={statusClass(lead.status)}>{statusLabel(lead.status)}</span></td>;
    case 'owner': {
      const assignedTeamMember = !['owner', 'read_only'].includes(lead.ownerRole ?? '');
      return <td>{assignedTeamMember ? <><span className="avatar avatar-owner">{lead.owner.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}</span>{lead.owner}</> : <span className="lead-unassigned-owner">No team member assigned</span>}</td>;
    }
    case 'email':
      return <td>{lead.email || '—'}</td>;
    case 'phone':
      return <td>{lead.phone || '—'}</td>;
    case 'createdAt':
      return <td>{lead.createdAt && !Number.isNaN(Date.parse(lead.createdAt)) ? new Date(lead.createdAt).toLocaleDateString() : '—'}</td>;
    default:
      return <td>{lead.customFields?.[column.key] || '—'}</td>;
  }
}

function statusLabel(status: string) {
  if (Object.prototype.hasOwnProperty.call(statusLabels, status)) return statusLabels[status]!;
  return status.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function statusClass(status: string) {
  return `lead-status-pill ${Object.prototype.hasOwnProperty.call(statusLabels, status) ? `status-${status}` : 'status-custom'}`;
}

function sourceLabel(source: string) {
  return sourceLabels[source as keyof typeof sourceLabels] ?? source.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function sourceClass(source: string) {
  const knownSource = Object.prototype.hasOwnProperty.call(sourceLabels, source) ? source : 'custom';
  return `lead-source-pill source-${knownSource}`;
}

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Something went wrong. Please try again.';
  const error = payload as { error?: { message?: unknown; details?: { duplicates?: unknown; companies?: unknown; contacts?: unknown } }; message?: unknown };
  const message = error.error?.message ?? error.message;
  const matches = [error.error?.details?.duplicates, error.error?.details?.companies, error.error?.details?.contacts].flatMap((items) => Array.isArray(items) ? items.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as { name?: unknown; company?: unknown; email?: unknown };
    return typeof record.name === 'string' ? [`${record.name}${typeof record.company === 'string' ? ` (${record.company})` : typeof record.email === 'string' ? ` (${record.email})` : ''}`] : [];
  }) : []);
  return `${typeof message === 'string' ? message : 'Something went wrong. Please try again.'}${matches.length ? ` Matches: ${matches.join(', ')}.` : ''}`;
}

function LeadStatusField({ value, onChange, statuses }: { value: string; onChange: (value: string) => void; statuses: string[] }) {
  const options = [...new Set([...Object.keys(statusLabels), ...statuses])];
  if (value && !options.includes(value)) options.push(value);
  return <label className="lead-status-field">Status
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((status) => <option key={status} value={status}>{statusLabels[status] ?? statusLabel(status)}{!Object.prototype.hasOwnProperty.call(statusLabels, status) && !statuses.includes(status) ? ' (existing)' : ''}</option>)}
    </select>
  </label>;
}

function LeadCustomFields({ fields, values, onChange }: { fields: LeadCustomField[]; values: Record<string, string>; onChange: (key: string, value: string) => void }) {
  return <>{fields.map((field) => <label key={field.key}>{field.label}<input type={field.type} value={values[field.key] ?? ''} maxLength={2000} onChange={(event) => onChange(field.key, event.target.value)} /></label>)}</>;
}

function LeadConfigurationDialog({ configuration, close, saved }: { configuration: LeadConfiguration; close: () => void; saved: (configuration: LeadConfiguration) => void }) {
  const [statuses, setStatuses] = useState(configuration.statuses.join('\n'));
  const [fields, setFields] = useState(configuration.fields);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await crmApiFetch('/leads/configuration', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ statuses: statuses.split('\n').map((status) => status.trim()).filter(Boolean), fields }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      saved(payload.data as LeadConfiguration);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save lead configuration.');
    } finally {
      setBusy(false);
    }
  }

  function addField() {
    let index = fields.length + 1;
    let key = `custom_field_${index}`;
    while (fields.some((field) => field.key === key)) key = `custom_field_${++index}`;
    setFields((current) => [...current, { key, label: `Custom field ${index}`, type: 'text' }]);
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="record-dialog lead-configuration-dialog" role="dialog" aria-modal="true" aria-labelledby="lead-configuration-title">
      <header><div><span className="auth-step">WORKSPACE LEAD SETTINGS</span><h2 id="lead-configuration-title">Statuses &amp; custom fields</h2><p>Changes apply only to this workspace. Removing a status or field does not delete existing lead data.</p></div><button type="button" aria-label="Close lead settings" onClick={close} disabled={busy}>×</button></header>
      <form onSubmit={(event) => void submit(event)}>
        <label>Custom statuses <span>One per line</span><textarea rows={5} value={statuses} onChange={(event) => setStatuses(event.target.value)} maxLength={1200} placeholder={'Awaiting reply\\nDemo scheduled'} /></label>
        <section className="lead-config-fields"><div><h3>Custom lead fields</h3><button className="button button-secondary" type="button" onClick={addField}>＋ Add field</button></div>
          {fields.map((field, index) => <div className="lead-config-field" key={field.key}><label>Field label<input value={field.label} maxLength={64} onChange={(event) => setFields((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} /></label><label>Type<select value={field.type} onChange={(event) => setFields((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, type: event.target.value as LeadCustomField['type'] } : item))}><option value="text">Text</option><option value="number">Number</option><option value="date">Date</option></select></label><button className="button button-secondary" type="button" aria-label={`Remove ${field.label}`} onClick={() => setFields((current) => current.filter((item) => item.key !== field.key))}>Remove</button></div>)}
          {!fields.length && <p>No custom fields configured yet.</p>}
        </section>
        {error && <p className="lead-form-error" role="alert">{error}</p>}
        <footer><button className="button button-secondary" type="button" onClick={close} disabled={busy}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save workspace settings'}</button></footer>
      </form>
    </section>
  </div>;
}

function LeadDialog({ lead, statuses, fields, onClose, onSaved }: { lead: Lead | null; statuses: string[]; fields: LeadCustomField[]; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(lead?.status ?? 'new');
  const [conversionTarget, setConversionTarget] = useState<LeadConversionTarget>(lead?.conversionTarget ?? 'COMPANY');
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(lead?.customFields ?? {});
  const initialSource = lead?.source ?? 'website';
  const knownSource = Object.prototype.hasOwnProperty.call(sourceLabels, initialSource);
  const [source, setSource] = useState(knownSource ? initialSource : 'other');
  const [customSource, setCustomSource] = useState(knownSource ? '' : initialSource);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!status.trim()) {
      setError('Enter a lead status.');
      return;
    }
    const body: LeadDraft = {
      name: String(form.get('name') ?? '').trim(),
      company: String(form.get('company') ?? '').trim(),
      conversionTarget,
      email: String(form.get('email') ?? '').trim() || undefined,
      phone: String(form.get('phone') ?? '').trim() || undefined,
      source: source === 'other' ? customSource.trim() || 'other' : source,
      status: status.trim(),
      customFields: customFieldValues,
    };
    setBusy(true);
    setError('');
    try {
      const response = await crmApiFetch(lead ? `/leads/${lead.id}` : '/leads', {
        method: lead ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error && caught.message.includes('fetch') ? 'Could not reach the CRM API. Check that the API server is running.' : caught instanceof Error ? caught.message : 'Could not save this lead.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="record-dialog lead-dialog" role="dialog" aria-modal="true" aria-labelledby="lead-dialog-title"><header><div><span className="auth-step">LEAD DETAILS</span><h2 id="lead-dialog-title">{lead ? 'Edit lead' : 'Add a lead'}</h2><p>Keep the prospect details up to date.</p></div><button type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}>×</button></header><form onSubmit={submit}><div className="record-dialog-fields"><label>Name <span>required</span><input name="name" defaultValue={lead?.name ?? ''} autoFocus required maxLength={120} placeholder="e.g. Olivia Rhye" /></label><label>Company <span>required</span><input name="company" defaultValue={lead?.company ?? ''} required maxLength={160} placeholder="e.g. Northstar Labs" /></label><label>Convert this lead to<select name="conversionTarget" value={conversionTarget} onChange={(event) => setConversionTarget(event.target.value === 'CONTACT' ? 'CONTACT' : 'COMPANY')}><option value="COMPANY">Company</option><option value="CONTACT">Person (Contact)</option></select></label><label>Work email<input name="email" type="email" defaultValue={lead?.email ?? ''} maxLength={254} placeholder="name@company.com" /></label><label>Phone<input name="phone" type="tel" defaultValue={lead?.phone ?? ''} maxLength={40} placeholder="+1 555 010 0123" /></label><label>Source<select name="source" value={source} onChange={(event) => setSource(event.target.value)}>{Object.entries(sourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{source === 'other' && <label>Other source (optional)<input aria-label="Other lead source" value={customSource} onChange={(event) => setCustomSource(event.target.value)} maxLength={160} placeholder="e.g. WhatsApp" /></label>}<LeadStatusField value={status} onChange={setStatus} statuses={statuses} /><LeadCustomFields fields={fields} values={customFieldValues} onChange={(key, value) => setCustomFieldValues((current) => ({ ...current, [key]: value }))} /></div>{error && <p className="lead-form-error" role="alert">{error}</p>}<footer><button className="button button-secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : lead ? 'Save changes' : 'Create lead'}</button></footer></form></section></div>;
}

type LeadActivity = { id: string; type: string; category?: string | null; title: string; description: string | null; status: string; priority: string; dueAt: string | null; durationMinutes?: number | null; meetingType?: string | null; location?: string | null; linkedTaskId?: string | null; createdAt: string; createdBy: string; assignedTo: string | null; call: { status: string; durationSeconds: number | null; customerResponse: string | null; nextAction: string | null; followUpAt: string | null } | null };
type LeadAssignmentHistory = { id: string; fromName: string | null; toName: string; actorName: string; createdAt: string };
type LeadConversion = { id: string; convertedAt: string; targetType: LeadConversionTarget | 'LEGACY'; company: { id: string; name: string } | null; contact: { id: string; name: string; email: string | null } | null; deal: { id: string; name: string } | null; alreadyConverted?: boolean };
type ConversionOptions = {
  companies: { id: string; name: string }[];
  contacts: { id: string; name: string; email: string | null }[];
  canConvertCompany: boolean;
  canConvertContact: boolean;
  canCreateDeal: boolean;
};
type LeadDetail = Lead & { phone: string; email: string; state: string; city: string; address: string; staffCount: number | null; productRequirement: string; demoType: string; demoAt: string | null; remarks: string; followUpAt: string | null; conversion: LeadConversion | null; callClicks: { total: number; employees: { userId: string; name: string; count: number }[] }; calls: { id: string; callStatus: string; durationSeconds: number | null; customerResponse: string | null; nextAction: string | null; followUpAt: string | null; calledAt: string; loggedBy: string }[]; activities: LeadActivity[] };
function dateTimeInput(value: string | null) { if (!value) return ''; const date = new Date(value); return Number.isNaN(date.valueOf()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
function isConversionOptions(value: unknown): value is ConversionOptions {
  if (typeof value !== 'object' || value === null || !('companies' in value) || !('contacts' in value)) return false;
  return Array.isArray(value.companies) &&
    value.companies.every((company) => typeof company === 'object' && company !== null && 'id' in company && typeof company.id === 'string' && 'name' in company && typeof company.name === 'string') &&
    Array.isArray(value.contacts) &&
    value.contacts.every((contact) => typeof contact === 'object' && contact !== null && 'id' in contact && typeof contact.id === 'string' && 'name' in contact && typeof contact.name === 'string' && 'email' in contact && (contact.email === null || typeof contact.email === 'string')) &&
    'canConvertCompany' in value && typeof value.canConvertCompany === 'boolean' &&
    'canConvertContact' in value && typeof value.canConvertContact === 'boolean' &&
    'canCreateDeal' in value && typeof value.canCreateDeal === 'boolean';
}
function LeadDetailDialog({ lead, workspaceId, statuses, fields, assignees, taskAssignees, canAssign, canViewAssignmentHistory, canScheduleFieldWork, canAssignTasks, canCreateInvoice, canCreateQuotation, onClose, onSaved, onArchive }: { lead: Lead; workspaceId: string; statuses: string[]; fields: LeadCustomField[]; assignees: LeadAssignee[]; taskAssignees: LeadAssignee[]; canAssign: boolean; canViewAssignmentHistory: boolean; canScheduleFieldWork: boolean; canAssignTasks: boolean; canCreateInvoice: boolean; canCreateQuotation: boolean; onClose: () => void; onSaved: () => void; onArchive: () => void }) {
  const [portalReady, setPortalReady] = useState(false);
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [assignmentHistory, setAssignmentHistory] = useState<LeadAssignmentHistory[]>([]);
  const [conversionBusy, setConversionBusy] = useState(false);
  const [conversionOpen, setConversionOpen] = useState(false);
  const [conversionOptions, setConversionOptions] = useState<ConversionOptions | null>(null);
  const [conversionOptionsBusy, setConversionOptionsBusy] = useState(false);
  const [conversionOptionsError, setConversionOptionsError] = useState('');
  const [conversionTarget, setConversionTarget] = useState<LeadConversionTarget>(lead.conversionTarget ?? 'COMPANY');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedContactId, setSelectedContactId] = useState('');
  const [createDeal, setCreateDeal] = useState(false);
  useEffect(() => setPortalReady(true), []);
  useEffect(() => { let active = true; void crmApiFetch(`/leads/${lead.id}`).then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(errorMessage(payload)); if (active) setDetail(payload.data as LeadDetail); }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load lead details.'); }); return () => { active = false; }; }, [lead.id]);
  useEffect(() => {
    if (detail) setConversionTarget(detail.conversionTarget ?? 'COMPANY');
  }, [detail?.conversionTarget]);
  useEffect(() => {
    if (!conversionOpen) return;
    let active = true;
    const controller = new AbortController();
    setConversionOptionsBusy(true);
    setConversionOptionsError('');
    void crmApiFetch(`/leads/${lead.id}/conversion-options`, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        const options = typeof payload === 'object' && payload !== null && 'data' in payload ? payload.data : undefined;
        if (!isConversionOptions(options)) {
          throw new Error('The lead conversion options returned an invalid response.');
        }
        if (!active) return;
        setConversionOptions(options);
        setConversionTarget((current) => current === 'COMPANY' && !options.canConvertCompany && options.canConvertContact
          ? 'CONTACT'
          : current === 'CONTACT' && !options.canConvertContact && options.canConvertCompany
            ? 'COMPANY'
            : current);
      })
      .catch((cause) => {
        if (active && !(cause instanceof Error && cause.name === 'AbortError')) {
          setConversionOptionsError(cause instanceof Error ? cause.message : 'Could not load lead conversion options.');
        }
      })
      .finally(() => { if (active) setConversionOptionsBusy(false); });
    return () => { active = false; controller.abort(); };
  }, [conversionOpen, lead.id]);
  useEffect(() => {
    if (!canViewAssignmentHistory) {
      setAssignmentHistory([]);
      return;
    }
    let active = true;
    void crmApiFetch(`/leads/${lead.id}/assignment-history`).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (active && Array.isArray(payload.data)) setAssignmentHistory(payload.data as LeadAssignmentHistory[]);
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Could not load lead assignment history.');
    });
    return () => { active = false; };
  }, [canViewAssignmentHistory, lead.id]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!detail) return; const form = new FormData(event.currentTarget); setBusy(true); setError(''); setMessage('');
    const body: Record<string, unknown> = Object.fromEntries(['name','company','phone','email','state','city','address','staffCount','productRequirement','demoType','demoAt','remarks','followUpAt'].map((key) => [key, String(form.get(key) ?? '').trim() || null]));
    if (!detail.status.trim()) { setError('Enter a lead status.'); setBusy(false); return; }
    body.status = detail.status.trim();
    body.customFields = Object.fromEntries(fields.map(({ key }) => [key, detail.customFields?.[key] ?? '']));
    body.staffCount = body.staffCount === null ? null : Number(body.staffCount);
    for (const key of ['demoAt','followUpAt']) body[key] = body[key] ? new Date(String(body[key])).toISOString() : null;
    try { const response = await crmApiFetch(`/leads/${lead.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const payload = await response.json(); if (!response.ok) throw new Error(errorMessage(payload)); setDetail((current) => current ? { ...current, ...payload.data } : current); setMessage('Lead details saved.'); onSaved(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save lead details.'); } finally { setBusy(false); }
  }
  async function callCustomer() {
    if (!detail?.phone) return;
    try {
      const response = await crmApiFetch(`/leads/${lead.id}/call-clicks`, { method: 'POST', keepalive: true });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setDetail((current) => current ? {
        ...current,
        callClicks: {
          ...current.callClicks,
          total: Number(payload.data?.total) || current.callClicks.total + 1,
          employees: current.callClicks.employees.some((employee) => employee.userId === payload.data?.userId)
            ? current.callClicks.employees.map((employee) => employee.userId === payload.data?.userId
              ? { ...employee, count: Number(payload.data?.employeeCount) || employee.count + 1 }
              : employee)
            : [...current.callClicks.employees, { userId: String(payload.data?.userId ?? ''), name: String(payload.data?.userName ?? 'You'), count: Number(payload.data?.employeeCount) || 1 }],
        },
      } : current);
    } catch (caught) {
      setError(caught instanceof Error ? `Call started, but its click could not be recorded: ${caught.message}` : 'Call started, but its click could not be recorded.');
    }
  }
  async function scheduleFieldWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const dueAt = String(form.get('dueAt') ?? '');
    if (!dueAt || Number.isNaN(new Date(dueAt).valueOf())) { setError('Choose a valid date and time for this field work.'); return; }
    setScheduleBusy(true); setError(''); setMessage('');
    try {
      const response = await crmApiFetch(`/leads/${lead.id}/field-work`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: String(form.get('category') ?? 'demo'),
          title: String(form.get('title') ?? '').trim(),
          dueAt: new Date(dueAt).toISOString(),
          durationMinutes: Number(form.get('durationMinutes') ?? 60),
          meetingType: String(form.get('meetingType') ?? '').trim() || null,
          location: String(form.get('location') ?? '').trim() || null,
          description: String(form.get('description') ?? '').trim() || null,
          priority: String(form.get('priority') ?? 'normal'),
          ...(canAssignTasks && form.get('assignedToUserId') ? { assignedToUserId: String(form.get('assignedToUserId')) } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const detailResponse = await crmApiFetch(`/leads/${lead.id}`);
      const detailPayload = await detailResponse.json();
      if (!detailResponse.ok) throw new Error(errorMessage(detailPayload));
      setDetail(detailPayload.data as LeadDetail);
      setScheduleOpen(false);
      formElement.reset();
      setMessage(`Field work scheduled. Task ${String(payload.data?.taskId ?? '').slice(0, 8)} is now in the Tasks module.`);
      onSaved();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not schedule field work.'); }
    finally { setScheduleBusy(false); }
  }
  async function assign(event: ChangeEvent<HTMLSelectElement>) { const ownerUserId = event.target.value; if (!ownerUserId) return; setBusy(true); setError(''); try { const response = await crmApiFetch('/leads/distribute', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignments: [{ leadId: lead.id, ownerUserId }] }) }); const payload = await response.json(); if (!response.ok) throw new Error(errorMessage(payload)); setMessage('Lead reassigned.'); onSaved(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not assign the lead.'); } finally { setBusy(false); } }
  async function convertLead() {
    setConversionBusy(true); setError('');
    try {
      const body = {
        targetType: conversionTarget,
        ...(conversionTarget === 'COMPANY'
          ? { companyId: selectedCompanyId || null, createDeal }
          : { contactId: selectedContactId || null }),
      };
      const response = await crmApiFetch(`/leads/${lead.id}/convert`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setDetail((current) => current ? { ...current, conversion: payload.data as LeadConversion } : current);
      setConversionOpen(false);
      setMessage('Lead converted. Its history remains attached to the original lead.'); onSaved();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not convert this lead.'); }
    finally { setConversionBusy(false); }
  }
  function createBillingDocument(kind: 'invoice' | 'quotation') {
    if (!detail) return;
    try {
      const existingContact = detail.conversion?.contact;
      launchBillingDocument(kind, {
        customerType: existingContact ? 'contact' : 'custom',
        ...(existingContact ? { customerId: existingContact.id } : {}),
        customerName: existingContact?.name ?? detail.name,
        customerEmail: (existingContact?.email ?? detail.email) || null,
        customerPhone: detail.phone || null,
        billingAddress: detail.address || null,
      }, workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not start a ${kind} from this lead.`);
    }
  }
  if (!portalReady) return null;
  return createPortal(<div className="dialog-backdrop lead-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="lead-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="lead-detail-title"><header className="lead-detail-heading"><div><span className="auth-step">LEAD #{lead.id.slice(0, 8)}</span><h2 id="lead-detail-title">{detail?.company ?? lead.company}</h2><p>{detail?.name ?? lead.name}</p></div><button type="button" aria-label="Close lead details" onClick={onClose}>×</button></header>{!detail ? <p className="lead-detail-loading">{error || 'Loading lead details…'}</p> : <form onSubmit={save}><div className="lead-detail-fields">
    <label>Company Name<input name="company" defaultValue={detail.company} /></label><label>Client Name<input name="name" defaultValue={detail.name} required /></label><label>Mobile Number<input name="phone" defaultValue={detail.phone} type="tel" /></label><label>Email<input name="email" defaultValue={detail.email} type="email" /></label>
    <label>State<input name="state" defaultValue={detail.state} /></label><label>City<input name="city" defaultValue={detail.city} /></label><label>Address<textarea name="address" defaultValue={detail.address} /></label><label>Staff Count<input name="staffCount" type="number" min="0" defaultValue={detail.staffCount ?? ''} /></label>
    <label>Product Requirement<textarea name="productRequirement" defaultValue={detail.productRequirement} /></label><label>Demo Type<input name="demoType" defaultValue={detail.demoType} /></label><label>Demo Date &amp; Time<input name="demoAt" type="datetime-local" defaultValue={dateTimeInput(detail.demoAt)} /></label><LeadStatusField value={detail.status} onChange={(status) => setDetail((current) => current ? { ...current, status } : current)} statuses={statuses} /><LeadCustomFields fields={fields} values={detail.customFields ?? {}} onChange={(key, value) => setDetail((current) => current ? { ...current, customFields: { ...(current.customFields ?? {}), [key]: value } } : current)} />
    <label>Remarks<textarea name="remarks" defaultValue={detail.remarks} /></label><label>Follow-up<input name="followUpAt" type="datetime-local" defaultValue={dateTimeInput(detail.followUpAt)} /></label>
  </div><div className="lead-detail-actions">
    <button className="button button-primary" type="submit" disabled={busy}>Save Changes</button>
    {!detail.conversion && <button className="button button-secondary" type="button" onClick={() => { setConversionTarget(detail.conversionTarget ?? 'COMPANY'); setConversionOptions(null); setConversionOpen(true); }} disabled={conversionBusy || busy}>{conversionOpen ? 'Conversion options open' : 'Convert lead'}</button>}
    {canCreateQuotation && <button className="button button-secondary" type="button" onClick={() => createBillingDocument('quotation')} disabled={busy}>Create quotation</button>}
    {canCreateInvoice && <button className="button button-secondary" type="button" onClick={() => createBillingDocument('invoice')} disabled={busy}>Create invoice</button>}
    <a className="button button-secondary" href={phoneDialHref(detail.phone)} aria-disabled={!detail.phone} onClick={(event) => { if (!detail.phone) { event.preventDefault(); return; } void callCustomer(); }}>☎ Call Customer</a>
    {canScheduleFieldWork && <button className="button button-secondary" type="button" onClick={() => setScheduleOpen((open) => !open)} aria-expanded={scheduleOpen}>▦ {scheduleOpen ? 'Close scheduler' : 'Book Demo / Field Visit'}</button>}
    <a className="button button-secondary" href={whatsappHref(detail.phone)} target="_blank" rel="noreferrer" aria-disabled={!detail.phone}>WhatsApp</a>
    {canAssign && <label className="lead-transfer">Assign / Transfer<select value="" onChange={(event) => void assign(event)} disabled={busy}><option value="">{detail.ownerRole === 'owner' ? 'Select team member' : detail.owner}</option>{assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
    <button className="button button-danger" type="button" onClick={onArchive}>Delete Lead</button>
  </div>
  {error && <p className="lead-form-error" role="alert">{error}</p>}{message && <p className="lead-detail-success" role="status">{message}</p>}</form>}
  {detail && <>{conversionOpen && !detail.conversion && <section className="lead-conversion-form" aria-label="Lead conversion options">
    <h3>Convert lead</h3>
    <p>Choose whether this lead becomes a company or a person contact. Only the selected record is created or linked.</p>
    {conversionOptionsBusy && <p role="status">Loading conversion options…</p>}
    {conversionOptionsError && <p className="lead-form-error" role="alert">{conversionOptionsError}</p>}
    {conversionOptions && <>
      <label>Convert to<select value={conversionTarget} onChange={(event) => {
        const nextTarget = event.target.value === 'CONTACT' ? 'CONTACT' : 'COMPANY';
        setConversionTarget(nextTarget);
        setCreateDeal(false);
      }}>
        <option value="COMPANY" disabled={!conversionOptions.canConvertCompany}>Company</option>
        <option value="CONTACT" disabled={!conversionOptions.canConvertContact}>Person (Contact)</option>
      </select></label>
      {conversionTarget === 'COMPANY'
        ? <label>Company record<select value={selectedCompanyId} onChange={(event) => setSelectedCompanyId(event.target.value)}>
          <option value="">Create or match “{detail.company}”</option>
          {conversionOptions.companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select></label>
        : <label>Person record<select value={selectedContactId} onChange={(event) => setSelectedContactId(event.target.value)}>
          <option value="">Create or match “{detail.name}”</option>
          {conversionOptions.contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}{contact.email ? ` · ${contact.email}` : ''}</option>)}
        </select></label>}
      {conversionTarget === 'CONTACT' && !detail.email && !selectedContactId && <p className="lead-conversion-hint">Add an email address or select an existing contact before converting this person.</p>}
      {conversionTarget === 'COMPANY' && conversionOptions.canCreateDeal && <label className="lead-conversion-checkbox"><input type="checkbox" checked={createDeal} onChange={(event) => setCreateDeal(event.target.checked)} /> Also create a deal</label>}
    </>}
    <div className="lead-conversion-actions">
      <button className="button button-secondary" type="button" onClick={() => setConversionOpen(false)} disabled={conversionBusy}>Cancel</button>
      <button className="button button-primary" type="button" onClick={() => void convertLead()} disabled={conversionBusy || conversionOptionsBusy || !conversionOptions || Boolean(conversionOptionsError) || conversionTarget === 'CONTACT' && !detail.email && !selectedContactId}>{conversionBusy ? 'Converting…' : 'Confirm conversion'}</button>
    </div>
  </section>}
  {detail.conversion && <section className="lead-conversion-summary" aria-label="Lead conversion"><div><span className="auth-step">CONVERTED TO {detail.conversion.targetType === 'CONTACT' ? 'PERSON' : detail.conversion.targetType === 'COMPANY' ? 'COMPANY' : 'CRM RECORDS'}</span><h3>{detail.conversion.company?.name ?? detail.conversion.contact?.name ?? 'Converted lead'}</h3>{detail.conversion.targetType === 'LEGACY' && detail.conversion.contact && <p>{detail.conversion.contact.name}{detail.conversion.contact.email ? ` · ${detail.conversion.contact.email}` : ''}</p>}{detail.conversion.deal && <p>Deal created: {detail.conversion.deal.name}</p>}</div><span>{new Date(detail.conversion.convertedAt).toLocaleDateString()}</span></section>}
<section className="lead-call-click-summary" aria-label="Call button usage"><strong>Call button clicked {detail.callClicks.total} {detail.callClicks.total === 1 ? 'time' : 'times'}</strong>{detail.callClicks.employees.length > 0 && <ul>{detail.callClicks.employees.map((employee) => <li key={employee.userId}>{employee.name}: {employee.count}</li>)}</ul>}</section>
{scheduleOpen && <form className="lead-field-work-form" onSubmit={(event) => void scheduleFieldWork(event)}>
  <h3>Schedule demo or field visit</h3>
  <p>{canAssignTasks ? 'This creates a calendar meeting and linked task for the selected field executive.' : 'This creates a calendar meeting and linked task assigned to you.'}</p>
  <div className="lead-call-fields">
    <select name="category" aria-label="Field work category"><option value="demo">Demo</option><option value="field_visit">Field visit</option><option value="lead_verification">Lead verification</option><option value="customer_meeting">Customer meeting</option></select>
    <select name="priority" aria-label="Task priority"><option value="normal">Normal priority</option><option value="high">High priority</option><option value="low">Low priority</option></select>
    <input name="dueAt" type="datetime-local" aria-label="Meeting date and time" defaultValue={dateTimeInput(detail.demoAt)} required />
  </div>
  <input name="title" placeholder="Meeting title" defaultValue={`${detail.demoType || 'Demo'} with ${detail.company}`} required maxLength={160} />
  <div className="lead-call-fields">
    <input name="durationMinutes" type="number" min="5" max="480" defaultValue={60} aria-label="Duration in minutes" />
    <input name="meetingType" placeholder="Meeting type" defaultValue={detail.demoType} maxLength={64} />
    <input name="location" placeholder="Location or meeting link" defaultValue={detail.address} maxLength={500} />
  </div>
  {canAssignTasks && <label className="lead-transfer">Assign to field executive<select name="assignedToUserId" aria-label="Assign to field executive" defaultValue={taskAssignees.some((person) => person.id === lead.ownerUserId) ? lead.ownerUserId : ''}><option value="">Assign to me</option>{taskAssignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
  <textarea name="description" placeholder="Preparation notes or context" maxLength={5000} />
  <div className="lead-field-work-actions"><button className="button button-secondary" type="button" onClick={() => setScheduleOpen(false)} disabled={scheduleBusy}>Cancel</button><button className="button button-primary" type="submit" disabled={scheduleBusy}>{scheduleBusy ? 'Scheduling…' : 'Schedule field work'}</button></div>
</form>}
{canViewAssignmentHistory && <section className="lead-call-history"><h3>Lead assignment history</h3>{assignmentHistory.length ? assignmentHistory.map((entry) => <article key={entry.id}><strong>{entry.fromName ?? 'Unassigned'} → {entry.toName}</strong><span>Assigned by {entry.actorName} · {new Date(entry.createdAt).toLocaleString()}</span></article>) : <p>No assignment changes recorded.</p>}</section>}
<section className="lead-call-history"><h3>Activity timeline &amp; call history</h3>{detail.activities.length ? detail.activities.map((activity) => <article key={activity.id}><strong>{activity.title}</strong><span>{activity.type.toUpperCase()}{activity.category ? ` · ${activity.category.replaceAll('_', ' ')}` : ''} · {new Date(activity.createdAt).toLocaleString()} · {activity.createdBy}{activity.assignedTo ? ` · Assigned to ${activity.assignedTo}` : ''}</span>{activity.call?.status && <span>Call result: {activity.call.status.replaceAll('_', ' ')}{activity.call.durationSeconds !== null ? ` · ${Math.floor(activity.call.durationSeconds / 60)}:${String(activity.call.durationSeconds % 60).padStart(2, '0')}` : ''}</span>}{activity.dueAt && <span>Due {new Date(activity.dueAt).toLocaleString()}</span>}{activity.durationMinutes && <span>Duration: {activity.durationMinutes} minutes{activity.meetingType ? ` · ${activity.meetingType}` : ''}</span>}{activity.location && <span>Location: {activity.location}</span>}{activity.linkedTaskId && <span>Linked task: {activity.linkedTaskId.slice(0, 8)}</span>}{activity.description && <p>{activity.description}</p>}{activity.call?.customerResponse && <p>Customer response: {activity.call.customerResponse}</p>}{activity.call?.nextAction && <p>Next action: {activity.call.nextAction}</p>}</article>) : <p>No activity history yet.</p>}</section></>}</section></div>, document.body);
}

export default function LeadsManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [query, setQuery] = useState('');
  const linkedQuery = useSearchParams()?.get('q');
  useEffect(() => {
    if (linkedQuery != null) setQuery(linkedQuery);
  }, [linkedQuery]);
  const [source, setSource] = useState('');
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [statusFiltersReady, setStatusFiltersReady] = useState(false);
  const [assignedFilters, setAssignedFilters] = useState<string[]>([]);
  const [followUpFilter, setFollowUpFilter] = useState('any');
  const [pageSize, setPageSize] = useState(20);
  const [pageSizeSelection, setPageSizeSelection] = useState('20');
  const [customPageSize, setCustomPageSize] = useState('');
  const [visibleColumns, setVisibleColumns] = useState(standardLeadColumns.slice(0, 5).map(({ key }) => key));
  const [followUpSummary, setFollowUpSummary] = useState({ today: 0, tomorrow: 0, overdue: 0 });
  const [leadAnalytics, setLeadAnalytics] = useState<{ bySource: DistributionDatum[]; byStatus: DistributionDatum[] }>({ bySource: [], byStatus: [] });
  const [leadConfiguration, setLeadConfiguration] = useState<LeadConfiguration>({ statuses: [], fields: [], canManage: false });
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const [configurationRefresh, setConfigurationRefresh] = useState(0);
  const statusOptions = Array.from(new Set([...Object.keys(statusLabels), ...leadConfiguration.statuses, ...leadAnalytics.byStatus.map(({ label }) => label.toLowerCase())])).sort();
  const customSources = [...new Map(leadAnalytics.bySource
    .map(({ label }) => label.trim())
    .filter((label) => label && !Object.prototype.hasOwnProperty.call(sourceLabels, label.toLowerCase()))
    .map((label) => [label.toLowerCase(), label])).values()].sort((first, second) => first.localeCompare(second));
  const sourceOptions = [...Object.keys(sourceLabels), ...customSources];
  const leadColumns = [...standardLeadColumns, ...leadConfiguration.fields.map(({ key, label }) => ({ key, label }))];
  const visibleLeadColumns = leadColumns.filter(({ key }) => visibleColumns.includes(key));
  const hasActiveFilters = Boolean(query || source || statusFilters.length || assignedFilters.length || followUpFilter !== 'any');

  useEffect(() => {
    const requestedStatuses = parseLeadStatuses(window.location.search);
    setStatusFilters(requestedStatuses);
    setStatusFiltersReady(true);
  }, []);

  useEffect(() => {
    const readWorkspaceId = () => {
      try {
        const saved = sessionStorage.getItem('myr.organization');
        const organization = saved ? JSON.parse(saved) as { id?: unknown } : null;
        return typeof organization?.id === 'string' ? organization.id : '';
      } catch { return ''; }
    };
    setWorkspaceId(readWorkspaceId());
    const reloadWorkspaceData = () => {
      const nextWorkspaceId = readWorkspaceId();
      setWorkspaceId(nextWorkspaceId);
      setLeads([]);
      setPageInfo({ total: 0, totalPages: 0 });
      setLoading(true);
      setError('');
      setCanImportLeads(false);
      setCanManageAssignments(false);
      setAssignees([]);
      setDialogLead(undefined);
      setDetailLead(null);
      setLeadConfiguration({ statuses: [], fields: [], canManage: false });
      setVisibleColumns(standardLeadColumns.slice(0, 5).map(({ key }) => key));
      setConfigurationOpen(false);
      setAssignmentUserIds([]);
      setAutoAssignEnabled(false);
      setSelectedLeadIds([]);
      setRefresh((value) => value + 1);
      setAssignmentRefresh((value) => value + 1);
    };
    const reloadDemoData = () => { setRefresh((value) => value + 1); setAssignmentRefresh((value) => value + 1); };
    window.addEventListener('myr:organization-changed', reloadWorkspaceData);
    window.addEventListener('myr:demo-data-changed', reloadDemoData);
    return () => { window.removeEventListener('myr:organization-changed', reloadWorkspaceData); window.removeEventListener('myr:demo-data-changed', reloadDemoData); };
  }, []);
  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    void crmApiFetch('/leads/configuration').then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (active) {
        const configuration = payload.data as LeadConfiguration;
        setLeadConfiguration(configuration);
        setVisibleColumns(getVisibleLeadColumns(readWorkspacePreference('leads.visible-columns'), configuration.fields));
      }
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Could not load workspace lead settings.');
    });
    return () => { active = false; };
  }, [workspaceId, configurationRefresh]);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ total: 0, totalPages: 0 });
  const [sort, setSort] = useState('createdAt:desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogLead, setDialogLead] = useState<Lead | null | undefined>(undefined);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [refresh, setRefresh] = useState(0);
  const { capacity, error: capacityError, refresh: refreshCapacity } = useLeadCapacity(refresh);
  useWorkspaceAutoRefresh(setRefresh);
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') setRefresh((value) => value + 1);
    };
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);
  const [canManageAssignments, setCanManageAssignments] = useState(false);
  const [canScheduleFieldWork, setCanScheduleFieldWork] = useState(false);
  const [canAssignTasks, setCanAssignTasks] = useState(false);
  const [canImportLeads, setCanImportLeads] = useState(false);
  const [assignees, setAssignees] = useState<LeadAssignee[]>([]);
  const [taskAssignees, setTaskAssignees] = useState<LeadAssignee[]>([]);
  const [assignmentUserIds, setAssignmentUserIds] = useState<string[]>([]);
  const [autoAssignEnabled, setAutoAssignEnabled] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [assignmentRefresh, setAssignmentRefresh] = useState(0);
  const [assignmentPreview, setAssignmentPreview] = useState<AssignmentPlan | null>(null);
  const [cleaningLeads, setCleaningLeads] = useState(false);
  const canSelectLeads = canManageAssignments || Boolean(capacity?.canManageCleanup);

  useEffect(() => {
    let cancelled = false;
    async function loadAssignmentSettings() {
      if (!workspaceId) {
        setCanManageAssignments(false);
        setCanImportLeads(false);
        return;
      }
      setCanImportLeads(Boolean(enabledFeatures?.includes('leads.import')));
      if (!enabledFeatures?.includes('leads.assignment')) {
        setCanManageAssignments(false);
        return;
      }
      try {
        const response = await crmApiFetch('/leads/assignment-settings');
        const payload = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (cancelled) return;
        setCanManageAssignments(Boolean(payload.data?.canManage));
        setCanScheduleFieldWork(Boolean(payload.data?.canScheduleFieldWork));
        setCanAssignTasks(Boolean(payload.data?.canAssignTasks));
        const availableAssignees = Array.isArray(payload.data?.assignees) ? payload.data.assignees as LeadAssignee[] : [];
        const availableTaskAssignees = Array.isArray(payload.data?.taskAssignees) ? payload.data.taskAssignees as LeadAssignee[] : availableAssignees;
        const availableIds = new Set(availableAssignees.map((assignee) => assignee.id));
        setAssignees(availableAssignees);
        setTaskAssignees(availableTaskAssignees);
        setAssignmentUserIds(Array.isArray(payload.data?.assigneeUserIds)
          ? (payload.data.assigneeUserIds as string[]).filter((id) => availableIds.has(id))
          : []);
        setAutoAssignEnabled(Boolean(payload.data?.enabled));
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load lead assignment settings.');
      }
    }
    void loadAssignmentSettings();
    return () => { cancelled = true; };
  }, [assignmentRefresh, enabledFeatures, workspaceId]);

  useEffect(() => {
    if (!statusFiltersReady) return;
    let cancelled = false;
    const controller = new AbortController();
    let timedOut = false;
    let workspaceTimeout: number | undefined;
    const requestTimeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);
    const timer = window.setTimeout(async () => {
      if (!workspaceId) {
        window.clearTimeout(requestTimeout);
        workspaceTimeout = window.setTimeout(() => {
          if (!cancelled) {
            setError('The active workspace is not ready yet. Retry from the workspace menu, then reload leads.');
            setLoading(false);
          }
        }, 8_000);
        return;
      }
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (source) params.set('source', source);
      if (statusFilters.length) params.set('statuses', statusFilters.join(','));
      if (assignedFilters.length) params.set('assignees', assignedFilters.join(','));
      if (followUpFilter !== 'any') params.set('followUp', followUpFilter);
      params.set('page', String(page)); params.set('pageSize', String(pageSize));
      const [sortBy, sortOrder] = sort.split(':'); params.set('sortBy', sortBy); params.set('sortOrder', sortOrder);
      try {
        const response = await crmApiFetch(`/leads${params.size ? `?${params.toString()}` : ''}`, { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (!cancelled) { setLeads(Array.isArray(payload.data) ? payload.data as Lead[] : []); setPageInfo({ total: payload.meta?.total ?? 0, totalPages: payload.meta?.totalPages ?? 0 }); }
      } catch (caught) {
        if (cancelled || (!timedOut && caught instanceof Error && caught.name === 'AbortError')) return;
        setError(timedOut ? 'Loading leads timed out. Check the API connection and retry.' : caught instanceof Error && caught.message.includes('fetch') ? 'Could not reach the CRM API. Start the API server and try again.' : caught instanceof Error ? caught.message : 'Could not load leads.');
      } finally {
        window.clearTimeout(requestTimeout);
        if (!cancelled) setLoading(false);
      }
    }, query ? 220 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); window.clearTimeout(requestTimeout); if (workspaceTimeout) window.clearTimeout(workspaceTimeout); controller.abort(); };
  }, [query, source, statusFilters, statusFiltersReady, assignedFilters, followUpFilter, pageSize, refresh, page, sort, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void crmApiFetch('/leads/follow-up-summary').then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(errorMessage(payload)); if (!cancelled) setFollowUpSummary(payload.data); }).catch(() => { if (!cancelled) setFollowUpSummary({ today: 0, tomorrow: 0, overdue: 0 }); });
    return () => { cancelled = true; };
  }, [refresh, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void crmApiFetch('/leads/analytics').then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(errorMessage(payload)); if (!cancelled) { const colors: Record<string, string> = { website: '#3979d5', facebook: '#3478d4', instagram: '#b84ca8', meta_ads: '#7757d6', google: '#db8a35', referral: '#7956d7', linkedin: '#2c9a91', other: '#e19843', new: '#477dd0', contacted: '#dd9b37', qualified: '#27976f', disqualified: '#cf5b64' }; const normalize = (items: DistributionDatum[]) => items.map((item) => ({ ...item, label: item.label.replace(/\b\w/g, (letter) => letter.toUpperCase()), color: colors[item.label] ?? '#8164ce' })); setLeadAnalytics({ bySource: normalize(payload.data.bySource ?? []), byStatus: normalize(payload.data.byStatus ?? []) }); } }).catch(() => { if (!cancelled) setLeadAnalytics({ bySource: [], byStatus: [] }); });
    return () => { cancelled = true; };
  }, [refresh, workspaceId]);

  async function archive(lead: Lead) {
    if (!window.confirm(`Archive ${lead.name}? It will be removed from the active lead list.`)) return;
    setError('');
    try {
      const response = await crmApiFetch(`/leads/${lead.id}`, { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`${lead.name} was archived.`);
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not archive this lead.');
    }
  }

  function saved() {
    const noticeText = dialogLead === undefined ? 'Lead list updated.' : dialogLead ? 'Lead changes saved.' : 'Lead created.';
    setDialogLead(undefined);
    setNotice(noticeText);
    setRefresh((value) => value + 1);
  }

  async function callLead(lead: Lead) {
    const phone = lead.phone?.trim();
    if (!phone) return;
    try {
      const response = await crmApiFetch(`/leads/${lead.id}/call-clicks`, { method: 'POST', keepalive: true });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
    } catch (caught) {
      setError(caught instanceof Error ? `Call started, but its click could not be recorded: ${caught.message}` : 'Call started, but its click could not be recorded.');
    }
  }

  function toggleAssignee(userId: string) {
    setAssignmentPreview(null);
    setAssignmentUserIds((current) => current.includes(userId)
      ? current.filter((id) => id !== userId)
      : [...current, userId]);
  }

  function toggleVisibleLeads() {
    setAssignmentPreview(null);
    const visibleIds = leads.map((lead) => lead.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedLeadIds.includes(id));
    setSelectedLeadIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : [...new Set([...current, ...visibleIds])]);
  }

  async function saveAssignmentSettings() {
    setAssignmentBusy(true);
    setError('');
    try {
      const response = await crmApiFetch('/leads/assignment-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: autoAssignEnabled, assigneeUserIds: assignmentUserIds }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(autoAssignEnabled
        ? 'Round-robin assignment is on for new leads.'
        : 'Lead assignment settings saved.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save lead assignment settings.');
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function distributeLeads(scope: 'selected' | 'all') {
    setAssignmentBusy(true);
    setAssignmentPreview(null);
    setError('');
    try {
      const response = await crmApiFetch('/leads/distribute/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope,
          assigneeUserIds: assignmentUserIds,
          ...(scope === 'selected' ? { leadIds: selectedLeadIds } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setAssignmentPreview(payload.data as AssignmentPlan);
      if (!payload.data?.assignedCount) setNotice('There are no active leads to distribute.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not preview lead distribution.');
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function applyDistribution() {
    if (!assignmentPreview) return;
    setAssignmentBusy(true);
    setError('');
    try {
      const response = await crmApiFetch('/leads/distribute', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignments: assignmentPreview.assignments.map(({ leadId, ownerUserId }) => ({ leadId, ownerUserId })) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const assignedCount = Number(payload.data?.assignedCount ?? 0);
      setNotice(`${assignedCount} ${assignedCount === 1 ? 'lead was' : 'leads were'} assigned as previewed.`);
      setAssignmentPreview(null);
      setSelectedLeadIds([]);
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not apply lead assignments.');
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function leadExportDataset(): Promise<ExportDataset> {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (source) params.set('source', source);
    if (statusFilters.length) params.set('statuses', statusFilters.join(','));
    if (assignedFilters.length) params.set('assignees', assignedFilters.join(','));
    if (followUpFilter !== 'any') params.set('followUp', followUpFilter);
    const [sortBy, sortOrder] = sort.split(':');
    params.set('sortBy', sortBy ?? 'createdAt');
    params.set('sortOrder', sortOrder ?? 'desc');
    const response = await crmApiFetch(`/leads/export${params.size ? `?${params}` : ''}`);
    if (!response.ok) {
      const payload = await response.json();
      throw new Error(errorMessage(payload));
    }
    const [headers, ...rows] = parseCsv(await response.text());
    if (!headers?.length) throw new Error('The lead export did not include a valid header row.');
    return {
      fileName: `leads-${new Date().toISOString().slice(0, 10)}`,
      title: 'Lead directory',
      headers,
      rows,
    };
  }

  async function archiveLeads(scope: 'selected' | 'all') {
    if (scope === 'selected' && !selectedLeadIds.length) return;
    if (scope === 'selected' && !window.confirm(`Archive ${selectedLeadIds.length} selected leads? They will leave the active list and free capacity.`)) return;
    if (scope === 'all') {
      const activeCount = capacity?.used ?? 0;
      if (!activeCount || !window.confirm(`Archive all ${activeCount.toLocaleString('en-IN')} active leads in this workspace? This affects every lead, not only the current page, and frees lead capacity.`)) return;
      if (window.prompt('Type ARCHIVE ALL to confirm this workspace-wide action.') !== 'ARCHIVE ALL') return;
    }
    setCleaningLeads(true);
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch('/leads/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, ...(scope === 'selected' ? { leadIds: selectedLeadIds } : {}) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const archivedCount = Number(payload.data?.archivedCount) || 0;
      setSelectedLeadIds([]);
      setAssignmentPreview(null);
      setNotice(`${archivedCount.toLocaleString('en-IN')} ${archivedCount === 1 ? 'lead was' : 'leads were'} archived and removed from active capacity.`);
      await refreshCapacity();
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not archive leads.');
    } finally {
      setCleaningLeads(false);
    }
  }

  return <section className="leads-feature">
    <div className="leads-page-heading"><div><p className="date-label">WORKSPACE / LEADS</p><h1>Leads</h1><p className="welcome-copy">Manage prospects from first touch to qualified opportunity.</p></div><div className="leads-header-actions">{canImportLeads && <LeadCsvImport triggerLabel="Import CSV" onImported={(count) => { setNotice(`${count} leads were imported.`); setRefresh((value) => value + 1); }} />}{leadConfiguration.canManage && <button className="button button-secondary" type="button" onClick={() => setConfigurationOpen(true)}>Lead statuses &amp; fields</button>}<button className="button button-primary" type="button" onClick={() => setDialogLead(null)}><span aria-hidden="true">＋</span> Add lead</button></div></div>
    {notice && <div className="module-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
    {error && <div className="leads-error" role="alert"><span>{error}</span>{error.includes('sign in') || error.includes('token') || error.includes('Authenticated') ? <Link href="/sign-in">Sign in</Link> : <button type="button" onClick={() => { setRefresh((value) => value + 1); setAssignmentRefresh((value) => value + 1); }}>Retry</button>}</div>}
    <div className="lead-capacity-and-cleanup">
      <LeadCapacityMeter capacity={capacity} error={capacityError} />
      {capacity?.canManageCleanup && <div className="lead-cleanup-actions">
        {selectedLeadIds.length > 0 && <button className="button button-secondary" type="button" disabled={cleaningLeads} onClick={() => void archiveLeads('selected')}>Archive {selectedLeadIds.length} selected</button>}
        <button className="button button-secondary" type="button" disabled={cleaningLeads || capacity.used === 0} onClick={() => void archiveLeads('all')}>{cleaningLeads ? 'Archiving…' : 'Archive all active leads'}</button>
      </div>}
    </div>
    {canManageAssignments && enabledFeatures?.includes('leads.assignment') && <section className="panel lead-assignment-panel" aria-label="Lead distribution">
      <div className="lead-assignment-heading"><div><strong>Lead distribution</strong><p>Split active leads evenly across your selected team members.</p></div><label className="lead-auto-assign-toggle"><input type="checkbox" checked={autoAssignEnabled} onChange={(event) => setAutoAssignEnabled(event.target.checked)} /> Automatically assign new leads (round-robin)</label></div>
      {assignees.length ? <div className="lead-assignment-members" role="group" aria-label="Team members to receive leads">
        {assignees.map((assignee) => <label key={assignee.id}><input type="checkbox" checked={assignmentUserIds.includes(assignee.id)} onChange={() => toggleAssignee(assignee.id)} />{assignee.name}</label>)}
      </div> : <p className="lead-assignment-empty">Add an active team member who can own leads to enable distribution.</p>}
      <div className="lead-assignment-actions">
        <span>{assignmentUserIds.length} team {assignmentUserIds.length === 1 ? 'member' : 'members'} selected · {selectedLeadIds.length} leads selected</span>
        <div>
          <button className="button button-secondary" type="button" onClick={() => void saveAssignmentSettings()} disabled={assignmentBusy || (autoAssignEnabled && !assignmentUserIds.length)}>Save auto-assignment</button>
          <button className="button button-secondary" type="button" onClick={() => void distributeLeads('selected')} disabled={assignmentBusy || !selectedLeadIds.length || !assignmentUserIds.length}>Distribute selected</button>
          <button className="button button-primary" type="button" onClick={() => void distributeLeads('all')} disabled={assignmentBusy || !assignmentUserIds.length}>Distribute all active</button>
          {selectedLeadIds.length > 0 && <button className="lead-clear-selection" type="button" onClick={() => setSelectedLeadIds([])} disabled={assignmentBusy}>Clear selection</button>}
        </div>
      </div>
    </section>}
    <section className="lead-charts-grid" aria-label="Lead analytics"><RadialBarChart title="Leads by source" items={leadAnalytics.bySource} /><PieBarChart title="Lead status mix" items={leadAnalytics.byStatus} unit="leads" /></section>
    <section className="leads-toolbar panel">
      <div className="leads-toolbar-copy"><strong>Lead directory</strong><span>{loading ? 'Updating leads…' : `${pageInfo.total} ${pageInfo.total === 1 ? 'lead' : 'leads'} total`}</span></div>
      <div className="leads-filters">
        <label className="module-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search leads…" aria-label="Search leads" />{query && <button type="button" onClick={() => { setQuery(''); setPage(1); }} aria-label="Clear search">×</button>}</label>
        <LeadFilterMultiSelect compact label="Status" options={statusOptions.map((value) => ({ value, label: statusLabel(value) }))} selectedValues={statusFilters} onChange={(values) => { setStatusFilters(values); setPage(1); }} emptySelectionLabel="All statuses" layout="grid" />
        <LeadFilterSelect compact label="Lead source" value={source} options={[
          { value: '', label: 'All lead sources' },
          ...sourceOptions.map((value) => ({ value, label: sourceLabel(value) })),
        ]} onChange={(value) => { setSource(value); setPage(1); }} />
        <LeadFilterMultiSelect compact label="Assigned user" options={assignees.map(({ id, name }) => ({ value: id, label: name }))} selectedValues={assignedFilters} onChange={(values) => { setAssignedFilters(values); setPage(1); }} emptyMessage="No users assigned" emptySelectionLabel="All users" />
        <LeadFilterSelect compact label="Follow-up time" value={followUpFilter} options={[
          { value: 'any', label: 'Any follow-up' },
          { value: 'today', label: 'Today' },
          { value: 'tomorrow', label: 'Tomorrow' },
          { value: 'overdue', label: 'Overdue' },
          { value: 'scheduled', label: 'All scheduled' },
        ]} onChange={(value) => { setFollowUpFilter(value); setPage(1); }} />
        <LeadFilterSelect compact label="Sort leads" value={sort} options={[
          { value: 'createdAt:desc', label: 'Newest first' },
          { value: 'createdAt:asc', label: 'Oldest first' },
          { value: 'name:asc', label: 'Name A–Z' },
          { value: 'name:desc', label: 'Name Z–A' },
          { value: 'company:asc', label: 'Company A–Z' },
        ]} onChange={(value) => { setSort(value); setPage(1); }} />
        <LeadFilterSelect compact label="Rows per page" value={pageSizeSelection} options={[
          { value: '10', label: '10 rows' },
          { value: '20', label: '20 rows' },
          { value: '30', label: '30 rows' },
          { value: 'custom', label: 'Custom…' },
        ]} onChange={(value) => {
          setPageSizeSelection(value);
          if (value !== 'custom') { setPageSize(Number(value)); setPage(1); }
        }} />
        {pageSizeSelection === 'custom' && <label className="table-page-size-custom toolbar-page-size-custom">
          <span className="sr-only">Custom rows per page</span>
          <input aria-label="Custom rows per page" type="number" min="1" max="100" step="1" value={customPageSize} onChange={(event) => setCustomPageSize(event.target.value)} placeholder="1–100" />
          <button type="button" disabled={!/^\d+$/.test(customPageSize) || Number(customPageSize) < 1 || Number(customPageSize) > 100} onClick={() => { setPageSize(Number(customPageSize)); setPage(1); }}>Apply</button>
        </label>}
        <LeadFilterMultiSelect
          compact
          label="Visible columns"
          buttonLabel="Columns"
          options={leadColumns.map(({ key, label }) => ({ value: key, label }))}
          selectedValues={visibleColumns}
          onChange={(values) => {
            setVisibleColumns(values);
            writeWorkspacePreference('leads.visible-columns', JSON.stringify(values));
          }}
          emptySelectionLabel="No columns selected"
          layout="grid"
          actionLabel={leadConfiguration.canManage ? '＋ Add custom column' : undefined}
          onAction={() => setConfigurationOpen(true)}
        />
        {enabledFeatures?.includes('leads.export') && <ExportMenu dataset={leadExportDataset} disabled={loading || pageInfo.total === 0} />}
        {hasActiveFilters && <button className="button button-secondary lead-reset-filters" type="button" onClick={() => { setQuery(''); setSource(''); setStatusFilters([]); setAssignedFilters([]); setFollowUpFilter('any'); setPage(1); }}>Reset filters</button>}
      </div>
    </section>
    <section className="lead-follow-up-summary" aria-label="Follow-up summary">
      <button type="button" className={followUpFilter === 'today' ? 'active' : ''} onClick={() => { setFollowUpFilter(followUpFilter === 'today' ? 'any' : 'today'); setPage(1); }}><span>FOLLOW-UP</span><strong>Today’s Follow-ups</strong><small>Open today’s follow-up list</small><b>{followUpSummary.today}</b></button>
      <button type="button" className={followUpFilter === 'tomorrow' ? 'active' : ''} onClick={() => { setFollowUpFilter(followUpFilter === 'tomorrow' ? 'any' : 'tomorrow'); setPage(1); }}><span>UP NEXT</span><strong>Tomorrow</strong><small>Scheduled follow-ups</small><b>{followUpSummary.tomorrow}</b></button>
      <button type="button" className={followUpFilter === 'overdue' ? 'active' : ''} onClick={() => { setFollowUpFilter(followUpFilter === 'overdue' ? 'any' : 'overdue'); setPage(1); }}><span>NEEDS ATTENTION</span><strong>Overdue</strong><small>Follow-ups past due</small><b>{followUpSummary.overdue}</b></button>
    </section>
    {assignmentPreview && <section className="panel lead-assignment-preview" aria-label="Proposed lead assignments">
      <div className="lead-assignment-heading"><div><strong>Review proposed assignments</strong><p>{assignmentPreview.assignedCount} active leads will be distributed evenly across {assignmentPreview.assigneeCount} selected employees. No changes are applied until you confirm.</p></div><button className="lead-clear-selection" type="button" onClick={() => setAssignmentPreview(null)} disabled={assignmentBusy}>Cancel</button></div>
      <div className="lead-assignment-preview-list"><table><thead><tr><th>LEAD</th><th>CURRENT OWNER</th><th>PROPOSED OWNER</th></tr></thead><tbody>{assignmentPreview.assignments.map((assignment) => <tr key={assignment.leadId}><td>{assignment.name}</td><td>{assignment.currentOwner}</td><td>{assignment.owner}</td></tr>)}</tbody></table></div>
      <button className="button button-primary" type="button" onClick={() => void applyDistribution()} disabled={assignmentBusy || !assignmentPreview.assignments.length}>{assignmentBusy ? 'Applying…' : 'Apply proposed assignments'}</button>
    </section>}
    <section className="panel leads-table-panel"><div className="table-scroll"><table className="leads-table"><thead><tr>{canSelectLeads && <th><input type="checkbox" aria-label="Select all visible leads" checked={leads.length > 0 && leads.every((lead) => selectedLeadIds.includes(lead.id))} onChange={toggleVisibleLeads} /></th>}{visibleLeadColumns.map((column) => <th key={column.key}>{column.label.toUpperCase()}</th>)}<th><span className="sr-only">Actions</span></th></tr></thead><tbody>
      {loading && !leads.length && Array.from({ length: 4 }, (_, index) => <tr className="lead-skeleton-row" key={`skeleton-${index}`}><td colSpan={visibleLeadColumns.length + (canSelectLeads ? 2 : 1)}><span /><span /><span /></td></tr>)}
      {!loading && leads.map((lead) => {
        const phone = lead.phone?.trim() ?? '';
        const phoneHref = phoneDialHref(phone);
        const whatsappLink = whatsappHref(phone);
        return <tr key={lead.id}>{canSelectLeads && <td><input type="checkbox" aria-label={`Select ${lead.name}`} checked={selectedLeadIds.includes(lead.id)} onChange={() => { setAssignmentPreview(null); setSelectedLeadIds((current) => current.includes(lead.id) ? current.filter((id) => id !== lead.id) : [...current, lead.id]); }} /></td>}{visibleLeadColumns.map((column) => <Fragment key={column.key}>{renderLeadColumn(lead, column, setDetailLead)}</Fragment>)}<td><div className="lead-row-actions"><a className="lead-quick-contact" href={phoneHref} onClick={(event) => { if (!phone) { event.preventDefault(); return; } void callLead(lead); }} aria-label={phone ? `Call ${lead.name}` : `${lead.name} has no phone number`} aria-disabled={!phone} title={phone ? 'Call lead' : 'No phone number'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.8h2.5l1.2 4-1.8 1.5a14 14 0 0 0 5.6 5.6l1.5-1.8 4 1.2v2.5c0 1.1-.9 2-2 2A15.2 15.2 0 0 1 5.2 5.8c0-1.1.9-2 2-2Z" /></svg></a><a className="lead-quick-contact whatsapp" href={whatsappLink} target="_blank" rel="noopener noreferrer" aria-label={phone ? `Message ${lead.name} on WhatsApp` : `${lead.name} has no phone number`} aria-disabled={!phone} title={phone ? 'WhatsApp lead' : 'No phone number'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.6a8.1 8.1 0 0 1-11.9 7.1L4 20l1.3-4A8.1 8.1 0 1 1 20 11.6Z" /><path d="M9 8.3c.2-.4.4-.4.7-.4h.4c.2 0 .3.1.4.4l.6 1.3c.1.2.1.4-.1.6l-.5.6c-.2.8 1.1 1.4 1.9 1.8.2.1.3.1.5-.1l.7-.8c.2-.2.4-.2.6-.1l1.3.6c.2.1.3.2.3.4 0 .2-.1.8-.5 1.1-.3.4-.9.6-1.4.6-.4 0-1-.1-1.7-.4a8.4 8.4 0 0 1-3.5-3 4 4 0 0 1-.8-2.1c0-.6.3-1.1.6-1.4Z" /></svg></a><button type="button" onClick={() => setDetailLead(lead)} aria-label={`View ${lead.name}`}>Details</button><button type="button" onClick={() => void archive(lead)} aria-label={`Archive ${lead.name}`}>Archive</button></div></td></tr>;
      })}
      {!loading && !error && !leads.length && <tr><td colSpan={visibleLeadColumns.length + (canSelectLeads ? 2 : 1)}><div className="leads-empty"><span className="leads-empty-icon">♙</span><strong>{hasActiveFilters ? 'No matching leads' : 'No leads yet'}</strong><p>{hasActiveFilters ? 'Try changing your search or filters.' : 'Add your first lead to start building your pipeline.'}</p>{!hasActiveFilters && <button className="button button-primary" type="button" onClick={() => setDialogLead(null)}>Add a lead</button>}</div></td></tr>}
    </tbody></table></div><div className="module-table-footer"><span>{loading ? 'Loading leads' : `Showing ${leads.length} of ${pageInfo.total} leads`}</span><div className="table-pagination">
      <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {Math.max(1, pageInfo.totalPages)}</span><button type="button" disabled={pageInfo.totalPages === 0 || page >= pageInfo.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button></div></div></section>
    {dialogLead !== undefined && createWorkspaceDialogPortal(<LeadDialog lead={dialogLead} statuses={leadConfiguration.statuses} fields={leadConfiguration.fields} onClose={() => setDialogLead(undefined)} onSaved={saved} />)}
    {configurationOpen && createWorkspaceDialogPortal(<LeadConfigurationDialog configuration={leadConfiguration} close={() => setConfigurationOpen(false)} saved={(updated) => {
      const newFields = updated.fields.filter(({ key }) => !leadConfiguration.fields.some((field) => field.key === key));
      if (newFields.length) setVisibleColumns((current) => {
        const next = [...new Set([...current, ...newFields.map(({ key }) => key)])];
        writeWorkspacePreference('leads.visible-columns', JSON.stringify(next));
        return next;
      });
      setLeadConfiguration(updated);
      setConfigurationOpen(false);
      setNotice('Workspace lead settings saved.');
      setConfigurationRefresh((value) => value + 1);
    }} />)}
    {detailLead && <LeadDetailDialog lead={detailLead} workspaceId={workspaceId} statuses={leadConfiguration.statuses} fields={leadConfiguration.fields} assignees={assignees} taskAssignees={taskAssignees} canAssign={canManageAssignments && enabledFeatures?.includes('leads.assignment') === true} canViewAssignmentHistory={enabledFeatures?.includes('leads.assignment') === true} canScheduleFieldWork={canScheduleFieldWork} canAssignTasks={canAssignTasks} canCreateInvoice={enabledFeatures?.includes('billing.invoices') === true} canCreateQuotation={enabledFeatures?.includes('billing.quotations') === true} onClose={() => setDetailLead(null)} onSaved={saved} onArchive={() => { setDetailLead(null); void archive(detailLead); }} />}
  </section>;
}
