'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import { useWorkspaceAutoRefresh } from './WorkspaceAutoRefresh';

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  activityId: string | null;
  taskId: string | null;
  resourceId: string | null;
  readAt: string | null;
  createdAt: string;
};

const NOTIFICATION_POLL_INTERVAL_MS = 15_000;
const NOTIFICATION_TOAST_DURATION_MS = 8_000;
const INITIAL_TOAST_MAX_AGE_MS = 60_000;
const MAX_VISIBLE_TOASTS = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Something went wrong. Please try again.';
  const result = payload as { error?: { message?: unknown }; message?: unknown };
  const message = result.error?.message ?? result.message;
  return typeof message === 'string' ? message : 'Something went wrong. Please try again.';
}

function relativeTime(value: string) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (Math.abs(seconds) < 60) return formatter.format(seconds, 'second');
  if (Math.abs(seconds) < 3600) return formatter.format(Math.round(seconds / 60), 'minute');
  if (Math.abs(seconds) < 86400) return formatter.format(Math.round(seconds / 3600), 'hour');
  return formatter.format(Math.round(seconds / 86400), 'day');
}

export default function NotificationPopover() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  useWorkspaceAutoRefresh(setRefresh);
  const root = useRef<HTMLDivElement>(null);
  const seenNotificationIds = useRef(new Set<string>());
  const pendingToastNotifications = useRef<Notification[]>([]);
  const initialLoadComplete = useRef(false);
  const toastTimers = useRef<number[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!initialLoadComplete.current) setLoading(true);
      try {
        const response = await crmApiFetch('/notifications?limit=20');
        if (!active) return;
        const payload: unknown = await response.json();
        if (!active) return;
        if (!response.ok) throw new Error(errorMessage(payload));
        if (
          !isRecord(payload)
          || !Array.isArray(payload.data)
          || !isRecord(payload.meta)
          || typeof payload.meta.unreadCount !== 'number'
        ) {
          throw new Error('The CRM API returned an invalid notifications response.');
        }
        if (active) {
          const incoming = payload.data as Notification[];
          const newlyReceived = incoming.filter((item) => {
            if (item.readAt || seenNotificationIds.current.has(item.id)) return false;
            if (initialLoadComplete.current) return true;
            const age = Date.now() - new Date(item.createdAt).getTime();
            return age >= 0 && age <= INITIAL_TOAST_MAX_AGE_MS;
          });
          const pendingIds = new Set(pendingToastNotifications.current.map((item) => item.id));
          pendingToastNotifications.current.push(...newlyReceived.filter((item) => !pendingIds.has(item.id)));
          for (const item of incoming) seenNotificationIds.current.add(item.id);
          while (seenNotificationIds.current.size > 100) {
            const oldestId = seenNotificationIds.current.values().next().value;
            if (oldestId === undefined) break;
            seenNotificationIds.current.delete(oldestId);
          }
          initialLoadComplete.current = true;
          setNotifications(incoming);
          setUnreadCount(payload.meta.unreadCount);
          setError('');
          const newNotifications = pendingToastNotifications.current.splice(0, MAX_VISIBLE_TOASTS);
          if (newNotifications.length > 0) {
            setToasts((current) => {
              const currentIds = new Set(current.map((item) => item.id));
              const additions = newNotifications.filter((item) => !currentIds.has(item.id));
              return [...additions, ...current].slice(0, MAX_VISIBLE_TOASTS);
            });
            for (const item of newNotifications) {
              const timer = window.setTimeout(() => {
                setToasts((current) => current.filter((toast) => toast.id !== item.id));
                toastTimers.current = toastTimers.current.filter((activeTimer) => activeTimer !== timer);
              }, NOTIFICATION_TOAST_DURATION_MS);
              toastTimers.current.push(timer);
            }
          }
        }
      } catch (cause) {
        if (!active || (cause instanceof Error && cause.name === 'AbortError')) return;
        setError(cause instanceof Error && cause.message.includes('fetch')
          ? 'Could not reach notifications.'
          : cause instanceof Error ? cause.message : 'Could not load notifications.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') setRefresh((value) => value + 1);
    }, NOTIFICATION_POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => () => {
    for (const timer of toastTimers.current) window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  async function markRead(notification: Notification) {
    if (notification.readAt) return;
    setError('');
    try {
      const response = await crmApiFetch(`/notifications/${notification.id}/read`, { method: 'PATCH' });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((current) => Math.max(0, current - 1));
      setToasts((current) => current.filter((item) => item.id !== notification.id));
      pendingToastNotifications.current = pendingToastNotifications.current.filter((item) => item.id !== notification.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark this notification as read.');
    }
  }

  async function markAllRead() {
    setError('');
    try {
      const response = await crmApiFetch('/notifications/read-all', { method: 'POST' });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? readAt })));
      setUnreadCount(0);
      setToasts([]);
      pendingToastNotifications.current = [];
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark notifications as read.');
    }
  }

  async function clearAll() {
    setError('');
    setClearing(true);
    try {
      const response = await crmApiFetch('/notifications', { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotifications([]);
      setUnreadCount(0);
      setToasts([]);
      pendingToastNotifications.current = [];
      setConfirmClear(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not clear notifications.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="notification-root" ref={root}>
      <button className="icon-button notification-button" type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => { if (!open) setRefresh((value) => value + 1); setOpen((value) => !value); }}>
        <svg aria-hidden="true" className="icon" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg>
        {unreadCount > 0 && <span />}
      </button>
      {open && <section className="notification-popover" aria-label="Notifications">
        <div className="notification-popover-head"><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} unread` : 'You’re all caught up'}</span></div><div className="notification-popover-actions"><button type="button" onClick={() => void markAllRead()} disabled={!unreadCount}>Mark all read</button><button className="notification-clear-button" type="button" onClick={() => setConfirmClear(true)} disabled={!notifications.length || clearing}>Clear all</button></div></div>
        {confirmClear && <div className="notification-clear-confirm" role="group" aria-label="Confirm clearing notifications"><span>Clear all notifications?</span><button type="button" onClick={() => void clearAll()} disabled={clearing}>{clearing ? 'Clearing…' : 'Confirm clear'}</button><button type="button" onClick={() => setConfirmClear(false)} disabled={clearing}>Cancel</button></div>}
        {error && <p className="notification-error" role="alert">{error}<button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button></p>}
        <div className="notification-popover-list" aria-busy={loading}>
          {loading && <p className="notification-empty">Loading notifications...</p>}
          {!loading && !notifications.length && !error && <p className="notification-empty">No notifications yet.</p>}
          {!loading && notifications.map((item) => <button className={`notification-entry${item.readAt ? ' is-read' : ''}`} key={item.id} type="button" onClick={() => void markRead(item)} aria-label={`${item.readAt ? 'Read' : 'Mark read'}: ${item.title}`}>
            <span className="avatar avatar-green" aria-hidden="true">✓</span>
            <span className="notification-entry-copy"><span><strong>{item.title}</strong><br />{item.body}</span><small>{relativeTime(item.createdAt)}</small></span>
            {!item.readAt && <i aria-label="Unread" />}
          </button>)}
        </div>
        <div className="notification-popover-foot"><Link href={notifications.some((item) => item.type === 'member_join_request') ? '/team' : notifications.some((item) => item.taskId) ? '/tasks' : notifications.some((item) => item.type === 'platform_announcement') ? '/' : '/activities'} onClick={() => setOpen(false)}>{notifications.some((item) => item.type === 'member_join_request') ? 'Review team requests' : notifications.some((item) => item.taskId) ? 'View tasks' : notifications.some((item) => item.type === 'platform_announcement') ? 'Back to dashboard' : 'View activities'}</Link></div>
      </section>}
      {toasts.length > 0 && <div className="notification-toast-stack" aria-live="polite" aria-relevant="additions">
        {toasts.map((item) => <article className="notification-toast" key={item.id} role="status">
          <div className="notification-toast-heading"><span>New notification</span><button type="button" aria-label={`Dismiss notification: ${item.title}`} onClick={() => setToasts((current) => current.filter((toast) => toast.id !== item.id))}>×</button></div>
          <strong>{item.title}</strong>
          <p>{item.body}</p>
          <button className="notification-toast-open" type="button" onClick={() => {
            setOpen(true);
            setToasts((current) => current.filter((toast) => toast.id !== item.id));
          }}>Open notification center</button>
        </article>)}
      </div>}
    </div>
  );
}
