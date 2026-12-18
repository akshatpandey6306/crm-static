'use client';

import { useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import InfoPopover from '../../components/InfoPopover';
import styles from './SettingsManager.module.css';

type Preferences = {
  emailEnabled: boolean;
  pushEnabled: boolean;
  activities: boolean;
  contracts: boolean;
  automation: boolean;
  security: boolean;
  billing: boolean;
};

const defaults: Preferences = {
  emailEnabled: false,
  pushEnabled: false,
  activities: true,
  contracts: true,
  automation: true,
  security: true,
  billing: true,
};

const categories: Array<{ key: keyof Pick<Preferences, 'activities' | 'contracts' | 'automation' | 'security' | 'billing'>; label: string }> = [
  { key: 'activities', label: 'Activity and task notifications' },
  { key: 'contracts', label: 'Contract renewal reminders' },
  { key: 'automation', label: 'Automation run notifications' },
  { key: 'security', label: 'Security and team request notifications' },
  { key: 'billing', label: 'Billing notifications' },
];
const categoryKeys = categories.map(({ key }) => key);

function isPreferences(value: unknown): value is Preferences {
  if (typeof value !== 'object' || value === null) return false;
  return Object.keys(defaults).every((key) => typeof (value as Record<string, unknown>)[key] === 'boolean');
}

function errorMessage(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return 'Could not save notification preferences.';
  const error = (payload as { error?: { message?: unknown } }).error;
  return typeof error?.message === 'string' ? error.message : 'Could not save notification preferences.';
}

function applicationServerKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const decoded = atob(padded);
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

export default function NotificationPreferencesCard() {
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [saved, setSaved] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfigured, setPushConfigured] = useState<boolean | null>(null);
  const [pushPublicKey, setPushPublicKey] = useState('');
  const [hasPushSubscription, setHasPushSubscription] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState('');
  const [pushNotice, setPushNotice] = useState('');

  useEffect(() => {
    const changeWorkspace = () => setRefresh((current) => current + 1);
    window.addEventListener('myr:organization-changed', changeWorkspace);
    return () => window.removeEventListener('myr:organization-changed', changeWorkspace);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoaded(false);
    setError('');
    void crmApiFetch('/notifications/preferences', { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        const value = typeof payload === 'object' && payload !== null ? (payload as { data?: unknown }).data : undefined;
        if (!isPreferences(value)) throw new Error('The notification preferences API returned an invalid response.');
        setPreferences(value);
        setSaved(value);
        setLoaded(true);
      })
      .catch((cause) => {
        if (active && !(cause instanceof Error && cause.name === 'AbortError')) {
          setError(cause instanceof Error ? cause.message : 'Could not load notification preferences.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [refresh]);

  useEffect(() => {
    const supported = typeof window !== 'undefined'
      && 'Notification' in window
      && 'serviceWorker' in navigator
      && 'PushManager' in window;
    setPushSupported(supported);
    if (!supported) {
      setPushConfigured(false);
      return;
    }

    let active = true;
    setPushPermission(Notification.permission);
    void crmApiFetch('/notifications/preferences/push-config')
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        const data = typeof payload === 'object' && payload !== null
          ? (payload as { data?: { configured?: unknown; publicKey?: unknown } }).data
          : undefined;
        if (!data || typeof data.configured !== 'boolean'
          || (data.configured && typeof data.publicKey !== 'string')) {
          throw new Error('The Web Push configuration API returned an invalid response.');
        }
        if (!active) return;
        setPushConfigured(data.configured);
        setPushPublicKey(typeof data.publicKey === 'string' ? data.publicKey : '');
        if (data.configured) {
          const registration = await navigator.serviceWorker.getRegistration();
          const subscription = await registration?.pushManager.getSubscription();
          if (active) setHasPushSubscription(Boolean(subscription));
        }
      })
      .catch((cause) => {
        if (active) {
          setPushConfigured(false);
          setPushError(cause instanceof Error ? cause.message : 'Could not check browser push configuration.');
        }
      });
    return () => { active = false; };
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch('/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preferences),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const value = typeof payload === 'object' && payload !== null ? (payload as { data?: unknown }).data : undefined;
      if (!isPreferences(value)) throw new Error('The notification preferences API returned an invalid response.');
      setPreferences(value);
      setSaved(value);
      setNotice('Notification preferences saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save notification preferences.');
    } finally {
      setSaving(false);
    }
  }

  async function enablePush() {
    setPushBusy(true);
    setPushError('');
    setPushNotice('');
    try {
      if (!pushSupported || !pushConfigured || !pushPublicKey) {
        throw new Error('Browser push notifications are not configured for this workspace.');
      }
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
      setPushPermission(permission);
      if (permission !== 'granted') {
        throw new Error(permission === 'denied'
          ? 'Notifications are blocked for this site. Allow them in your browser settings, then try again.'
          : 'Notification permission was not granted.');
      }

      const registration = await navigator.serviceWorker.register('/service-worker.js');
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(pushPublicKey),
        });
      }
      const subscriptionData = subscription.toJSON();
      if (!subscriptionData.endpoint || !subscriptionData.keys?.p256dh || !subscriptionData.keys.auth) {
        throw new Error('The browser returned an incomplete push subscription.');
      }
      const subscriptionResponse = await crmApiFetch('/notifications/preferences/push-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscriptionData),
      });
      const subscriptionPayload: unknown = await subscriptionResponse.json();
      if (!subscriptionResponse.ok) throw new Error(errorMessage(subscriptionPayload));
      setHasPushSubscription(true);

      const response = await crmApiFetch('/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pushEnabled: true }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const value = typeof payload === 'object' && payload !== null
        ? (payload as { data?: unknown }).data
        : undefined;
      if (!isPreferences(value)) throw new Error('The notification preferences API returned an invalid response.');
      setPreferences(value);
      setSaved(value);
      setHasPushSubscription(true);
      setPushNotice('Desktop push notifications are enabled for this workspace.');
    } catch (cause) {
      setPushError(cause instanceof Error ? cause.message : 'Could not enable desktop push notifications.');
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    setPushError('');
    setPushNotice('');
    try {
      const response = await crmApiFetch('/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pushEnabled: false }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const value = typeof payload === 'object' && payload !== null
        ? (payload as { data?: unknown }).data
        : undefined;
      if (!isPreferences(value)) throw new Error('The notification preferences API returned an invalid response.');
      setPreferences(value);
      setSaved(value);

      setPushNotice('Desktop push notifications are disabled for this workspace.');
    } catch (cause) {
      setPushError(cause instanceof Error ? cause.message : 'Could not disable desktop push notifications.');
    } finally {
      setPushBusy(false);
    }
  }

  const dirty = JSON.stringify(preferences) !== JSON.stringify(saved);
  const allNotificationsEnabled = preferences.emailEnabled && categoryKeys.every((key) => preferences[key]);

  return (
    <form className={styles.notificationPreferences} onSubmit={(event) => void save(event)} aria-busy={loading || saving}>
      <div className={styles.appearanceHeading}>
        <div className={styles.appearanceTitle}>
          <h2 id="notification-preferences-heading">Notification preferences</h2>
          <InfoPopover title="Notification preferences">
            Email and push choices control delivery channels. In-app notifications stay available in the notification center. Email alerts use this workspace’s configured SMTP settings.
          </InfoPopover>
        </div>
      </div>
      <label className={styles.notificationPreference}>
        <input
          type="checkbox"
          checked={allNotificationsEnabled}
          onChange={(event) => setPreferences((current) => ({
            ...current,
            emailEnabled: event.target.checked,
            ...Object.fromEntries(categoryKeys.map((key) => [key, event.target.checked])),
          }))}
          disabled={loading || saving || !loaded}
        />
        <span><strong>Allow all notifications</strong><small>Enable email notifications for every category.</small></span>
      </label>
      <label className={styles.notificationPreference}>
        <input
          type="checkbox"
          checked={preferences.emailEnabled}
          onChange={(event) => setPreferences((current) => ({ ...current, emailEnabled: event.target.checked }))}
          disabled={loading || saving || !loaded}
        />
        <span><strong>Email notifications</strong><small>Opt in to email copies of selected workspace notifications.</small></span>
      </label>
      <div className={styles.pushPreference}>
        <div><strong>Desktop push notifications</strong><small>Show operating-system alerts when the CRM tab is in the background or closed.</small></div>
        <div className={styles.pushPreferenceActions}>
          {(!preferences.pushEnabled || !hasPushSubscription) && <button className="button button-secondary" type="button" onClick={() => void enablePush()} disabled={pushBusy || loading || !pushSupported || pushConfigured !== true || pushPermission === 'denied'}>{pushBusy ? 'Enabling…' : hasPushSubscription ? 'Enable desktop push' : 'Enable on this browser'}</button>}
          {preferences.pushEnabled && <button className="button button-secondary" type="button" onClick={() => void disablePush()} disabled={pushBusy}>{pushBusy ? 'Updating…' : 'Turn off for this workspace'}</button>}
        </div>
      </div>
      {!pushSupported && <p className={styles.notificationHelp}>This browser does not support Web Push notifications.</p>}
      {pushSupported && pushConfigured === false && <p className={styles.notificationHelp}>Push is unavailable because the API server is missing Web Push credentials. Configure WEB_PUSH_PUBLIC_KEY, WEB_PUSH_PRIVATE_KEY, WEB_PUSH_SUBJECT, and PUSH_SUBSCRIPTION_ENCRYPTION_KEY on the API server, restart it, then enable push here.</p>}
      {pushSupported && pushConfigured === true && pushPermission === 'denied' && <p className={styles.notificationHelp}>Notifications are blocked in this browser. Allow them in site settings before enabling push.</p>}
      {pushSupported && pushConfigured === true && pushPermission !== 'denied' && <p className={styles.notificationHelp}>{hasPushSubscription ? 'This browser is subscribed to receive push alerts.' : 'Your browser will ask permission before it subscribes to push alerts.'} Push requires the browser to allow notifications and may require the site to be installed on some mobile platforms.</p>}
      {pushError && <p className={styles.themeError} role="alert">{pushError}</p>}
      {pushNotice && <p className="module-notice" role="status">{pushNotice}</p>}
      <fieldset className={styles.notificationCategories} disabled={loading || saving || !loaded}>
        <legend>Email and push categories</legend>
        {categories.map(({ key, label }) => (
          <label className={styles.notificationPreference} key={key}>
            <input
              type="checkbox"
              checked={preferences[key]}
              onChange={(event) => setPreferences((current) => ({ ...current, [key]: event.target.checked }))}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <p className={styles.notificationHelp}>Email preferences apply only to future notifications. In-app notifications stay available in the notification center.</p>
      {error && <p className={styles.themeError} role="alert">{error}</p>}
      {error && !loaded && <button className="button button-secondary" type="button" onClick={() => setRefresh((current) => current + 1)}>Retry</button>}
      {notice && <p className="module-notice" role="status">{notice}</p>}
      <footer className={styles.formFooter}>
        <span>{dirty ? 'You have changes to save.' : 'Your preferences are up to date.'}</span>
        <button className="button button-primary" type="submit" disabled={loading || saving || !loaded || !dirty}>
          {saving ? 'Saving…' : 'Save notification preferences'}
        </button>
      </footer>
    </form>
  );
}
