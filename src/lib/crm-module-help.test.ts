import { describe, expect, it } from 'vitest';
import { crmNavigation } from './crm-navigation';
import { getCrmModuleHelp, hasCrmModuleHelp } from './crm-module-help';

describe('CRM module help', () => {
  it('provides module-specific guidance for every workspace navigation item', () => {
    for (const { label } of crmNavigation) {
      expect(hasCrmModuleHelp(label), `${label} should have help text`).toBe(true);
      expect(getCrmModuleHelp(label).length, `${label} help should explain the module`).toBeGreaterThan(100);
    }
  });

  it('provides safe workspace guidance for an unrecognized title', () => {
    expect(getCrmModuleHelp('Unknown module')).toContain('currently selected workspace');
    expect(getCrmModuleHelp('constructor')).toContain('currently selected workspace');
  });
});
