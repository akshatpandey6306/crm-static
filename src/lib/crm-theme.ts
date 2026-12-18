export const CRM_THEMES = [
  { id: 'default', name: 'Default', description: 'Balanced surfaces and familiar cards', colors: ['#f5f4fb', '#6653d7', '#20213c'] },
  { id: 'ocean', name: 'Ocean', description: 'Navy navigation, compact panels and blue edge accents', colors: ['#eef5ff', '#2563eb', '#172b4d'] },
  { id: 'forest', name: 'Forest', description: 'Soft green navigation and organic rounded cards', colors: ['#eff7f1', '#23805f', '#19372a'] },
  { id: 'sunset', name: 'Sunset', description: 'Warm framed greeting and stacked panel accents', colors: ['#fff4ed', '#c65b32', '#40271f'] },
  { id: 'rose', name: 'Rose', description: 'Pill navigation and a portrait-focused profile', colors: ['#fff1f5', '#be4d78', '#402331'] },
  { id: 'slate', name: 'Slate', description: 'Dense, square-edged panels with minimal shadows', colors: ['#f1f4f8', '#475569', '#202b3b'] },
  { id: 'amber', name: 'Amber', description: 'Dark warm rail and gold-edged metric cards', colors: ['#fff8e8', '#a16207', '#3c2d13'] },
  { id: 'teal', name: 'Teal', description: 'Vertical teal accents and a balanced profile layout', colors: ['#eaf7f6', '#0f766e', '#183431'] },
  { id: 'berry', name: 'Berry', description: 'Plum navigation and layered gradient surfaces', colors: ['#f7f0fb', '#8b3fbf', '#30213a'] },
  { id: 'midnight', name: 'Midnight', description: 'Night-sky navigation, topbar and greeting surfaces', colors: ['#eef0fb', '#4757d5', '#202544'] },
] as const;

export type CrmTheme = typeof CRM_THEMES[number]['id'];

const STORAGE_KEY = 'myr.crm.theme';
const THEME_CHANGE_EVENT = 'myr:theme-changed';

export function isCrmTheme(value: string | null): value is CrmTheme {
  return CRM_THEMES.some((theme) => theme.id === value);
}

export function setCrmTheme(theme: CrmTheme) {
  writeWorkspacePreference('crm-theme', theme);
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (shell) shell.dataset.crmTheme = theme;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function readCrmTheme(): CrmTheme {
  const theme = document.querySelector<HTMLElement>('.app-shell')?.dataset.crmTheme ?? null;
  return isCrmTheme(theme) ? theme : 'default';
}

export { STORAGE_KEY as CRM_THEME_STORAGE_KEY, THEME_CHANGE_EVENT as CRM_THEME_CHANGE_EVENT };
import { writeWorkspacePreference } from './workspace-preferences';

