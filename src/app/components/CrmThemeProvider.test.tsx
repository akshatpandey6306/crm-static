import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../lib/api-client';
import CrmThemeProvider from './CrmThemeProvider';

vi.mock('../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));

beforeEach(() => {
  sessionStorage.setItem('myr.organization', JSON.stringify({ id: 'workspace-a' }));
  localStorage.setItem('myr.workspace.workspace-a.crm-theme', 'teal');
  vi.mocked(crmApiFetch).mockReset();
  vi.mocked(crmApiFetch).mockImplementation(() => new Promise<Response>(() => undefined));
});

afterEach(cleanup);

describe('CrmThemeProvider', () => {
  it('applies the cached workspace theme before the settings request completes', () => {
    const { container } = render(
      <div className="app-shell">
        <CrmThemeProvider><p>Workspace</p></CrmThemeProvider>
      </div>,
    );

    expect((container.firstChild as HTMLElement).dataset.crmTheme).toBe('teal');
    expect(crmApiFetch).toHaveBeenCalledWith('/settings', { signal: expect.any(AbortSignal) });
  });
});
