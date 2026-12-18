export const crmNavigation = [
  { label: 'Overview', href: '/', icon: 'grid' },
  { label: 'Leads', href: '/leads', icon: 'users' },
  { label: 'Contacts', href: '/contacts', icon: 'contact' },
  { label: 'Companies', href: '/companies', icon: 'building' },
  { label: 'Deals', href: '/deals', icon: 'briefcase' },
  { label: 'Contracts', href: '/contracts', icon: 'contract' },
  { label: 'Sales Targets', href: '/sales-targets', icon: 'target' },
  { label: 'Vendors', href: '/vendors', icon: 'vendors' },
  { label: 'Billing & Invoicing', href: '/billing-invoicing', icon: 'billing' },
  { label: 'Activities', href: '/activities', icon: 'calendar' },
  { label: 'Tasks', href: '/tasks', icon: 'check' },
  { label: 'Automation', href: '/automation', icon: 'sparkles' },
  { label: 'Email', href: '/email', icon: 'bell' },
  { label: 'Reports', href: '/reports', icon: 'chart' },
  { label: 'Audit Logs', href: '/audit-logs', icon: 'search' },
  { label: 'Settings', href: '/settings', icon: 'settings' },
  { label: 'Team', href: '/team', icon: 'team' },
  { label: 'Subscription', href: '/subscription', icon: 'subscription' },
] as const;

const navigationSections = [
  { label: 'WORKSPACE', items: ['Overview', 'Leads', 'Contacts', 'Companies', 'Deals', 'Contracts', 'Sales Targets'] },
  { label: 'OPERATIONS', items: ['Activities', 'Tasks', 'Automation', 'Email', 'Vendors', 'Billing & Invoicing'] },
  { label: 'INSIGHTS', items: ['Reports', 'Audit Logs'] },
  { label: 'ADMINISTRATION', items: ['Team', 'Settings', 'Subscription'] },
] as const;

export function navigationForModules<T extends { label: string; href: string }>(
  navigation: readonly T[],
  enabledModules: string[] | null | undefined,
) {
  return navigation.filter(({ label, href }) => {
    const requiredModule = href.slice(1);
    return label === 'Overview' || (enabledModules !== null && enabledModules !== undefined && enabledModules.includes(requiredModule));
  });
}

export function groupedNavigationForModules(enabledModules: string[] | null | undefined) {
  const visibleLabels = new Set(navigationForModules(crmNavigation, enabledModules).map(({ label }) => label));
  return navigationSections
    .map(({ label, items }) => {
      return {
        label,
        items: items.flatMap((itemLabel) => {
          const item = crmNavigation.find(({ label: navigationLabel }) => navigationLabel === itemLabel);
          return item && visibleLabels.has(item.label) ? [item] : [];
        }),
      };
    })
    .filter(({ items }) => items.length > 0);
}
