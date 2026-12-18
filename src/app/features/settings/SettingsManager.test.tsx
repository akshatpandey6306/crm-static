import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../../lib/api-client';
import { useWorkspaceFeatureAccess } from '../../components/WorkspaceModuleAccess';
import SettingsManager from './SettingsManager';

vi.mock('../../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));
const featureAccessMock = vi.hoisted(() => vi.fn(() => ['settings.workspace_logo', 'settings.crm_theme']));
vi.mock('../../components/WorkspaceModuleAccess', () => ({
  useWorkspaceFeatureAccess: () => featureAccessMock(),
}));

afterEach(() => {
  cleanup();
  document.querySelector('.app-shell')?.remove();
});

const apiFetchMock = vi.mocked(crmApiFetch);
const initialSettings = {
  organizationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  organizationName: 'Northstar Studio',
  planCode: 'business',
  currency: 'USD',
  timezone: 'UTC',
  weekStartsOn: 1,
  dateFormat: 'DD MMM YYYY',
  timeFormat: '12h',
  taskReminderCadence: 'due_and_first_overdue',
  taskReminderDaysBefore: 1,
  taskReminderRepeatDays: 1,
  crmTheme: 'default',
  workspaceLogoData: null,
  updatedAt: null,
  canEdit: true,
};
const initialNotificationPreferences = {
  emailEnabled: false,
  pushEnabled: false,
  activities: true,
  contracts: true,
  automation: true,
  security: true,
  billing: true,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('SettingsManager', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    featureAccessMock.mockReturnValue(['settings.workspace_logo', 'settings.crm_theme']);
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === '/notifications/preferences') {
        return jsonResponse({ data: init.method === 'PATCH' ? JSON.parse(String(init.body)) : initialNotificationPreferences });
      }
      if (init.method === 'PATCH') return jsonResponse({ data: { ...initialSettings, currency: 'EUR', updatedAt: '2026-10-30T12:00:00.000Z' } });
      return jsonResponse({ data: initialSettings });
    });
  });

  it('loads settings and saves workspace preferences through the API', async () => {
    const user = userEvent.setup();
    render(<SettingsManager />);

    const currency = await screen.findByRole('combobox', { name: /Currency/ });
    await user.selectOptions(currency, 'EUR');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Workspace settings saved');
    expect(apiFetchMock).toHaveBeenCalledWith('/settings', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ organizationName: 'Northstar Studio', currency: 'EUR', timezone: 'UTC', weekStartsOn: 1, dateFormat: 'DD MMM YYYY', timeFormat: '12h', taskReminderCadence: 'due_and_first_overdue', taskReminderDaysBefore: 1, taskReminderRepeatDays: 1 }),
    }));
  });

  it('keeps preferences read-only when the server says the member cannot edit', async () => {
    featureAccessMock.mockReturnValue([]);
    apiFetchMock.mockResolvedValue(jsonResponse({ data: { ...initialSettings, planCode: 'starter', canEdit: false } }));
    render(<SettingsManager />);

    expect(await screen.findByLabelText('Workspace name')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /Currency/ })).toBeDisabled();
    expect(await screen.findByText('Ask a workspace owner to contact the platform administrator about CRM themes')).toBeInTheDocument();
  });

  it('keeps CRM themes locked on Growth when the plan feature is not entitled', async () => {
    const user = userEvent.setup();
    featureAccessMock.mockReturnValue(['settings.workspace_logo']);
    apiFetchMock.mockImplementation(async () => jsonResponse({ data: { ...initialSettings, planCode: 'growth', canEdit: true } }));
    render(<SettingsManager />);

    expect(await screen.findByText('Contact your platform administrator to enable CRM themes for this plan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Teal' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Information: CRM themes' }));
    expect(screen.getByText('CRM theme selection is not enabled for this workspace plan.')).toBeInTheDocument();
  });

  it('shows useful workspace shortcuts beneath the work-week settings', async () => {
    render(<SettingsManager />);

    expect(await screen.findByRole('heading', { name: 'Workspace tools' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Security & devices' })).toHaveAttribute('href', '/settings/security');
    expect(screen.getByRole('link', { name: 'Meta Lead Ads' })).toHaveAttribute('href', '/settings/integrations');
    expect(screen.getByRole('link', { name: 'Email delivery' })).toHaveAttribute('href', '/email');
  });

  it('saves per-user notification email preferences', async () => {
    const user = userEvent.setup();
    render(<SettingsManager />);
    await user.click(await screen.findByRole('checkbox', { name: /Email notifications/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Contract renewal reminders' }));
    await user.click(screen.getByRole('button', { name: 'Save notification preferences' }));

    expect(await screen.findByText('Notification preferences saved.')).toHaveAttribute('role', 'status');
    expect(apiFetchMock).toHaveBeenCalledWith('/notifications/preferences', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ ...initialNotificationPreferences, emailEnabled: true, contracts: false }),
    }));
  });

  it('enables every notification category with one choice', async () => {
    const user = userEvent.setup();
    const partiallyEnabled = { ...initialNotificationPreferences, activities: false, contracts: false };
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === '/notifications/preferences') {
        return jsonResponse({ data: init.method === 'PATCH' ? JSON.parse(String(init.body)) : partiallyEnabled });
      }
      return jsonResponse({ data: initialSettings });
    });
    render(<SettingsManager />);
    await user.click(await screen.findByRole('checkbox', { name: /Allow all notifications/ }));
    await user.click(screen.getByRole('button', { name: 'Save notification preferences' }));

    expect(await screen.findByText('Notification preferences saved.')).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith('/notifications/preferences', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({
        ...initialNotificationPreferences,
        emailEnabled: true,
      }),
    }));
  });

  it('allows an entitled non-Business plan to select a CRM theme and restore the default theme', async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async () => jsonResponse({ data: { ...initialSettings, planCode: 'starter' } }));
    const appShell = document.createElement('div');
    appShell.className = 'app-shell';
    document.body.append(appShell);
    render(<SettingsManager />);

    const tealTheme = await screen.findByRole('button', { name: 'Teal' });
    expect(screen.getByRole('heading', { name: 'CRM themes' })).toBeInTheDocument();
    expect(screen.queryByText(/Each theme changes navigation, greeting, profile presentation, metric cards and controls—not only color/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Information: CRM themes' }));
    expect(screen.getByText(/Each theme changes navigation, greeting, profile presentation, metric cards and controls—not only color/)).toBeInTheDocument();
    expect(tealTheme).toHaveAttribute('aria-pressed', 'false');
    await user.click(tealTheme);
    expect(appShell).toHaveAttribute('data-crm-theme', 'teal');
    expect(tealTheme).toHaveAttribute('aria-pressed', 'true');
    expect(apiFetchMock).toHaveBeenLastCalledWith('/settings', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ crmTheme: 'teal' }),
    }));

    await user.click(screen.getByRole('button', { name: 'Use default theme' }));
    expect(appShell).toHaveAttribute('data-crm-theme', 'default');
    expect(apiFetchMock).toHaveBeenLastCalledWith('/settings', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ crmTheme: 'default' }),
    }));
  });

  it('uploads the workspace logo without changing LeadPilot branding', async () => {
    const user = userEvent.setup();
    const objectId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    apiFetchMock.mockImplementation(async (_path, init = {}) => {
      if (init.method === 'POST') return jsonResponse({ data: { id: objectId } });
      if (init.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { workspaceLogoObjectId?: string | null };
        return jsonResponse({ data: { ...initialSettings, workspaceLogoData: body.workspaceLogoObjectId ? 'https://storage.example/logo.png' : null, workspaceLogoObjectId: body.workspaceLogoObjectId ?? null } });
      }
      return jsonResponse({ data: initialSettings });
    });
    render(<SettingsManager />);
    const file = new File(['small-test-image'], 'workspace.png', { type: 'image/png' });
    await user.upload(await screen.findByLabelText('Upload logo'), file);

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith('/storage/objects', expect.objectContaining({
      method: 'POST',
      body: expect.any(FormData),
    })));
    expect(apiFetchMock).toHaveBeenCalledWith('/settings', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ workspaceLogoObjectId: objectId }),
    }));
    expect(await screen.findByRole('status')).toHaveTextContent('Workspace logo saved.');
    expect(screen.getByAltText('Northstar Studio logo preview')).toBeInTheDocument();
  });
});
