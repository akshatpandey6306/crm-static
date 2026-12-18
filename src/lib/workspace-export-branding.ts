import { crmApiFetch } from './api-client';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function getWorkspaceExportBranding() {
  const response = await crmApiFetch('/settings');
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    throw new Error(typeof error?.message === 'string' ? error.message : 'Could not load workspace branding.');
  }
  if (!isRecord(payload) || !isRecord(payload.data)) throw new Error('The workspace settings API returned an invalid response.');
  const workspaceName = payload.data.organizationName;
  const workspaceLogoData = payload.data.workspaceLogoData;
  if (typeof workspaceName !== 'string' || (workspaceLogoData !== null && typeof workspaceLogoData !== 'string')) {
    throw new Error('The workspace settings API returned invalid branding details.');
  }
  return { workspaceName, workspaceLogoData };
}
