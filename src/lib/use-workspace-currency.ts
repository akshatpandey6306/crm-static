'use client';

import { useEffect, useState } from 'react';
import { crmApiFetch } from './api-client';
import { readWorkspacePreference } from './workspace-preferences';

const EVENT_NAME = 'myr:workspace-preference';
const LOCAL_DEMO_RATES_FROM_INR: Record<string, number> = {
  INR: 1,
  USD: 1 / 83.5,
  EUR: 1 / 90.5,
  GBP: 1 / 105.5,
  AED: 1 / 22.75,
  SGD: 1 / 62.5,
  JPY: 1 / 0.56,
  CAD: 1 / 61,
  AUD: 1 / 55,
};

function localDemoRate(currency: string) {
  return LOCAL_DEMO_RATES_FROM_INR[currency] ?? 1;
}

export function useWorkspaceCurrency() {
  const [currency, setCurrency] = useState('USD');

  useEffect(() => {
    let active = true;
    const stored = readWorkspacePreference('currency');
    if (stored && /^[A-Z]{3}$/.test(stored)) setCurrency(stored);

    const load = async () => {
      try {
        const response = await crmApiFetch('/settings');
        if (!response.ok) return;
        const payload = await response.json() as { data?: { currency?: string } };
        const next = payload.data?.currency;
        if (active && typeof next === 'string' && /^[A-Z]{3}$/.test(next)) setCurrency(next);
      } catch { /* Keep the cached workspace preference while offline. */ }
    };
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ preference?: string; value?: string }>).detail;
      if (detail?.preference === 'currency' && detail.value && /^[A-Z]{3}$/.test(detail.value)) setCurrency(detail.value);
    };
    window.addEventListener(EVENT_NAME, onChange);
    window.addEventListener('myr:organization-changed', load);
    void load();
    return () => {
      active = false;
      window.removeEventListener(EVENT_NAME, onChange);
      window.removeEventListener('myr:organization-changed', load);
    };
  }, []);

  return currency;
}

export function formatWorkspaceCurrency(value: string | number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

export async function convertFromInr(value: string | number, currency: string) {
  const amount = Number(value) || 0;
  return amount * localDemoRate(currency);
}

export function useWorkspaceExchangeRate(currency: string) {
  const [rate, setRate] = useState(1);
  useEffect(() => {
    setRate(localDemoRate(currency));
  }, [currency]);
  return rate;
}

export function formatConvertedWorkspaceCurrency(value: string | number, currency: string, rate: number) {
  return formatWorkspaceCurrency((Number(value) || 0) * rate, currency);
}
