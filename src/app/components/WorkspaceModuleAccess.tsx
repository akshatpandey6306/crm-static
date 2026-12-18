'use client';

import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { crmNavigation } from '../../lib/crm-navigation';
import { fetchWorkspaceAccess, workspaceModuleAccessChannel } from '../../lib/module-permissions';

const WorkspaceModuleAccessContext = createContext<string[] | null>(null);
const WorkspaceFeatureAccessContext = createContext<string[] | null>(null);
const WorkspaceModuleAccessErrorContext = createContext(false);
const RetryWorkspaceModuleAccessContext = createContext<() => void>(() => undefined);

function activeOrganizationId() {
  try {
    const saved = sessionStorage.getItem('myr.organization');
    const organization = saved ? JSON.parse(saved) as { id?: unknown } : null;
    return typeof organization?.id === 'string' && organization.id ? organization.id : null;
  } catch { return null; }
}

export function WorkspaceModuleAccessProvider({ children }: { children: ReactNode }) {
  const [enabledModules, setEnabledModules] = useState<string[] | null>(null);
  const [enabledFeatures, setEnabledFeatures] = useState<string[] | null>(null);
  const [hasAccessError, setHasAccessError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const pathname = usePathname();
  const moduleRoot = pathname?.split('/')[1];
  const requiresModule = Boolean(moduleRoot && crmNavigation.some(({ href }) => href === `/${moduleRoot}`));
  const isPublicAuthRoute = [
    '/sign-in', '/sign-up', '/forgot-password', '/reset-password',
    '/verify-email', '/activate-account', '/join-workspace', '/control-panel',
  ].some((route) => pathname === route || pathname.startsWith(`${route}/`));

  useEffect(() => {
    if (isPublicAuthRoute) {
      setEnabledModules(null);
      setEnabledFeatures(null);
      setHasAccessError(false);
      return;
    }
    let controller = new AbortController();
    const load = (clearCurrentAccess = false) => {
      controller.abort();
      const requestController = new AbortController();
      controller = requestController;
      const organizationId = activeOrganizationId();
      if (!organizationId) {
        setEnabledModules([]);
        setEnabledFeatures([]);
        setHasAccessError(false);
        return;
      }
      if (clearCurrentAccess) {
        setEnabledModules(null);
        setEnabledFeatures(null);
      }
      setHasAccessError(false);
      void fetchWorkspaceAccess(requestController.signal)
        .then((access) => {
          if (requestController.signal.aborted) return;
          if (activeOrganizationId() !== organizationId) {
            load(true);
            return;
          }
          setEnabledModules(access.enabledModules);
          setEnabledFeatures(access.enabledFeatures);
        })
        .catch(() => {
          if (!requestController.signal.aborted && activeOrganizationId() === organizationId) {
            setEnabledModules(null);
            setEnabledFeatures(null);
            setHasAccessError(true);
          }
        });
    };
    const refresh = () => {
      if (document.visibilityState === 'visible') load();
    };
    const refreshForWorkspaceChange = () => load(true);
    const refreshAssignments = () => load();
    const refreshForMemberStorage = (event: StorageEvent) => {
      if (event.key === `myr.demo.${activeOrganizationId()}.members` || event.key === null) load();
    };
    const refreshFromOtherTab = (event: MessageEvent<unknown>) => {
      if (typeof event.data === 'object' && event.data !== null && 'type' in event.data && event.data.type === 'refresh') load();
    };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(workspaceModuleAccessChannel);
    channel?.addEventListener('message', refreshFromOtherTab);
    load(true);
    window.addEventListener('myr:organization-changed', refreshForWorkspaceChange);
    window.addEventListener(workspaceModuleAccessChannel, refreshAssignments);
    window.addEventListener('storage', refreshForMemberStorage);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      channel?.removeEventListener('message', refreshFromOtherTab);
      channel?.close();
      window.removeEventListener('myr:organization-changed', refreshForWorkspaceChange);
      window.removeEventListener(workspaceModuleAccessChannel, refreshAssignments);
      window.removeEventListener('storage', refreshForMemberStorage);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [isPublicAuthRoute, retryVersion]);

  const retry = () => setRetryVersion((version) => version + 1);
  let content = children;
  if (requiresModule && enabledModules === null) {
    content = <main className="content">
      {hasAccessError ? <><p role="alert">Could not load module access.</p><button type="button" className="button button-secondary" onClick={retry}>Retry module access</button></>
        : <p role="status">Checking module access…</p>}
    </main>;
  } else if (requiresModule && moduleRoot && !enabledModules?.includes(moduleRoot)) {
    content = <main className="content">
      <h1>Module unavailable</h1>
      <p>This module hasn’t been assigned to your account.</p>
      <Link className="button button-primary" href="/">Back to overview</Link>
    </main>;
  }

  return <WorkspaceModuleAccessContext.Provider value={enabledModules}>
    <WorkspaceFeatureAccessContext.Provider value={enabledFeatures}>
      <WorkspaceModuleAccessErrorContext.Provider value={hasAccessError}>
        <RetryWorkspaceModuleAccessContext.Provider value={retry}>
          {content}
        </RetryWorkspaceModuleAccessContext.Provider>
      </WorkspaceModuleAccessErrorContext.Provider>
    </WorkspaceFeatureAccessContext.Provider>
  </WorkspaceModuleAccessContext.Provider>;
}

export function useWorkspaceModuleAccess() {
  return useContext(WorkspaceModuleAccessContext);
}

export function useWorkspaceFeatureAccess() {
  return useContext(WorkspaceFeatureAccessContext);
}

export function useWorkspaceModuleAccessError() {
  return useContext(WorkspaceModuleAccessErrorContext);
}

export function useRetryWorkspaceModuleAccess() {
  return useContext(RetryWorkspaceModuleAccessContext);
}
