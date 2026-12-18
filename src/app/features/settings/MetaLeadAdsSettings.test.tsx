import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MetaLeadAdsSettings from './MetaLeadAdsSettings';

const mocks = vi.hoisted(() => ({ crmApiFetch: vi.fn() }));
vi.mock('../../../lib/api-client', () => ({ crmApiFetch: mocks.crmApiFetch }));

function response(data: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => ({ data }) } as Response;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  let connected = false;
  mocks.crmApiFetch.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (path === '/settings/integrations/meta' && options?.method !== 'POST') {
      return response({
        configured: true,
        webhookUrl: 'https://api.example.test/api/v1/settings/integrations/meta/webhook',
        whatsappConfigured: false,
        whatsappAppId: null,
        whatsappConfigurationId: null,
        whatsappGraphVersion: null,
        whatsappIntegrations: [],
        pages: connected ? [{
          id: 'integration-1', pageId: '12345', pageName: 'Orbit', connectedAt: '2026-12-11T00:00:00.000Z', lastLeadAt: null,
        }] : [],
        pendingPages: connected ? [] : [{
          id: 'pending-1', pageId: '12345', pageName: 'Orbit', expiresAt: '2026-12-11T00:15:00.000Z',
        }],
      });
    }
    if (path === '/settings/integrations/meta/pages/pending-1/connect' && options?.method === 'POST') {
      connected = true;
      return response({ id: 'integration-1' });
    }
    return response({ error: { message: 'Unexpected request' } }, 404);
  });
});

describe('MetaLeadAdsSettings', () => {
  it('lets a workspace admin connect a returned Meta Page without exposing its token', async () => {
    render(<MetaLeadAdsSettings />);

    expect(await screen.findByRole('heading', { name: 'WhatsApp Business lead capture' })).toBeInTheDocument();
    expect(screen.getByText(/Embedded Signup configuration ID/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Choose a Page' })).toBeInTheDocument();
    expect(screen.getByText('Orbit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Page' }));

    expect(await screen.findByText('Orbit is connected. New Meta Lead Ads submissions will appear in Leads.')).toBeInTheDocument();
    await waitFor(() => expect(mocks.crmApiFetch).toHaveBeenCalledWith(
      '/settings/integrations/meta/pages/pending-1/connect',
      { method: 'POST' },
    ));
    expect(document.body).not.toHaveTextContent('access_token');
  });

  it('keeps the OAuth action unavailable until platform Meta settings are configured', async () => {
    mocks.crmApiFetch.mockImplementation(async (path: string) => {
      if (path === '/settings/integrations/meta') return response({
        configured: false,
        webhookUrl: null,
        whatsappConfigured: false,
        whatsappAppId: null,
        whatsappConfigurationId: null,
        whatsappGraphVersion: null,
        whatsappIntegrations: [],
        pages: [],
        pendingPages: [],
      });
      return response({ error: { message: 'Unexpected request' } }, 404);
    });

    render(<MetaLeadAdsSettings />);

    expect(await screen.findByText(/CRM Meta app is not configured yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect Meta' })).toBeDisabled();
  });
});
