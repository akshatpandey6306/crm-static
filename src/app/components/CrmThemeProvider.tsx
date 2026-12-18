'use client';

import { useLayoutEffect, type ReactNode } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import { isCrmTheme, type CrmTheme } from '../../lib/crm-theme';
import { readWorkspacePreference, writeWorkspacePreference } from '../../lib/workspace-preferences';

export default function CrmThemeProvider({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    let controller: AbortController | null = null;
    let loadedOrganizationId: string | null = null;
    let hasLoaded = false;
    const activeOrganizationId = () => {
      try {
        const saved = sessionStorage.getItem('myr.organization');
        const organization = saved ? JSON.parse(saved) as { id?: unknown } : null;
        return typeof organization?.id === 'string' ? organization.id : null;
      } catch {
        return null;
      }
    };
    const applySavedTheme = (shell: HTMLElement) => {
      const cached = readWorkspacePreference('crm-theme');
      shell.dataset.crmTheme = isCrmTheme(cached) ? cached : 'default';
    };
    const loadWorkspaceTheme = (force = false) => {
      const shell = document.querySelector<HTMLElement>('.app-shell');
      if (!shell) return;
      applySavedTheme(shell);
      const organizationId = activeOrganizationId();
      if (!force && hasLoaded && organizationId === loadedOrganizationId) return;
      controller?.abort();
      const activeController = new AbortController();
      controller = activeController;
      loadedOrganizationId = organizationId;
      hasLoaded = true;
      void crmApiFetch('/settings', { signal: activeController.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error('Could not load workspace appearance');
          const payload = await response.json() as { data?: { crmTheme?: unknown } };
          if (activeController.signal.aborted || activeOrganizationId() !== organizationId) return;
          const value = payload.data?.crmTheme;
          const theme: CrmTheme = typeof value === 'string' && isCrmTheme(value) ? value : 'default';
          writeWorkspacePreference('crm-theme', theme);
          const currentShell = document.querySelector<HTMLElement>('.app-shell');
          if (currentShell) currentShell.dataset.crmTheme = theme;
        })
        .catch((error: unknown) => {
          if (!(error instanceof Error && error.name === 'AbortError')) {
            const currentShell = document.querySelector<HTMLElement>('.app-shell');
            if (currentShell) applySavedTheme(currentShell);
          }
        });
    };
    let observedShell: HTMLElement | null = null;
    const observer = new MutationObserver(() => {
      const shell = document.querySelector<HTMLElement>('.app-shell');
      if (shell && shell !== observedShell) {
        observedShell = shell;
        loadWorkspaceTheme();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    loadWorkspaceTheme();
    const refreshForWorkspaceChange = () => loadWorkspaceTheme(true);
    const applyThemeChange = () => {
      const shell = document.querySelector<HTMLElement>('.app-shell');
      if (shell) applySavedTheme(shell);
    };
    window.addEventListener('myr:organization-changed', refreshForWorkspaceChange);
    window.addEventListener('myr:theme-changed', applyThemeChange);
    return () => {
      controller?.abort();
      observer.disconnect();
      window.removeEventListener('myr:organization-changed', refreshForWorkspaceChange);
      window.removeEventListener('myr:theme-changed', applyThemeChange);
    };
  }, []);

  return children;
}
