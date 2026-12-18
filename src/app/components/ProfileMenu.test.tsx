import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crmApiFetch } from '../../lib/api-client';
import ProfileMenu, { formatSessionDuration } from './ProfileMenu';

vi.mock('../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));

const apiFetchMock = vi.mocked(crmApiFetch);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sessionStorage.clear();
});

describe('ProfileMenu session duration', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T00:00:00.000Z'));
  });

  it('formats elapsed time without wrapping after 24 hours', () => {
    expect(formatSessionDuration(0, 90_061_000)).toBe('25:01:01');
  });

  it('shows a live duration based on the saved login time', async () => {
    sessionStorage.setItem('myr.loginAt', String(Date.now() - 3_661_000));
    vi.mocked(crmApiFetch).mockImplementation(async (path) => path === '/auth/me'
      ? { status: 200, ok: true, json: async () => ({ user: { id: 'user-1', name: 'A User', email: 'user@example.test' } }) } as Response
      : { status: 200, ok: true, json: async () => ({ data: { profilePhoto: null } }) } as Response);

    render(<ProfileMenu />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: /Account:/ }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(screen.getByRole('timer')).toHaveTextContent('01:01:01');
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('timer')).toHaveTextContent('01:01:02');
  });

  it('ignores an account response that finishes after the component unmounts', async () => {
    const response = deferred<Response>();
    apiFetchMock.mockReturnValueOnce(response.promise);

    const view = render(<ProfileMenu />);
    expect(apiFetchMock).toHaveBeenCalledWith('/auth/me');
    view.unmount();

    await act(async () => {
      response.resolve(new Response(JSON.stringify({
        user: { id: 'user-1', name: 'A User', email: 'user@example.test' },
      }), { status: 200 }));
      await response.promise;
    });

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });
});
