import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../lib/api-client';
import NotificationPopover from './NotificationPopover';

vi.mock('../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));

afterEach(cleanup);

const apiFetchMock = vi.mocked(crmApiFetch);
const notification = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  type: 'activity_assigned',
  title: 'Activity assigned to you',
  body: 'Prepare proposal',
  activityId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  taskId: null,
  readAt: null,
  createdAt: '2026-10-30T12:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('NotificationPopover', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockImplementation(async (path) => {
      if (path === '/notifications?limit=20') return jsonResponse({ data: [notification], meta: { unreadCount: 1 } });
      if (path.endsWith('/read') || path === '/notifications/read-all' || path === '/notifications') return jsonResponse({ ok: true });
      return jsonResponse({ error: { message: 'Unexpected request' } }, 404);
    });
  });

  it('loads personal notifications and marks an item as read', async () => {
    const user = userEvent.setup();
    render(<NotificationPopover />);

    await screen.findByRole('button', { name: 'Notifications, 1 unread' });
    await user.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
    expect(await screen.findByText('Prepare proposal')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark read: Activity assigned to you' }));

    expect(await screen.findByText('You’re all caught up')).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(`/notifications/${notification.id}/read`, { method: 'PATCH' });
  });

  it('ignores a notification response that finishes after the component unmounts', async () => {
    const response = deferred<Response>();
    apiFetchMock.mockReturnValueOnce(response.promise);

    const view = render(<NotificationPopover />);
    expect(apiFetchMock).toHaveBeenCalledWith('/notifications?limit=20');
    view.unmount();

    await act(async () => {
      response.resolve(jsonResponse({ data: [notification], meta: { unreadCount: 1 } }));
      await response.promise;
    });

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows global platform announcements in the member inbox', async () => {
    const user = userEvent.setup();
    const announcement = {
      ...notification,
      id: 'platform:dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      type: 'platform_announcement',
      title: 'Platform update',
      body: 'A new CRM update is available.',
      activityId: null,
      resourceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    };
    apiFetchMock.mockImplementation(async (path) => path === '/notifications?limit=20'
      ? jsonResponse({ data: [announcement], meta: { unreadCount: 1 } })
      : jsonResponse({ ok: true }));
    render(<NotificationPopover />);

    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));

    expect(await screen.findByText('A new CRM update is available.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/');
    await user.click(screen.getByRole('button', { name: 'Mark read: Platform update' }));
    expect(apiFetchMock).toHaveBeenCalledWith(`/notifications/${announcement.id}/read`, { method: 'PATCH' });
  });

  it('pops up newly received notifications and keeps them in the notification center', async () => {
    let latest: typeof notification | null = null;
    apiFetchMock.mockImplementation(async (path) => {
      if (path === '/notifications?limit=20') {
        return jsonResponse({ data: latest ? [latest] : [], meta: { unreadCount: latest ? 1 : 0 } });
      }
      return jsonResponse({ ok: true });
    });
    const user = userEvent.setup();
    render(<NotificationPopover />);

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith('/notifications?limit=20'));
    expect(screen.queryByText('New notification')).not.toBeInTheDocument();

    latest = {
      ...notification,
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      title: 'You were mentioned',
      body: 'Review contract details',
      type: 'activity_mention',
    };
    await act(async () => {
      window.dispatchEvent(new Event('myr:workspace-refresh'));
    });

    expect(await screen.findByText('New notification')).toBeInTheDocument();
    expect(screen.getByText('You were mentioned')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open notification center' }));
    expect(await screen.findByRole('region', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Review contract details')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument();
  });

  it('pops up a recent unread notification already present on initial load', async () => {
    apiFetchMock.mockImplementation(async (path) => path === '/notifications?limit=20'
      ? jsonResponse({ data: [{ ...notification, createdAt: new Date().toISOString() }], meta: { unreadCount: 1 } })
      : jsonResponse({ ok: true }));
    render(<NotificationPopover />);

    expect(await screen.findByText('New notification')).toBeInTheDocument();
    expect(screen.getByText('Prepare proposal')).toBeInTheDocument();
  });

  it('clears only the notifications shown in the current member inbox', async () => {
    const user = userEvent.setup();
    render(<NotificationPopover />);
    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    await screen.findByText('Prepare proposal');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await user.click(screen.getByRole('button', { name: 'Confirm clear' }));

    expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith('/notifications', { method: 'DELETE' });
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });
});
