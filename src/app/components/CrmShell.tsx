'use client';

import type { ReactNode } from 'react';
import ProfileMenu from './ProfileMenu';
import MobileNavigation from './MobileNavigation';
import GlobalSearch from './GlobalSearch';
import NotificationPopover from './NotificationPopover';
import { SubscriptionExpiryBanner } from './WorkspaceAccessGate';
import { useRetryWorkspaceModuleAccess, useWorkspaceModuleAccess, useWorkspaceModuleAccessError } from './WorkspaceModuleAccess';
import { useEffect, useState } from 'react';
import { readWorkspacePreference, writeWorkspacePreference } from '../../lib/workspace-preferences';
import { WorkspaceAutoRefreshControl } from './WorkspaceAutoRefresh';
import { AppearanceToggle } from './AppearanceMode';
import InfoPopover from './InfoPopover';
import CrmSidebar from './CrmSidebar';
import CrmFooter from './CrmFooter';
import { getCrmModuleHelp } from '../../lib/crm-module-help';

export default function CrmShell({ active, children }: { active: string; children: ReactNode }) {
  const enabledModules = useWorkspaceModuleAccess();
  const moduleAccessError = useWorkspaceModuleAccessError();
  const retryModuleAccess = useRetryWorkspaceModuleAccess();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    const loadSidebarPreference = () => {
      const savedPreference = readWorkspacePreference('sidebar.collapsed');
      setSidebarCollapsed(savedPreference === null
        ? window.matchMedia('(min-width: 601px) and (max-width: 850px)').matches
        : savedPreference === 'true');
    };
    loadSidebarPreference();
    window.addEventListener('myr:organization-changed', loadSidebarPreference);
    const reloadForWorkspaceSwitch = (event: Event) => {
      const detail = (event as CustomEvent<{ initial?: boolean }>).detail;
      if (detail?.initial !== true) window.location.reload();
    };
    window.addEventListener('myr:organization-changed', reloadForWorkspaceSwitch);
    return () => {
      window.removeEventListener('myr:organization-changed', loadSidebarPreference);
      window.removeEventListener('myr:organization-changed', reloadForWorkspaceSwitch);
    };
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((collapsed) => {
      const next = !collapsed;
      writeWorkspacePreference('sidebar.collapsed', String(next));
      return next;
    });
  }

  return (
    <main className={`app-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <CrmSidebar active={active} enabledModules={enabledModules} moduleAccessError={moduleAccessError} onRetryModuleAccess={retryModuleAccess} collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
      <section className="main-panel">
        <header className="topbar">
          <MobileNavigation active={active} enabledModules={enabledModules ?? undefined} />
          <div className="breadcrumbs"><span>Workspace</span><span aria-hidden="true">›</span><strong>{active}</strong></div>
          <div className="topbar-actions">
            <SubscriptionExpiryBanner />
            <InfoPopover title={`${active} information`} className="workspace-info-popover">
              {getCrmModuleHelp(active)}
            </InfoPopover>
            <GlobalSearch />
            <NotificationPopover />
            <WorkspaceAutoRefreshControl />
            <AppearanceToggle />
            <ProfileMenu />
          </div>
        </header>
        {children}
        <CrmFooter />
      </section>
    </main>
  );
}
