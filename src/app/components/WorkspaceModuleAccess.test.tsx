import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceAccess } from '../../lib/module-permissions';
import {
  useRetryWorkspaceModuleAccess,
  useWorkspaceModuleAccess,
  useWorkspaceModuleAccessError,
  WorkspaceModuleAccessProvider,
} from './WorkspaceModuleAccess';

const { fetchAccess, route } = vi.hoisted(() => ({ fetchAccess: vi.fn(), route: { pathname: '/' } }));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));
vi.mock('../../lib/module-permissions', () => ({
  fetchWorkspaceAccess: fetchAccess,
  workspaceModuleAccessChannel: 'myr:workspace-module-access',
}));

function AccessProbe() {
  const modules = useWorkspaceModuleAccess();
  const hasError = useWorkspaceModuleAccessError();
  const retry = useRetryWorkspaceModuleAccess();
  return <>
    <output>{modules === null ? 'loading' : modules.join(',') || 'no modules'}</output>
    {hasError && <button onClick={retry}>Retry module access</button>}
  </>;
}

function renderProvider() {
  return render(<WorkspaceModuleAccessProvider><AccessProbe /></WorkspaceModuleAccessProvider>);
}

beforeEach(() => {
  sessionStorage.setItem('myr.organization', JSON.stringify({ id: 'workspace-a' }));
  route.pathname = '/';
  fetchAccess.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('WorkspaceModuleAccessProvider', () => {
  it('does not reload authorization data on the workspace data refresh timer', async () => {
    fetchAccess
      .mockResolvedValueOnce({ enabledModules: [], enabledFeatures: [] } satisfies WorkspaceAccess)
      .mockResolvedValueOnce({ enabledModules: ['leads', 'contacts'], enabledFeatures: [] } satisfies WorkspaceAccess);
    vi.useFakeTimers();

    renderProvider();
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('no modules')).toBeInTheDocument();

    await act(async () => { window.dispatchEvent(new Event('myr:workspace-refresh')); });

    expect(screen.getByText('no modules')).toBeInTheDocument();
    expect(fetchAccess).toHaveBeenCalledTimes(1);
  });

  it('refreshes authorization data when the user returns to the app', async () => {
    fetchAccess
      .mockResolvedValueOnce({ enabledModules: [], enabledFeatures: [] } satisfies WorkspaceAccess)
      .mockResolvedValueOnce({ enabledModules: ['leads', 'contacts'], enabledFeatures: [] } satisfies WorkspaceAccess);

    renderProvider();
    await act(async () => { await Promise.resolve(); });
    await act(async () => { window.dispatchEvent(new Event('focus')); });

    expect(screen.getByText('leads,contacts')).toBeInTheDocument();
    expect(fetchAccess).toHaveBeenCalledTimes(2);
  });

  it('shows a retry control instead of silently treating a failed load as no modules', async () => {
    const user = userEvent.setup();
    fetchAccess
      .mockRejectedValueOnce(new Error('Workspace access unavailable'))
      .mockResolvedValueOnce({ enabledModules: ['reports'], enabledFeatures: [] } satisfies WorkspaceAccess);

    renderProvider();
    await user.click(await screen.findByRole('button', { name: 'Retry module access' }));

    expect(await screen.findByText('reports')).toBeInTheDocument();
    expect(fetchAccess).toHaveBeenCalledTimes(2);
  });

  it('does not reload workspace access for ordinary module navigation', async () => {
    fetchAccess.mockResolvedValue({ enabledModules: ['leads'], enabledFeatures: [] } satisfies WorkspaceAccess);
    const view = renderProvider();
    await act(async () => { await Promise.resolve(); });
    expect(fetchAccess).toHaveBeenCalledTimes(1);

    route.pathname = '/leads';
    view.rerender(<WorkspaceModuleAccessProvider><AccessProbe /></WorkspaceModuleAccessProvider>);

    expect(fetchAccess).toHaveBeenCalledTimes(1);
  });

  it('keeps unassigned module content out of direct routes', async () => {
    route.pathname = '/settings/users';
    fetchAccess.mockResolvedValue({ enabledModules: ['leads'], enabledFeatures: [] } satisfies WorkspaceAccess);
    renderProvider();

    expect(screen.queryByText('loading')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Module unavailable' })).toBeInTheDocument();
    expect(screen.queryByText('leads')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to overview' })).toHaveAttribute('href', '/');
  });
});
