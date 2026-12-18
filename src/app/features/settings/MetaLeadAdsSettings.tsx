'use client';

import { useCallback, useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import MetaWhatsAppSettings from './MetaWhatsAppSettings';
import styles from './MetaLeadAdsSettings.module.css';

type ConnectedPage = {
  id: string;
  pageId: string;
  pageName: string;
  connectedAt: string;
  lastLeadAt: string | null;
};

type PendingPage = {
  id: string;
  pageId: string;
  pageName: string;
  expiresAt: string;
};

type WhatsAppIntegration = {
  id: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  connectedAt: string;
  lastLeadAt: string | null;
};

type MetaStatus = {
  configured: boolean;
  webhookUrl: string | null;
  whatsappConfigured: boolean;
  whatsappAppId: string | null;
  whatsappConfigurationId: string | null;
  whatsappGraphVersion: string | null;
  whatsappIntegrations: WhatsAppIntegration[];
  pages: ConnectedPage[];
  pendingPages: PendingPage[];
};

function errorMessage(payload: unknown) {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) return 'The Meta connector request failed.';
  const error = payload.error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The Meta connector request failed.';
}

function isMetaStatus(value: unknown): value is MetaStatus {
  if (typeof value !== 'object' || value === null || !('configured' in value) || typeof value.configured !== 'boolean' || !('pages' in value) || !Array.isArray(value.pages) || !('pendingPages' in value) || !Array.isArray(value.pendingPages) || !('whatsappConfigured' in value) || typeof value.whatsappConfigured !== 'boolean' || !('whatsappIntegrations' in value) || !Array.isArray(value.whatsappIntegrations)) return false;
  return value.pages.every((page) => typeof page === 'object' && page !== null && 'id' in page && typeof page.id === 'string' && 'pageId' in page && typeof page.pageId === 'string' && 'pageName' in page && typeof page.pageName === 'string' && 'connectedAt' in page && typeof page.connectedAt === 'string' && 'lastLeadAt' in page && (page.lastLeadAt === null || typeof page.lastLeadAt === 'string')) &&
    value.pendingPages.every((page) => typeof page === 'object' && page !== null && 'id' in page && typeof page.id === 'string' && 'pageId' in page && typeof page.pageId === 'string' && 'pageName' in page && typeof page.pageName === 'string' && 'expiresAt' in page && typeof page.expiresAt === 'string') &&
    'webhookUrl' in value && (value.webhookUrl === null || typeof value.webhookUrl === 'string');
}

export default function MetaLeadAdsSettings() {
  const [status, setStatus] = useState<MetaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const response = await crmApiFetch('/settings/integrations/meta', { signal });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const data = typeof payload === 'object' && payload !== null && 'data' in payload ? payload.data : null;
      if (!isMetaStatus(data)) throw new Error('The Meta connector returned an invalid response.');
      setStatus(data);
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return;
      setError(cause instanceof Error ? cause.message : 'Could not load Meta connector settings.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, refresh]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const result = query.get('meta');
    const messages: Record<string, string> = {
      connected: 'Meta is connected. New leads from your Page will sync to this workspace.',
      select: 'Meta authorization succeeded. Choose the Page that should send leads to this workspace.',
      denied: 'Meta authorization was cancelled. No Page was connected.',
      failed: 'Meta authorization could not be completed. Start the connection again.',
    };
    if (result && messages[result]) {
      setNotice(messages[result]);
      query.delete('meta');
      const search = query.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
    }
  }, []);

  async function connectMeta() {
    setBusy('oauth');
    setError('');
    try {
      const response = await crmApiFetch('/settings/integrations/meta/oauth/start', { method: 'POST' });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const redirectUrl = typeof payload === 'object' && payload !== null && 'data' in payload &&
        typeof payload.data === 'object' && payload.data !== null && 'redirectUrl' in payload.data &&
        typeof payload.data.redirectUrl === 'string' ? payload.data.redirectUrl : '';
      const target = new URL(redirectUrl);
      if (target.protocol !== 'https:' || target.hostname !== 'www.facebook.com' || target.pathname.split('/').pop() !== 'oauth') {
        throw new Error('The Meta authorization URL was invalid.');
      }
      window.location.assign(target.toString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start Meta authorization.');
      setBusy('');
    }
  }

  async function connectPage(page: PendingPage) {
    setBusy(page.id);
    setError('');
    try {
      const response = await crmApiFetch(`/settings/integrations/meta/pages/${encodeURIComponent(page.id)}/connect`, { method: 'POST' });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`${page.pageName} is connected. New Meta Lead Ads submissions will appear in Leads.`);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not connect ${page.pageName}.`);
    } finally {
      setBusy('');
    }
  }

  async function disconnectPage(page: ConnectedPage) {
    if (!window.confirm(`Disconnect ${page.pageName}? New Meta leads will stop syncing.`)) return;
    setBusy(page.id);
    setError('');
    try {
      const response = await crmApiFetch(`/settings/integrations/meta/pages/${encodeURIComponent(page.id)}`, { method: 'DELETE' });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`${page.pageName} was disconnected.`);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not disconnect ${page.pageName}.`);
    } finally {
      setBusy('');
    }
  }

  return <section className={styles.page}>
    <header className={styles.heading}>
      <p className="date-label">WORKSPACE / SETTINGS / INTEGRATIONS</p>
      <h2>Meta Lead Ads</h2>
      <p>Each workspace owner or admin can authorize their Facebook account and choose which Page shares lead-form submissions with this workspace.</p>
    </header>
    {notice && <div className={styles.notice} role="status">{notice}</div>}
    {error && <div className={styles.error} role="alert">{error}</div>}
    {loading && <p role="status">Loading Meta connector…</p>}
    {!loading && status && <>
      <section className={styles.card} aria-labelledby="meta-connection-heading">
        <div className={styles.cardHeader}>
          <div>
            <h2 id="meta-connection-heading">Page connections</h2>
            <p>OAuth keeps Page access tokens encrypted on the server. Tokens are never shown in this workspace.</p>
          </div>
          <span className={styles.status}>{status.pages.length ? `${status.pages.length} connected` : 'Not connected'}</span>
        </div>
        {!status.configured && <div className={styles.error} role="status">The CRM Meta app is not configured yet. Its operator must configure the shared app once. After setup, click Connect Meta, authorize your account, and choose the Page to sync.</div>}
        {status.pages.length === 0 && <div className={styles.empty}>No Meta Pages are connected to this workspace.</div>}
        {status.pages.length > 0 && <ul className={styles.pageList}>
          {status.pages.map((page) => <li className={styles.pageItem} key={page.id}>
            <div>
              <strong>{page.pageName}</strong>
              <p>Page ID {page.pageId} · {page.lastLeadAt ? `Last lead ${new Date(page.lastLeadAt).toLocaleString()}` : `Connected ${new Date(page.connectedAt).toLocaleDateString()}; waiting for the first lead`}</p>
            </div>
            <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => void disconnectPage(page)}>{busy === page.id ? 'Disconnecting…' : 'Disconnect'}</button>
          </li>)}
        </ul>}
        <button type="button" className="button button-primary" disabled={!status.configured || Boolean(busy)} onClick={() => void connectMeta()}>{busy === 'oauth' ? 'Connecting to Meta…' : status.pages.length ? 'Connect another Page' : 'Connect Meta'}</button>
      </section>
      {status.pendingPages.length > 0 && <section className={styles.card} aria-labelledby="meta-select-page-heading">
        <div>
          <h2 id="meta-select-page-heading">Choose a Page</h2>
          <p>Page selections expire after 15 minutes. Only choose a Page that this workspace is authorized to receive leads from.</p>
        </div>
        <ul className={styles.pageList}>
          {status.pendingPages.map((page) => <li className={styles.pageItem} key={page.id}>
            <div><strong>{page.pageName}</strong><p>Page ID {page.pageId}</p></div>
            <button type="button" className="button button-primary" disabled={Boolean(busy)} onClick={() => void connectPage(page)}>{busy === page.id ? 'Subscribing…' : 'Connect Page'}</button>
          </li>)}
        </ul>
      </section>}
      <section className={styles.card} aria-labelledby="meta-webhook-heading">
        <div>
          <h2 id="meta-webhook-heading">Webhook setup</h2>
          <p>The platform webhook receives lead notifications for connected Pages and is configured once for the CRM. Workspace admins authorize their own Pages through OAuth and do not configure individual webhooks. Meta requires a publicly reachable HTTPS URL; localhost is not reachable by Meta.</p>
        </div>
        {status.webhookUrl ? <code className={styles.webhookUrl}>{status.webhookUrl}</code> : <div className={styles.empty}>The webhook URL will appear after the CRM operator configures Meta.</div>}
        <p>Required Meta permissions include lead retrieval and Page access. Meta may require app review and advanced access before workspace Pages can be connected.</p>
      </section>
      <MetaWhatsAppSettings configuration={{
        platformConfigured: status.configured,
        configured: status.whatsappConfigured,
        appId: status.whatsappAppId,
        configurationId: status.whatsappConfigurationId,
        graphVersion: status.whatsappGraphVersion ?? 'v27.0',
        integrations: status.whatsappIntegrations,
      }} onRefresh={() => setRefresh((value) => value + 1)} />
    </>}
  </section>;
}
