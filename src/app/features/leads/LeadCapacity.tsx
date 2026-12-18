'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import styles from './LeadCapacity.module.css';

export type LeadCapacity = {
  used: number;
  limit: number | null;
  remaining: number | null;
  planCode: string | null;
  canManageCleanup: boolean;
};

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Could not load lead capacity.';
  const result = payload as { error?: { message?: unknown }; message?: unknown };
  const message = result.error?.message ?? result.message;
  return typeof message === 'string' ? message : 'Could not load lead capacity.';
}

function isLeadCapacity(value: unknown): value is LeadCapacity {
  if (!value || typeof value !== 'object') return false;
  const capacity = value as Record<string, unknown>;
  return typeof capacity.used === 'number' &&
    (capacity.limit === null || typeof capacity.limit === 'number') &&
    (capacity.remaining === null || typeof capacity.remaining === 'number') &&
    (capacity.planCode === null || typeof capacity.planCode === 'string') &&
    typeof capacity.canManageCleanup === 'boolean';
}

export function useLeadCapacity(refreshKey = 0) {
  const [capacity, setCapacity] = useState<LeadCapacity | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const response = await crmApiFetch('/leads/capacity');
      const payload = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (!isLeadCapacity(payload?.data)) {
        throw new Error('The API returned an invalid lead capacity.');
      }
      setCapacity(payload.data);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load lead capacity.');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshKey]);

  return { capacity, error, refresh };
}

export function LeadCapacityMeter({ capacity, error }: { capacity: LeadCapacity | null; error: string }) {
  if (error) return <p className={styles.error} role="alert">{error}</p>;
  if (!capacity) return <p className={styles.loading} role="status">Loading lead capacity…</p>;

  const upgradeAvailable = capacity.planCode?.toLowerCase() === 'growth' &&
    capacity.canManageCleanup &&
    capacity.limit !== null &&
    capacity.limit < 500_000;

  return (
    <section className={styles.root} aria-label="Lead capacity">
      <div className={styles.summary}>
        <div>
          <strong>Active lead capacity</strong>
          <p>
            {capacity.limit === null
              ? `${capacity.used.toLocaleString('en-IN')} active leads · Unlimited`
              : `${capacity.used.toLocaleString('en-IN')} of ${capacity.limit.toLocaleString('en-IN')} active leads`}
          </p>
        </div>
        {capacity.remaining !== null && <span className={styles.remaining}>
          {capacity.remaining.toLocaleString('en-IN')} remaining
        </span>}
      </div>
      {capacity.limit !== null && <progress
        className={styles.progress}
        aria-label="Lead capacity used"
        max={capacity.limit}
        value={Math.min(capacity.used, capacity.limit)}
      />}
      {upgradeAvailable && <Link className={styles.upgrade} href="/subscription">
        Upgrade to Business · 500,000 leads
      </Link>}
    </section>
  );
}
