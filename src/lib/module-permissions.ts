import { crmApiFetch } from './api-client';

const availableModules = new Set([
  'leads',
  'contacts',
  'companies',
  'vendors',
  'billing-invoicing',
  'deals',
  'contracts',
  'sales-targets',
  'activities',
  'tasks',
  'team',
  'automation',
  'email',
  'reports',
  'audit-logs',
  'settings',
  'subscription',
]);

export const workspaceModuleAccessChannel = 'myr:workspace-module-access';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type WorkspaceAccess = {
  enabledModules: string[];
  enabledFeatures: string[];
};

export async function fetchWorkspaceAccess(signal?: AbortSignal): Promise<WorkspaceAccess> {
  const response = await crmApiFetch('/organizations/modules', signal ? { signal } : {});
  const payload: unknown = await response.json();
  if (!response.ok) {
    const apiError = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
    throw new Error(typeof apiError.message === 'string' ? apiError.message : 'Could not load workspace module access.');
  }
  const data = isRecord(payload) ? payload.data : null;
  if (!isRecord(data) || !Array.isArray(data.enabledModules) ||
      data.enabledModules.some((module) => typeof module !== 'string' || !availableModules.has(module)) ||
      !Array.isArray(data.enabledFeatures) || data.enabledFeatures.some((feature) => typeof feature !== 'string')) {
    throw new Error('The workspace access API returned an invalid response.');
  }
  return { enabledModules: data.enabledModules, enabledFeatures: data.enabledFeatures };
}

export async function fetchEnabledModules(signal?: AbortSignal): Promise<string[]> {
  return (await fetchWorkspaceAccess(signal)).enabledModules;
}

export function invalidateWorkspaceModuleAccessCache() {
  // Permission loads are server-authoritative and intentionally not cached.
}

export function notifyWorkspaceModuleAccessChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('myr:workspace-refresh'));
  window.dispatchEvent(new Event(workspaceModuleAccessChannel));
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(workspaceModuleAccessChannel);
  channel.postMessage({ type: 'refresh' });
  channel.close();
}
