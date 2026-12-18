'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { crmApiFetch } from '../../../lib/api-client';
import { createCsv, parseCsv } from '../../../lib/csv';
import { createWorkspaceDialogPortal } from '../../components/WorkspaceDialogPortal';
import LeadCsvImport from '../leads/LeadCsvImport';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';
import ExportMenu from '../../components/ExportMenu';
import type { ExportDataset } from '../../../lib/data-export';
import { invalidateWorkspaceModuleAccessCache, notifyWorkspaceModuleAccessChanged } from '../../../lib/module-permissions';
import csvStyles from '../leads/LeadCsvImport.module.css';
import styles from './MembersManager.module.css';

type Role = 'owner' | 'admin' | 'sales_manager' | 'sales_rep' | 'read_only';
type Member = { userId: string; name: string; email: string; role: Role; status?: 'active' | 'pending'; customRoleId?: string | null; customRoleName?: string | null; reactivated?: boolean; invitationResent?: boolean; enabledModules: string[]; departmentId?: string | null; departmentName?: string | null; designation?: string | null; emailVerified: boolean; joinedAt: string };
type Department = { id: string; name: string; enabledModules: string[]; memberCount: number };
type WorkspaceRole = { id: string; name: string; description: string; permissionProfile: Exclude<Role, 'owner'> };
type MembershipRequest = { userId: string; name: string; email: string; requestedAt: string };
type SessionActivity = { name: string; email: string; loginAt: string; logoutAt: string | null; lastSeenAt: string; status: 'active' | 'signed_out' | 'expired'; device: string };
type EmployeeImportRow = { name: string; email: string; password: string; localErrors?: string[] };
type EmployeeImportPreview = { row: number; name: string; email: string; errors: string[] };

const employeeCsvTemplate = createCsv(['work_email', 'name', 'password'], []);
const maxImportRequestBytes = 80 * 1024;
const moduleLabels: Record<string, string> = {
  leads: 'Leads',
  contacts: 'Contacts',
  companies: 'Companies',
  deals: 'Deals',
  contracts: 'Contracts',
  'sales-targets': 'Sales targets',
  activities: 'Activities',
  tasks: 'Tasks',
  vendors: 'Vendors',
  'billing-invoicing': 'Billing & invoicing',
  automation: 'Automation',
  email: 'Email',
  reports: 'Reports',
  'audit-logs': 'Audit Logs',
  settings: 'Settings',
};

const roleOptions: { value: Exclude<Role, 'owner'>; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'sales_rep', label: 'Sales Representative' },
  { value: 'read_only', label: 'Read-only User' },
];
const roleLabel = (value: string, customRoles: WorkspaceRole[]) => customRoles.find((role) => role.id === value)?.name ?? roleOptions.find((role) => role.value === value)?.label ?? value.replaceAll('_', ' ');

async function responseMessage(response: Response) {
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error?.message ?? payload?.message ?? 'The request could not be completed.');
  return payload;
}

export default function MembersManager() {
  const enabledFeatures = useWorkspaceFeatureAccess() ?? [];
  const [members, setMembers] = useState<Member[]>([]);
  const [sessionActivity, setSessionActivity] = useState<SessionActivity[]>([]);
  const [requests, setRequests] = useState<MembershipRequest[]>([]);
  const [currentRole, setCurrentRole] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [employeeCsvRows, setEmployeeCsvRows] = useState<EmployeeImportRow[]>([]);
  const [employeeCsvPreview, setEmployeeCsvPreview] = useState<EmployeeImportPreview[]>([]);
  const [employeeCsvFileName, setEmployeeCsvFileName] = useState('');
  const [employeeCsvError, setEmployeeCsvError] = useState('');
  const [employeeCsvNotice, setEmployeeCsvNotice] = useState('');
  const [employeeCsvBusy, setEmployeeCsvBusy] = useState(false);
  const [employeeImportOpen, setEmployeeImportOpen] = useState(false);
  const [availableModules, setAvailableModules] = useState<string[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [workspaceRoles, setWorkspaceRoles] = useState<WorkspaceRole[]>([]);
  const [editingModulesFor, setEditingModulesFor] = useState<Member | null>(null);
  const [moduleDraft, setModuleDraft] = useState<string[]>([]);
  const [savingModules, setSavingModules] = useState(false);
  const [newEmployee, setNewEmployee] = useState({ name: '', email: '', role: 'sales_rep', departmentId: '', designation: '' });
  const [creatingEmployee, setCreatingEmployee] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState('');
  const [newDepartmentModules, setNewDepartmentModules] = useState<string[]>([]);
  const [savingDepartmentId, setSavingDepartmentId] = useState('');
  const [savingMemberId, setSavingMemberId] = useState('');
  const [resendingMemberId, setResendingMemberId] = useState('');

  useEffect(() => {
    const closeImport = () => setEmployeeImportOpen(false);
    window.addEventListener('myr:organization-changed', closeImport);
    return () => window.removeEventListener('myr:organization-changed', closeImport);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [membersResponse, requestsResponse, meResponse, modulesResponse, sessionsResponse, rolesResponse, departmentsResponse] = await Promise.all([
        crmApiFetch('/organizations/members'),
        crmApiFetch('/organizations/membership-requests'),
        crmApiFetch('/auth/me'),
        crmApiFetch('/organizations/modules'),
        crmApiFetch('/organizations/members/session-history'),
        crmApiFetch('/organizations/roles'),
        crmApiFetch('/organizations/departments'),
      ]);
      const [membersPayload, requestsPayload, mePayload, modulesPayload, sessionsPayload, rolesPayload, departmentsPayload] = await Promise.all([
        responseMessage(membersResponse),
        responseMessage(requestsResponse),
        responseMessage(meResponse),
        responseMessage(modulesResponse),
        responseMessage(sessionsResponse),
        responseMessage(rolesResponse),
        responseMessage(departmentsResponse),
      ]);
      setMembers(membersPayload.data as Member[]);
      setSessionActivity(Array.isArray(sessionsPayload.data) ? sessionsPayload.data as SessionActivity[] : []);
      const assignableModules = Array.isArray(modulesPayload.data.assignableModules)
        ? modulesPayload.data.assignableModules
        : modulesPayload.data.enabledModules;
      setAvailableModules(assignableModules.filter((module: string) => module !== 'team'));
      setRequests(requestsPayload.data as MembershipRequest[]);
      setWorkspaceRoles(Array.isArray(rolesPayload.data) ? rolesPayload.data as WorkspaceRole[] : []);
      setDepartments(Array.isArray(departmentsPayload.data) ? departmentsPayload.data as Department[] : []);
      const saved = sessionStorage.getItem('myr.organization');
      let organizationId = '';
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as { id?: unknown };
          if (typeof parsed.id === 'string') organizationId = parsed.id;
        } catch { /* Invalid cached organization data is ignored. */ }
      }
      const activeOrganization = (mePayload.organizations as { id: string; role: Role }[]).find((organization) => organization.id === organizationId)
        ?? (mePayload.organizations as { id: string; role: Role }[])[0];
      setCurrentRole(activeOrganization?.role ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load organization members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener('myr:workspace-refresh', load);
    return () => window.removeEventListener('myr:workspace-refresh', load);
  }, [load]);

  async function validateEmployeeCsv(rows: EmployeeImportRow[]) {
    setEmployeeCsvBusy(true);
    setEmployeeCsvError('');
    setEmployeeCsvNotice('');
    try {
      const response = await crmApiFetch('/organizations/members/import/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: rows.map(({ name, email }) => ({ name, email })) }),
      });
      const payload = await responseMessage(response);
      const previewRows = (payload.data.rows as EmployeeImportPreview[]).map((row, index) => {
        const password = rows[index]?.password ?? '';
        const localErrors = [
          ...(password.length < 8 || password.length > 128 ? ['Password must contain 8 to 128 characters.'] : []),
          ...(rows[index]?.localErrors ?? []),
        ];
        return { ...row, errors: [...row.errors, ...localErrors] };
      });
      setEmployeeCsvPreview(previewRows);
      if (!payload.data.canImport || previewRows.some(({ errors }) => errors.length > 0)) {
        setEmployeeCsvError('Fix the row errors below before importing employees.');
      }
    } catch (caught) {
      setEmployeeCsvError(caught instanceof Error ? caught.message : 'Could not validate this employee file.');
      setEmployeeCsvPreview([]);
    } finally {
      setEmployeeCsvBusy(false);
    }
  }

  async function chooseEmployeeCsv(file: File | undefined) {
    if (!file) return;
    setEmployeeCsvFileName(file.name);
    setEmployeeCsvError('');
    setEmployeeCsvNotice('');
    setEmployeeCsvPreview([]);
    if (file.size > 5 * 1024 * 1024) {
      setEmployeeCsvRows([]);
      setEmployeeCsvError('CSV files must be 5 MB or smaller.');
      return;
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const [headerRow, ...dataRows] = parseCsv(text);
      if (!headerRow || dataRows.length === 0) throw new Error('Choose a non-empty CSV with a header and at least one employee.');
      const headers = headerRow.map((header) => header.trim().toLowerCase());
      const emailIndex = headers.indexOf('work_email') >= 0 ? headers.indexOf('work_email') : headers.indexOf('email');
      const nameIndex = headers.indexOf('name');
      const passwordIndex = headers.indexOf('password');
      if (emailIndex < 0 || nameIndex < 0 || passwordIndex < 0) {
        throw new Error('Required columns are work_email (or email), name, and password. Download the template for an example.');
      }
      const rows = dataRows.map((values) => ({
        email: values[emailIndex] ?? '',
        name: values[nameIndex] ?? '',
        password: values[passwordIndex] ?? '',
        ...(values.length !== headerRow.length ? { localErrors: ['CSV row has a different number of columns than the header.'] } : {}),
      }));
      if (rows.length > 500) throw new Error('Import no more than 500 employees at a time.');
      if (new TextEncoder().encode(JSON.stringify({ rows })).byteLength > maxImportRequestBytes) {
        rows[0]?.localErrors?.push('Import request is too large. Split this file into smaller batches.');
        if (rows[0] && !rows[0].localErrors) rows[0].localErrors = ['Import request is too large. Split this file into smaller batches.'];
      }
      setEmployeeCsvRows(rows);
      await validateEmployeeCsv(rows);
    } catch (caught) {
      setEmployeeCsvRows([]);
      setEmployeeCsvError(caught instanceof Error ? caught.message : 'Could not read this CSV file as UTF-8.');
    }
  }

  async function importEmployees() {
    if (new TextEncoder().encode(JSON.stringify({ rows: employeeCsvRows })).byteLength > maxImportRequestBytes) {
      setEmployeeCsvError('Import request is too large. Split this file into smaller batches.');
      return;
    }
    setEmployeeCsvBusy(true);
    setEmployeeCsvError('');
    setEmployeeCsvNotice('');
    try {
      const response = await crmApiFetch('/organizations/members/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: employeeCsvRows }),
      });
      const payload = await responseMessage(response);
      setEmployeeCsvNotice(`${payload.data.createdCount} employees were added to this workspace.`);
      setNotice(`${payload.data.createdCount} employees were added to this workspace.`);
      setEmployeeCsvRows([]);
      setEmployeeCsvPreview([]);
      setEmployeeCsvFileName('');
      setEmployeeImportOpen(false);
      await load();
    } catch (caught) {
      const errorMessage = caught instanceof Error ? caught.message : 'Could not import employees. No accounts were created.';
      await validateEmployeeCsv(employeeCsvRows);
      setEmployeeCsvError(errorMessage);
    } finally {
      setEmployeeCsvBusy(false);
    }
  }

  function closeEmployeeImport() {
    if (employeeCsvBusy) return;
    setEmployeeImportOpen(false);
    setEmployeeCsvError('');
    setEmployeeCsvNotice('');
    setEmployeeCsvRows([]);
    setEmployeeCsvPreview([]);
    setEmployeeCsvFileName('');
  }

  async function employeeExportDataset(): Promise<ExportDataset> {
    const payload = await responseMessage(await crmApiFetch('/organizations/members/export'));
    const rows = (payload.data as Member[]).map((member) => [
      member.email,
      member.name,
      member.role,
      member.status ?? 'active',
      member.customRoleName ?? '',
      member.departmentName ?? '',
      member.designation ?? '',
      member.enabledModules,
      member.emailVerified,
      member.joinedAt,
    ]);
    return {
      fileName: 'workspace-employees',
      title: 'Workspace employees',
      headers: ['Work email', 'Name', 'Role', 'Status', 'Custom role', 'Department', 'Designation', 'Enabled modules', 'Email verified', 'Joined at'],
      rows,
    };
  }

  async function changeRole(member: Member, newRole: string) {
    setError('');
    try {
      await responseMessage(await crmApiFetch(`/organizations/members/${member.userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      }));
      setNotice(`${member.name} is now assigned the ${roleLabel(newRole, workspaceRoles)} role.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update this role.');
    }
  }

  async function removeMember(member: Member) {
    const isInvitation = member.status === 'pending';
    if (!window.confirm(isInvitation ? `Cancel the invitation for ${member.name}?` : `Remove ${member.name} from this workspace?`)) return;
    setError('');
    try {
      await responseMessage(await crmApiFetch(`/organizations/members/${member.userId}`, { method: 'DELETE' }));
      setNotice(isInvitation ? `The invitation for ${member.name} was cancelled.` : `${member.name} was removed from the workspace.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not remove this member.');
    }
  }

  async function resendInvitation(member: Member) {
    setResendingMemberId(member.userId);
    setError('');
    setNotice('');
    try {
      await responseMessage(await crmApiFetch('/organizations/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: member.name,
          email: member.email,
          role: member.customRoleId ?? member.role,
          departmentId: member.departmentId ?? null,
          designation: member.designation ?? '',
        }),
      }));
      setNotice(`A fresh invitation was sent to ${member.email}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not resend this invitation.');
    } finally {
      setResendingMemberId('');
    }
  }

  async function transferOwnership(member: Member) {
    if (!window.confirm(`Transfer workspace ownership to ${member.name}? You will become an Admin.`)) return;
    setError('');
    try {
      await responseMessage(await crmApiFetch(`/organizations/members/${member.userId}/transfer-ownership`, { method: 'PATCH' }));
      setNotice(`Ownership transferred to ${member.name}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not transfer ownership.');
    }
  }

  async function reviewRequest(joinRequest: MembershipRequest, decision: 'approve' | 'decline') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await responseMessage(await crmApiFetch(`/organizations/membership-requests/${joinRequest.userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      }));
      setNotice(`${joinRequest.name}'s request was ${decision === 'approve' ? 'approved' : 'declined'}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not review this request.');
    } finally {
      setBusy(false);
    }
  }

  function editModuleAccess(member: Member) {
    setEditingModulesFor(member);
    setModuleDraft(member.enabledModules.filter((module) => availableModules.includes(module)));
  }

  function toggleModule(module: string) {
    setModuleDraft((current) => current.includes(module)
      ? current.filter((value) => value !== module)
      : [...current, module]);
  }

  async function saveModuleAccess() {
    if (!editingModulesFor) return;
    setSavingModules(true);
    setError('');
    setNotice('');
    try {
      const payload = await responseMessage(await crmApiFetch(`/organizations/members/${editingModulesFor.userId}/modules`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabledModules: moduleDraft }),
      }));
      setMembers((current) => current.map((member) => member.userId === editingModulesFor.userId
        ? { ...member, enabledModules: payload.data.enabledModules as string[] }
        : member));
      invalidateWorkspaceModuleAccessCache();
      notifyWorkspaceModuleAccessChanged();
      setNotice(`Module access updated for ${editingModulesFor.name}.`);
      setEditingModulesFor(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update employee module access.');
    } finally {
      setSavingModules(false);
    }
  }

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingEmployee(true);
    setError('');
    setNotice('');
    try {
      const payload = await responseMessage(await crmApiFetch('/organizations/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEmployee),
      }));
      const created = payload.data as Member;
      setMembers((current) => current.some((member) => member.userId === created.userId)
        ? current.map((member) => member.userId === created.userId ? created : member)
        : [...current, created]);
      setNotice(`${created.invitationResent ? 'Invitation resent' : 'Invitation sent'} to ${created.email}. They can set their password using the secure link.`);
      setNewEmployee({ name: '', email: '', role: 'sales_rep', departmentId: '', designation: '' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the employee account.');
    } finally {
      setCreatingEmployee(false);
    }
  }

  async function updateMemberDepartment(member: Member, changes: { departmentId?: string | null; designation?: string }) {
    setSavingMemberId(member.userId);
    setError('');
    try {
      const payload = await responseMessage(await crmApiFetch(`/organizations/members/${member.userId}/department`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      }));
      setMembers((current) => current.map((item) => item.userId === member.userId ? {
        ...item,
        departmentId: payload.data.departmentId,
        departmentName: payload.data.departmentName,
        designation: payload.data.designation,
        enabledModules: payload.data.enabledModules,
      } : item));
      invalidateWorkspaceModuleAccessCache();
      notifyWorkspaceModuleAccessChanged();
      setNotice(`Department details updated for ${member.name}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not update ${member.name}'s department details.`);
    } finally {
      setSavingMemberId('');
    }
  }

  async function createDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDepartmentId('new');
    setError('');
    try {
      const payload = await responseMessage(await crmApiFetch('/organizations/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newDepartmentName, enabledModules: newDepartmentModules }),
      }));
      setDepartments((current) => [...current, { ...payload.data, memberCount: 0 } as Department].sort((a, b) => a.name.localeCompare(b.name)));
      invalidateWorkspaceModuleAccessCache();
      notifyWorkspaceModuleAccessChanged();
      setNewDepartmentName('');
      setNewDepartmentModules([]);
      setNotice(`${payload.data.name} department created.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create department.');
    } finally {
      setSavingDepartmentId('');
    }
  }

  async function updateDepartmentModules(department: Department, module: string) {
    const enabledModules = department.enabledModules.includes(module)
      ? department.enabledModules.filter((item) => item !== module)
      : [...department.enabledModules, module];
    setSavingDepartmentId(department.id);
    setError('');
    try {
      const payload = await responseMessage(await crmApiFetch(`/organizations/departments/${department.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabledModules }),
      }));
      setDepartments((current) => current.map((item) => item.id === department.id ? { ...item, ...payload.data } : item));
      setMembers((current) => current.map((member) => member.departmentId === department.id
        ? { ...member, enabledModules: payload.data.enabledModules }
        : member));
      invalidateWorkspaceModuleAccessCache();
      notifyWorkspaceModuleAccessChanged();
      setNotice(`${department.name} module access updated.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not update ${department.name} module access.`);
    } finally {
      setSavingDepartmentId('');
    }
  }

  async function renameDepartment(department: Department, name: string) {
    const normalizedName = name.trim();
    if (!normalizedName || normalizedName === department.name) return;
    setSavingDepartmentId(department.id);
    setError('');
    try {
      const payload = await responseMessage(await crmApiFetch(`/organizations/departments/${department.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: normalizedName }),
      }));
      setDepartments((current) => current.map((item) => item.id === department.id ? { ...item, ...payload.data } : item));
      setMembers((current) => current.map((member) => member.departmentId === department.id
        ? { ...member, departmentName: payload.data.name }
        : member));
      setNotice(`${department.name} department renamed.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not rename ${department.name}.`);
    } finally {
      setSavingDepartmentId('');
    }
  }

  async function deleteDepartment(department: Department) {
    if (!window.confirm(`Delete ${department.name}? Members will be unassigned and lose department-based module access.`)) return;
    setSavingDepartmentId(department.id);
    setError('');
    try {
      await responseMessage(await crmApiFetch(`/organizations/departments/${department.id}`, { method: 'DELETE' }));
      setDepartments((current) => current.filter((item) => item.id !== department.id));
      setMembers((current) => current.map((member) => member.departmentId === department.id
        ? { ...member, departmentId: null, departmentName: null, enabledModules: [] }
        : member));
      invalidateWorkspaceModuleAccessCache();
      notifyWorkspaceModuleAccessChanged();
      setNotice(`${department.name} department deleted.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not delete ${department.name}.`);
    } finally {
      setSavingDepartmentId('');
    }
  }

  const canManage = currentRole === 'owner' || currentRole === 'admin';
  return (
    <section className={styles.manager}>
      <header className={styles.heading}>
        <div><p className="date-label">WORKSPACE / TEAM</p><h1>Team & access</h1><p className="welcome-copy">Review join requests and manage your workspace members.</p></div>
      </header>
      {error && <div className={styles.error} role="alert">{error}</div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}
      {!loading && !canManage && !error && <div className={styles.error} role="alert">Only the Organization Owner or Admin can manage members and invitations.</div>}

      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>Members</h2><p>{members.filter((member) => member.status !== 'pending').length} active{members.some((member) => member.status === 'pending') ? ` · ${members.filter((member) => member.status === 'pending').length} pending invitations` : ''}</p></div>{canManage && enabledFeatures.includes('team.export') && <ExportMenu dataset={employeeExportDataset} disabled={loading || employeeCsvBusy} />}</div>
        {loading ? <p className={styles.empty}>Loading members…</p> : members.length === 0 ? <p className={styles.empty}>No members are available.</p> : (
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>MEMBER</th><th>EMAIL</th><th>ROLE</th><th>DEPARTMENT</th><th>DESIGNATION</th><th>MODULE ACCESS</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
            <tbody>{members.map((member) => <tr key={member.userId}>
              <td><strong>{member.name}</strong></td>
              <td>{member.email}</td>
              <td>{member.role === 'owner' || member.status === 'pending'
                ? <span className={styles.roleBadge}>{member.role === 'owner' ? 'Owner' : roleLabel(member.customRoleId ?? member.role, workspaceRoles)}</span>
                : <select aria-label={`Role for ${member.name}`} value={member.customRoleId ?? member.role} disabled={!canManage} onChange={(event) => void changeRole(member, event.target.value)}>{roleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}{workspaceRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select>}</td>
              <td><select aria-label={`Department for ${member.name}`} value={member.departmentId ?? ''} disabled={!canManage || savingMemberId === member.userId} onChange={(event) => void updateMemberDepartment(member, { departmentId: event.target.value || null })}><option value="">Unassigned</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></td>
              <td><input aria-label={`Designation for ${member.name}`} defaultValue={member.designation ?? ''} maxLength={100} disabled={!canManage || savingMemberId === member.userId} onBlur={(event) => { const designation = event.currentTarget.value.trim(); if (designation !== (member.designation ?? '')) void updateMemberDepartment(member, { designation }); }} /></td>
              <td>{member.status === 'pending'
                ? <span>{member.departmentName ? `${member.departmentName} department` : 'Not assigned until accepted'}</span>
                : member.role === 'owner' || member.role === 'admin'
                ? <span className={styles.roleBadge}>All CRM modules</span>
                : member.departmentId
                  ? <span>{member.enabledModules.filter((module) => availableModules.includes(module)).length} modules · {member.departmentName}</span>
                  : <button type="button" className={styles.moduleAccessButton} onClick={() => editModuleAccess(member)}>{member.enabledModules.filter((module) => availableModules.includes(module)).length} modules · Manage</button>}</td>
              <td><span className={member.status === 'pending' ? styles.pending : styles.verified}>{member.status === 'pending' ? 'Invitation pending' : 'Active'}</span></td>
              <td className={styles.actions}>{member.status === 'pending' && <button type="button" disabled={!canManage || resendingMemberId === member.userId} onClick={() => void resendInvitation(member)}>{resendingMemberId === member.userId ? 'Resending…' : 'Resend invitation'}</button>}{member.status !== 'pending' && currentRole === 'owner' && member.role !== 'owner' && <button type="button" onClick={() => void transferOwnership(member)}>Transfer ownership</button>}{member.role !== 'owner' && <button type="button" className={styles.danger} disabled={!canManage} onClick={() => void removeMember(member)}>{member.status === 'pending' ? 'Cancel invitation' : 'Remove'}</button>}</td>
            </tr>)}</tbody>
          </table></div>
        )}
        {editingModulesFor && canManage && <div className={styles.moduleAccessEditor} aria-label={`Module access for ${editingModulesFor.name}`}>
          <div><strong>CRM modules for {editingModulesFor.name}</strong><p>Choose the modules this employee can access. Team & access is reserved for CRM Admins.</p></div>
          <div className={styles.moduleAccessChoices}>
            {availableModules.map((module) => <label key={module}><input type="checkbox" checked={moduleDraft.includes(module)} onChange={() => toggleModule(module)} />{moduleLabels[module] ?? module}</label>)}
          </div>
          <div className={styles.moduleAccessActions}>
            <button type="button" className="button button-secondary" disabled={savingModules} onClick={() => setEditingModulesFor(null)}>Cancel</button>
            <button type="button" className="button button-primary" disabled={savingModules} onClick={() => void saveModuleAccess()}>{savingModules ? 'Saving…' : 'Save module access'}</button>
          </div>
        </div>}
      </section>

      {canManage && <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>Employee sign-in activity</h2><p>Recent employee login and logout times for this workspace.</p></div></div>
        {loading ? <p className={styles.empty}>Loading sign-in activity…</p> : sessionActivity.length === 0 ? <p className={styles.empty}>No employee sign-ins recorded yet.</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>EMPLOYEE</th><th>LOGGED IN</th><th>LOGGED OUT</th><th>DEVICE</th><th>STATUS</th></tr></thead><tbody>{sessionActivity.map((session, index) => <tr key={`${session.email}-${session.loginAt}-${index}`}><td><strong>{session.name}</strong><br />{session.email}</td><td>{new Date(session.loginAt).toLocaleString()}</td><td>{session.logoutAt ? new Date(session.logoutAt).toLocaleString() : 'Still active'}</td><td>{session.device}</td><td><span className={session.status === 'active' ? styles.verified : styles.pending}>{session.status === 'signed_out' ? 'Signed out' : session.status === 'expired' ? 'Expired' : 'Active'}</span></td></tr>)}</tbody></table></div>}
      </section>}

      {canManage && <>
        <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Departments &amp; module access</h2><p>Department modules control access for assigned employees; their workspace role still controls permissions within each module.</p></div></div>
          <form className={styles.departmentForm} onSubmit={(event) => void createDepartment(event)}>
            <label>Department name<input required minLength={2} maxLength={80} value={newDepartmentName} onChange={(event) => setNewDepartmentName(event.target.value)} placeholder="e.g. Sales" /></label>
            <div className={styles.departmentModuleChoices} aria-label="Modules for the new department">
              {availableModules.map((module) => <label key={module}><input type="checkbox" checked={newDepartmentModules.includes(module)} onChange={() => setNewDepartmentModules((current) => current.includes(module) ? current.filter((item) => item !== module) : [...current, module])} />{moduleLabels[module] ?? module}</label>)}
            </div>
            <div><button className="button button-primary" type="submit" disabled={savingDepartmentId === 'new' || !newDepartmentName.trim()}>{savingDepartmentId === 'new' ? 'Creating…' : 'Create department'}</button></div>
          </form>
          {departments.length === 0 ? <p className={styles.empty}>No departments yet. Create one to assign shared module access.</p> : <div className={styles.departmentList}>
            {departments.map((department) => <article className={styles.departmentCard} key={department.id}>
              <div className={styles.departmentCardHeading}>
                <div><input className={styles.departmentNameInput} aria-label={`Department name ${department.name}`} defaultValue={department.name} disabled={savingDepartmentId === department.id} onBlur={(event) => { void renameDepartment(department, event.currentTarget.value); }} /><small>{department.memberCount} assigned {department.memberCount === 1 ? 'member' : 'members'}</small></div>
                <button type="button" disabled={savingDepartmentId === department.id} onClick={() => void deleteDepartment(department)}>Delete</button>
              </div>
              <div className={styles.departmentModuleChoices} aria-label={`Modules for ${department.name}`}>
                {availableModules.map((module) => <label key={module}><input type="checkbox" checked={department.enabledModules.includes(module)} disabled={savingDepartmentId === department.id} onChange={() => void updateDepartmentModules(department, module)} />{moduleLabels[module] ?? module}</label>)}
              </div>
              {savingDepartmentId === department.id && <span className={styles.departmentSaveStatus} role="status">Saving department access…</span>}
            </article>)}
          </div>}
        </section>

        {enabledFeatures.includes('team.invite') && <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Invite employee</h2><p>Send a secure, single-use link so they can set their own password and join this workspace.</p></div></div>
          <form className={styles.csvImport} onSubmit={(event) => void createEmployee(event)}>
            <div className={styles.csvActions}>
              <label>Employee name<input required minLength={2} maxLength={100} autoComplete="name" value={newEmployee.name} onChange={(event) => setNewEmployee((current) => ({ ...current, name: event.target.value }))} /></label>
              <label>Work email<input required type="email" maxLength={254} autoComplete="email" value={newEmployee.email} onChange={(event) => setNewEmployee((current) => ({ ...current, email: event.target.value }))} /></label>
              <label>Role<select value={newEmployee.role} onChange={(event) => setNewEmployee((current) => ({ ...current, role: event.target.value }))}>{roleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}{workspaceRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
              <label>Department<select value={newEmployee.departmentId} onChange={(event) => setNewEmployee((current) => ({ ...current, departmentId: event.target.value }))}><option value="">Unassigned</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
              <label>Designation<input maxLength={100} value={newEmployee.designation} onChange={(event) => setNewEmployee((current) => ({ ...current, designation: event.target.value }))} placeholder="e.g. Account Executive" /></label>
              <button className="button button-primary" type="submit" disabled={creatingEmployee}>{creatingEmployee ? 'Sending invitation…' : 'Send employee invitation'}</button>
            </div>
            <p>The plan’s seat limit applies. Department module access applies when the employee accepts; unassigned employees need individual module access in the Members list.</p>
          </form>
        </section>}

        {enabledFeatures.includes('team.import') && <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Employee onboarding by CSV</h2><p>Preview and validate work email, name, and password before adding accounts.</p></div><button className="button button-secondary" type="button" aria-haspopup="dialog" aria-expanded={employeeImportOpen} onClick={() => { setEmployeeCsvError(''); setEmployeeCsvNotice(''); setEmployeeImportOpen(true); }}>Import employees CSV</button></div>
        </section>}

        {employeeImportOpen && enabledFeatures.includes('team.import') && createWorkspaceDialogPortal(
          <div className={csvStyles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEmployeeImport(); }}>
            <section className={csvStyles.modal} role="dialog" aria-modal="true" aria-labelledby="employee-csv-import-title">
              <header className={csvStyles.modalHeading}>
                <div><h2 id="employee-csv-import-title">Import employees from CSV</h2><p>Required columns: work_email, name, and password. Passwords are never shown in the preview or export.</p></div>
                <button type="button" className={csvStyles.modalClose} aria-label="Close CSV import" onClick={closeEmployeeImport} disabled={employeeCsvBusy}>×</button>
              </header>
              <div className={styles.csvImport}>
                <div className={styles.csvActions}>
                  <a className="button button-secondary" href={`data:text/csv;charset=utf-8,${encodeURIComponent(employeeCsvTemplate)}`} download="employee-template.csv">Download CSV template</a>
                  <label className="button button-secondary">Choose employee CSV<input type="file" accept=".csv,text/csv" hidden disabled={employeeCsvBusy} onChange={(event) => { void chooseEmployeeCsv(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label>
                  {employeeCsvPreview.length > 0 && <button className="button button-primary" type="button" disabled={employeeCsvBusy || employeeCsvPreview.some(({ errors }) => errors.length > 0)} onClick={() => void importEmployees()}>{employeeCsvBusy ? 'Importing…' : `Import ${employeeCsvPreview.length} employees`}</button>}
                </div>
                {employeeCsvFileName && <p className={styles.csvFilename}>Selected: {employeeCsvFileName}</p>}
                {employeeCsvError && <p className={styles.error} role="alert">{employeeCsvError}</p>}
                {employeeCsvNotice && <p className={styles.notice} role="status">{employeeCsvNotice}</p>}
                {employeeCsvPreview.length > 0 && <div className={styles.csvPreview}>
                  <strong>Preview: {employeeCsvPreview.filter(({ errors }) => errors.length === 0).length} valid of {employeeCsvPreview.length} rows</strong>
                  <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>ROW</th><th>NAME</th><th>WORK EMAIL</th><th>VALIDATION</th></tr></thead><tbody>
                    {employeeCsvPreview.map((row) => <tr key={row.row}><td>{row.row}</td><td>{row.name || '—'}</td><td>{row.email || '—'}</td><td>{row.errors.length ? row.errors.join(' ') : 'Ready to import'}</td></tr>)}
                  </tbody></table></div>
                </div>}
              </div>
            </section>
          </div>,
        )}

        {enabledFeatures.includes('leads.import') && <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Lead onboarding</h2><p>Use the Leads area for manual creation, editing, search, filters, and archiving.</p></div><Link className="button button-secondary" href="/leads">Open lead management</Link></div>
          <div className={styles.csvImport}><LeadCsvImport compact onImported={(count) => setNotice(`${count} leads were imported into this workspace.`)} /></div>
        </section>}

        <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Join requests</h2><p>{requests.length} waiting for workspace admin approval.</p></div></div>
          {requests.length === 0 ? <p className={styles.empty}>No pending requests.</p> : <ul className={styles.invitationList}>{requests.map((joinRequest) => <li key={joinRequest.userId}><div><strong>{joinRequest.name}</strong><span>{joinRequest.email} · Requested {new Date(joinRequest.requestedAt).toLocaleDateString()}</span></div><div className={styles.actions}><button type="button" disabled={busy} onClick={() => void reviewRequest(joinRequest, 'approve')}>Approve</button><button type="button" className={styles.danger} disabled={busy} onClick={() => void reviewRequest(joinRequest, 'decline')}>Decline</button></div></li>)}</ul>}
        </section>
      </>}
    </section>
  );
}
