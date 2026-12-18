import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClearSampleDataButton from './ClearSampleDataButton';
import { crmApiFetch } from '../../lib/api-client';

vi.mock('../../lib/api-client', () => ({ crmApiFetch: vi.fn() }));

const apiFetchMock = vi.mocked(crmApiFetch);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => apiFetchMock.mockReset());
afterEach(cleanup);

describe('ClearSampleDataButton', () => {
  it('ignores an in-flight status check after the component unmounts', async () => {
    const userResponse = deferred<Response>();
    apiFetchMock.mockReturnValueOnce(userResponse.promise);

    const view = render(<ClearSampleDataButton />);
    expect(apiFetchMock).toHaveBeenCalledWith('/auth/me');
    view.unmount();

    await act(async () => {
      userResponse.resolve(new Response(JSON.stringify({
        organizations: [{ id: 'workspace-a', role: 'owner' }],
      }), { status: 200 }));
      await userResponse.promise;
    });

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });
});
