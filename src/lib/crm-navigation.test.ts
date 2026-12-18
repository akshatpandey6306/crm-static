import { describe, expect, it } from 'vitest';
import { crmNavigation, groupedNavigationForModules, navigationForModules } from './crm-navigation';

describe('navigationForModules', () => {
  it('shows Tasks without requiring Activities', () => {
    const navigation = navigationForModules(crmNavigation, ['tasks']);

    expect(navigation.some(({ href }) => href === '/tasks')).toBe(true);
    expect(navigation.some(({ href }) => href === '/activities')).toBe(false);
  });

  it('does not expose Tasks to workspaces that only enable Activities', () => {
    const navigation = navigationForModules(crmNavigation, ['activities']);

    expect(navigation.some(({ href }) => href === '/activities')).toBe(true);
    expect(navigation.some(({ href }) => href === '/tasks')).toBe(false);
  });

  it('groups only enabled modules and omits empty sections', () => {
    const groups = groupedNavigationForModules(['leads', 'reports']);

    expect(groups.map(({ label }) => label)).toEqual(['WORKSPACE', 'INSIGHTS']);
    expect(groups.flatMap(({ items }) => items.map(({ label }) => label))).toEqual(['Overview', 'Leads', 'Reports']);
  });

  it('keeps operations in a workflow-oriented order', () => {
    const operations = groupedNavigationForModules(['activities', 'tasks', 'automation', 'email', 'vendors', 'billing-invoicing'])
      .find(({ label }) => label === 'OPERATIONS');

    expect(operations?.items.map(({ label }) => label)).toEqual([
      'Activities', 'Tasks', 'Automation', 'Email', 'Vendors', 'Billing & Invoicing',
    ]);
  });
});
