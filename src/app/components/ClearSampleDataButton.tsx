'use client';

import { useEffect, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';

async function responseError(response: Response, fallback: string) {
  try {
    const payload: unknown = await response.json();
    if (payload && typeof payload === 'object') {
      const result = payload as { error?: { message?: unknown }; message?: unknown };
      const message = result.error?.message ?? result.message;
      if (typeof message === 'string' && message.trim()) return message;
    }
  } catch {
    return `${fallback} (HTTP ${response.status}).`;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

export default function ClearSampleDataButton() {
  const [visible, setVisible] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [samplesLoaded, setSamplesLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let requestSequence = 0;
    let disposed = false;
    const checkSampleData = () => {
      const sequence = ++requestSequence;
      const isCurrentRequest = () => !disposed && sequence === requestSequence;
      setVisible(false);
      void (async () => {
        try {
          const userResponse = await crmApiFetch('/auth/me');
          if (!isCurrentRequest() || !userResponse.ok) return;
          const userPayload: unknown = await userResponse.json();
          if (!isCurrentRequest()) return;
          if (!userPayload || typeof userPayload !== 'object' || !('organizations' in userPayload) || !Array.isArray(userPayload.organizations)) return;
          let selectedId = '';
          try {
            const stored = sessionStorage.getItem('myr.organization');
            const selected = stored ? JSON.parse(stored) as { id?: unknown } : null;
            if (selected && typeof selected.id === 'string') selectedId = selected.id;
          } catch { /* Ignore invalid cached workspace data. */ }
          const organizations = userPayload.organizations as { id?: unknown; role?: unknown }[];
          const selectedOrganization = organizations.find((organization) => organization.id === selectedId) ?? organizations[0];
          if (selectedOrganization?.role !== 'owner' && selectedOrganization?.role !== 'admin') return;

          // Keep the admin control available even if the sample-status endpoint
          // is temporarily unavailable. The clear endpoint is independently
          // protected and only removes records tagged as demo data.
          setVisible(true);

          const statusResponse = await crmApiFetch('/demo-data/status');
          if (!isCurrentRequest() || !statusResponse.ok) return;
          const statusPayload: unknown = await statusResponse.json();
          if (!isCurrentRequest()) return;
          if (!statusPayload || typeof statusPayload !== 'object' || !('data' in statusPayload)) return;
          const data = (statusPayload as { data?: unknown }).data;
          if (data && typeof data === 'object' && 'loaded' in data && isCurrentRequest()) {
            if ('cleared' in data && data.cleared === true) {
              setVisible(false);
              return;
            }
            setVisible(true);
            setSamplesLoaded(data.loaded === true);
            if (data.loaded === true) window.dispatchEvent(new Event('myr:demo-data-changed'));
          }
        } catch {
          // The control remains visible to workspace administrators if status fails.
        }
      })();
    };
    checkSampleData();
    window.addEventListener('myr:organization-changed', checkSampleData);
    return () => {
      window.removeEventListener('myr:organization-changed', checkSampleData);
      disposed = true;
      requestSequence += 1;
    };
  }, []);

  async function clearSampleData() {
    if (!window.confirm('Clear the example data from this workspace? Your real CRM records will not be changed.')) return;
    setClearing(true);
    setError('');
    try {
      const response = await crmApiFetch('/demo-data/clear', { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response, 'Could not clear sample data'));
      setSamplesLoaded(false);
      setVisible(false);
      window.dispatchEvent(new Event('myr:demo-data-changed'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not clear sample data. Please try again.');
    } finally {
      setClearing(false);
    }
  }

  async function loadSampleData() {
    setLoadingSamples(true);
    setError('');
    try {
      const response = await crmApiFetch('/demo-data/load', { method: 'POST' });
      if (!response.ok) throw new Error(await responseError(response, 'Could not load sample data'));
      setSamplesLoaded(true);
      window.dispatchEvent(new Event('myr:demo-data-changed'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load sample data. Please try again.');
    } finally {
      setLoadingSamples(false);
    }
  }

  if (!visible) return null;

  return <>{samplesLoaded
    ? <button className="clear-sample-data-button" type="button" onClick={() => void clearSampleData()} disabled={clearing}>{clearing ? 'Clearing sample data…' : 'Clear sample data'}</button>
    : <button className="clear-sample-data-button" type="button" onClick={() => void loadSampleData()} disabled={loadingSamples}>{loadingSamples ? 'Loading sample data…' : 'Load sample data'}</button>}
    {error && <span className="clear-sample-data-error" role="alert">{error}</span>}
  </>;
}
