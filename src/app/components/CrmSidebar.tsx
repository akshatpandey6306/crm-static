'use client';

import Link from 'next/link';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { groupedNavigationForModules } from '../../lib/crm-navigation';
import { ThemeBrandLogo } from './ThemeBrandLogo';
import NavigationIcon from './NavigationIcon';
import AIAssistantButton from './AIAssistantButton';

const modulePreloaders: Record<string, () => Promise<unknown>> = {
  '/leads': () => import('../features/leads/LeadsManager'),
  '/contacts': () => import('../features/contacts/ContactsManager'),
  '/companies': () => import('../features/companies/CompaniesManager'),
  '/vendors': () => import('../features/vendors/VendorsManager'),
  '/billing-invoicing': () => import('../features/billing-invoicing/BillingManager'),
  '/deals': () => import('../features/deals/DealsManager'),
  '/contracts': () => import('../features/contracts/ContractsManager'),
  '/sales-targets': () => import('../features/sales-targets/SalesTargetsManager'),
  '/automation': () => import('../features/automation/AutomationsManager'),
  '/email': () => import('../features/email/EmailsManager'),
  '/reports': () => import('../features/reports/ReportsManager'),
  '/audit-logs': () => import('../features/audit-logs/AuditLogsManager'),
  '/settings': () => import('../features/settings/SettingsManager'),
  '/team': () => import('../features/team/MembersManager'),
};

function preloadModule(href: string) {
  const preload = modulePreloaders[href];
  if (preload) void preload().catch(() => undefined);
}

type CrmSidebarProps = {
  active: string;
  enabledModules: string[] | null;
  moduleAccessError?: boolean;
  onRetryModuleAccess?: () => void;
  collapsed: boolean;
  onToggle: () => void;
};

export default function CrmSidebar({ active, enabledModules, moduleAccessError = false, onRetryModuleAccess, collapsed, onToggle }: CrmSidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand-row">
        <Link className="brand" href="/" aria-label="LeadPilot CRM & Sales Automation home">
          <ThemeBrandLogo className="brand-partner-logo" alt="LeadPilot CRM & Sales Automation — Powered by MYR" />
          <img className="brand-symbol-logo" src="/brand-mark-transparent.webp" alt="" />
        </Link>
        <button
          className="sidebar-toggle"
          type="button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggle}
        >
          <span aria-hidden="true">{collapsed ? '›' : '‹'}</span>
        </button>
      </div>

      <WorkspaceSwitcher />

      <nav className="primary-nav" aria-label="Main navigation">
        {groupedNavigationForModules(enabledModules).map((group) => (
          <div className="navigation-group" key={group.label}>
            <div className="nav-section-label">{group.label}</div>
            {group.items.map(({ label, href, icon }) => (
              <Link
                key={label}
                href={href}
                onPointerEnter={() => preloadModule(href)}
                onFocus={() => preloadModule(href)}
                className={`nav-item${label === active ? ' active' : ''}`}
                aria-label={label}
                aria-current={label === active ? 'page' : undefined}
              >
                <span className="module-nav-icon"><NavigationIcon name={icon} /></span>
                <span>{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {moduleAccessError && <div role="alert">
        <span>Couldn’t load your workspace modules.</span>
        <button type="button" onClick={onRetryModuleAccess}>Retry</button>
      </div>}
      <AIAssistantButton />
    </aside>
  );
}
