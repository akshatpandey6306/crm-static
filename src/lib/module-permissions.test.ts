import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWorkspaceAccess, notifyWorkspaceModuleAccessChanged, workspaceModuleAccessChannel } from './module-permissions';
import { crmApiFetch } from './api-client';

vi.mock('./api-client', () => ({ crmApiFetch: vi.fn() }));

describe('workspace module access', () => {
  beforeEach(() => {
    vi.mocked(crmApiFetch).mockReset();
  });

  it('loads authoritative access from the API on every request', async () => {
    vi.mocked(crmApiFetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { enabledModules: ['leads'], enabledFeatures: [] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { enabledModules: ['leads', 'contacts'], enabledFeatures: [] } }), { status: 200 }));

    await expect(fetchWorkspaceAccess()).resolves.toEqual({ enabledModules: ['leads'], enabledFeatures: [] });
    await expect(fetchWorkspaceAccess()).resolves.toEqual({ enabledModules: ['leads', 'contacts'], enabledFeatures: [] });
    expect(crmApiFetch).toHaveBeenCalledTimes(2);
  });

  it('notifies other tabs when workspace module access changes', () => {
    class FakeBroadcastChannel {
      static created: FakeBroadcastChannel[] = [];
      constructor(readonly name: string) { FakeBroadcastChannel.created.push(this); }
      postMessage = vi.fn();
      close = vi.fn();
    }
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const refresh = vi.fn();
    window.addEventListener('myr:workspace-refresh', refresh);

    notifyWorkspaceModuleAccessChanged();

    expect(refresh).toHaveBeenCalledOnce();
    const channel = FakeBroadcastChannel.created[0]!;
    expect(channel.name).toBe(workspaceModuleAccessChannel);
    expect(channel.postMessage).toHaveBeenCalledWith({ type: 'refresh' });
    expect(channel.close).toHaveBeenCalledOnce();
    window.removeEventListener('myr:workspace-refresh', refresh);
  });
});
