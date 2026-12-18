'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import styles from './MetaLeadAdsSettings.module.css';

type WhatsAppIntegration = {
  id: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  connectedAt: string;
  lastLeadAt: string | null;
};

type SignupConfiguration = {
  platformConfigured: boolean;
  configured: boolean;
  appId: string | null;
  configurationId: string | null;
  graphVersion: string;
  integrations: WhatsAppIntegration[];
};

type SignupStart = {
  signupId: string;
  appId: string;
  configurationId: string;
  graphVersion: string;
  expiresAt: string;
};

type SignupResult = {
  wabaId: string;
  phoneNumberId: string;
  code: string;
};

type FacebookLoginResponse = { authResponse?: { code?: string } };
type FacebookSdk = {
  init: (options: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void;
  login: (callback: (response: FacebookLoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window { FB?: FacebookSdk }
}

let facebookSdkPromise: Promise<FacebookSdk> | null = null;
let initializedFacebookAppId = '';

function loadFacebookSdk(appId: string, version: string) {
  const initialize = () => {
    if (!window.FB) throw new Error('Meta signup could not be loaded. Refresh and try again.');
    if (initializedFacebookAppId !== appId) {
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      initializedFacebookAppId = appId;
    }
    return window.FB;
  };
  if (window.FB) return Promise.resolve(initialize());
  if (!facebookSdkPromise) {
    facebookSdkPromise = new Promise<FacebookSdk>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? '';
      script.onload = () => {
        try { resolve(initialize()); }
        catch (cause) { reject(cause); }
      };
      script.onerror = () => reject(new Error('Meta signup could not be loaded. Refresh and try again.'));
      document.head.appendChild(script);
    }).catch((cause: unknown) => {
      facebookSdkPromise = null;
      throw cause;
    });
  }
  return facebookSdkPromise.then(initialize);
}

function launchEmbeddedSignup(sdk: FacebookSdk, configurationId: string): Promise<SignupResult> {
  return new Promise((resolve, reject) => {
    let code = '';
    let assets: Omit<SignupResult, 'code'> | null = null;
    let settled = false;
    const timeout = window.setTimeout(() => finish(new Error('Meta signup timed out. Start the connection again.')), 180_000);
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
    };
    const finish = (error?: Error) => {
      if (settled) return;
      if (!error && (!code || !assets)) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve({ ...assets!, code });
    };
    const onMessage = (event: MessageEvent) => {
      let hostname = '';
      try { hostname = new URL(event.origin).hostname.toLowerCase(); }
      catch { return; }
      if (hostname !== 'facebook.com' && !hostname.endsWith('.facebook.com')) return;
      let payload: unknown;
      try { payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; }
      catch { return; }
      if (typeof payload !== 'object' || payload === null || !('type' in payload) || payload.type !== 'WA_EMBEDDED_SIGNUP') return;
      const message = payload as { event?: unknown; data?: unknown };
      if (message.event === 'CANCEL') return finish(new Error('WhatsApp signup was cancelled.'));
      if (message.event === 'ERROR') return finish(new Error('Meta could not complete WhatsApp signup. Check the Meta App configuration and try again.'));
      if (message.event !== 'FINISH' || typeof message.data !== 'object' || message.data === null) return;
      const data = message.data as Record<string, unknown>;
      const wabaId = typeof data.waba_id === 'string' ? data.waba_id : Array.isArray(data.waba_ids) && typeof data.waba_ids[0] === 'string' ? data.waba_ids[0] : '';
      const phoneNumberId = typeof data.phone_number_id === 'string' ? data.phone_number_id : '';
      if (!wabaId || !phoneNumberId) return finish(new Error('Meta did not return a WhatsApp account and phone number.'));
      assets = { wabaId, phoneNumberId };
      finish();
    };
    window.addEventListener('message', onMessage);
    sdk.login((response) => {
      code = response.authResponse?.code ?? '';
      if (!code) return finish(new Error('Meta authorization did not return a signup code.'));
      finish();
    }, {
      config_id: configurationId,
      response_type: 'code',
      override_default_response_type: true,
      extras: { setup: {} },
    });
  });
}

function errorMessage(payload: unknown) {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) return 'The WhatsApp connection request failed.';
  const error = payload.error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The WhatsApp connection request failed.';
}

export default function MetaWhatsAppSettings({ configuration, onRefresh }: {
  configuration: SignupConfiguration;
  onRefresh: () => void;
}) {
  const [signupReady, setSignupReady] = useState(false);
  const [signupStart, setSignupStart] = useState<SignupStart | null>(null);
  const [signup, setSignup] = useState<SignupResult | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const prepareSignup = useCallback(async () => {
    const response = await crmApiFetch('/settings/integrations/meta/whatsapp/signup/start', { method: 'POST' });
    const payload: unknown = await response.json();
    if (!response.ok) throw new Error(errorMessage(payload));
    const data = typeof payload === 'object' && payload !== null && 'data' in payload ? payload.data : null;
    if (typeof data !== 'object' || data === null || !('signupId' in data) || typeof data.signupId !== 'string' || !('expiresAt' in data) || typeof data.expiresAt !== 'string') {
      throw new Error('The WhatsApp signup session could not be prepared.');
    }
    setSignupStart(data as SignupStart);
  }, []);

  useEffect(() => {
    let active = true;
    setSignupReady(false);
    if (!configuration.configured || !configuration.appId || !configuration.configurationId) return;
    void loadFacebookSdk(configuration.appId, configuration.graphVersion)
      .then(async () => {
        if (!active) return;
        await prepareSignup();
        if (active) setSignupReady(true);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not prepare WhatsApp signup.');
      });
    return () => { active = false; };
  }, [configuration.appId, configuration.configurationId, configuration.configured, configuration.graphVersion, prepareSignup]);

  async function connectWhatsApp() {
    if (!signupStart || !window.FB || !configuration.configurationId || !signupReady) {
      setError('WhatsApp signup is still loading. Try again in a moment.');
      return;
    }
    setBusy('signup');
    setError('');
    setNotice('');
    const result = launchEmbeddedSignup(window.FB, configuration.configurationId);
    try {
      setSignup({ ...await result, signupId: signupStart.signupId } as SignupResult & { signupId: string });
      setPin('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not connect WhatsApp Business.');
      void prepareSignup().catch(() => undefined);
    } finally {
      setBusy('');
    }
  }

  async function finishWhatsAppSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signup || !('signupId' in signup)) return;
    setBusy('complete');
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch('/settings/integrations/meta/whatsapp/signup/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...signup, pin }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const name = typeof payload === 'object' && payload !== null && 'data' in payload && typeof payload.data === 'object' && payload.data !== null && 'verifiedName' in payload.data && typeof payload.data.verifiedName === 'string'
        ? payload.data.verifiedName
        : 'WhatsApp Business';
      setNotice(`${name} is connected. New inbound WhatsApp chats will create or update Leads.`);
      setSignup(null);
      setSignupStart(null);
      setPin('');
      onRefresh();
      void prepareSignup().catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not finish WhatsApp setup.');
    } finally {
      setBusy('');
    }
  }

  async function disconnect(integration: WhatsAppIntegration) {
    if (!window.confirm(`Disconnect ${integration.verifiedName || integration.displayPhoneNumber || 'this WhatsApp number'}? Existing leads will remain in the workspace.`)) return;
    setBusy(integration.id);
    setError('');
    try {
      const response = await crmApiFetch(`/settings/integrations/meta/whatsapp/${encodeURIComponent(integration.id)}`, { method: 'DELETE' });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice('WhatsApp Business was disconnected. Existing leads remain in the workspace.');
      onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not disconnect WhatsApp Business.');
    } finally {
      setBusy('');
    }
  }

  return <section className={styles.card} aria-labelledby="meta-whatsapp-heading">
    <div className={styles.cardHeader}>
      <div>
        <h2 id="meta-whatsapp-heading">WhatsApp Business lead capture</h2>
        <p>Connect a business number to capture inbound chats as Leads. Meta lead-form submissions, including WhatsApp ad placements, arrive through the Page connection above.</p>
      </div>
      <span className={styles.status}>{configuration.integrations.length ? `${configuration.integrations.length} connected` : 'Not connected'}</span>
    </div>
    {notice && <div className={styles.notice} role="status">{notice}</div>}
    {error && <div className={styles.error} role="alert">{error}</div>}
    {!configuration.platformConfigured && <div className={styles.empty}>Configure the shared Meta App and webhook before connecting WhatsApp Business.</div>}
    {configuration.platformConfigured && !configuration.configured && <div className={styles.empty}>The platform administrator must add the WhatsApp Embedded Signup configuration ID after enabling WhatsApp Cloud API and approving the required Meta permissions.</div>}
    {configuration.integrations.length > 0 && <ul className={styles.pageList}>
      {configuration.integrations.map((integration) => <li className={styles.pageItem} key={integration.id}>
        <div><strong>{integration.verifiedName || 'WhatsApp Business'}</strong><p>{integration.displayPhoneNumber || `Phone ID ${integration.phoneNumberId}`} · {integration.lastLeadAt ? `Last lead ${new Date(integration.lastLeadAt).toLocaleString()}` : 'Waiting for first inbound chat'}</p></div>
        <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => void disconnect(integration)}>{busy === integration.id ? 'Disconnecting…' : 'Disconnect'}</button>
      </li>)}
    </ul>}
    {signup && <form className={styles.pinForm} onSubmit={(event) => void finishWhatsAppSignup(event)}>
      <p>Enter the six-digit WhatsApp phone registration PIN requested during onboarding. Keep it safe for future number management.</p>
      <label className={styles.pinField}>Phone registration PIN<input aria-label="WhatsApp phone registration PIN" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
      <button type="submit" className="button button-primary" disabled={Boolean(busy) || pin.length !== 6}>{busy === 'complete' ? 'Registering number…' : 'Finish WhatsApp setup'}</button>
    </form>}
    {configuration.configured && configuration.configurationId && !signup && <button type="button" className="button button-primary" disabled={!signupReady || Boolean(busy)} onClick={() => void connectWhatsApp()}>{busy === 'signup' ? 'Waiting for Meta…' : signupReady ? 'Connect WhatsApp Business' : 'Preparing Meta signup…'}</button>}
  </section>;
}
