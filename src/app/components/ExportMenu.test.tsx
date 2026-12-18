import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dataExport from '../../lib/data-export';
import ExportMenu from './ExportMenu';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ExportMenu', () => {
  it('renders the format menu at the document level so mobile containers cannot clip it', async () => {
    const user = userEvent.setup();
    render(
      <div className="overflow-hidden">
        <ExportMenu
          dataset={{ fileName: 'contacts', title: 'Contacts', headers: ['Name'], rows: [['Example']], workspaceName: 'Example Workspace', workspaceLogoData: null }}
        />
      </div>,
    );

    await user.click(screen.getByRole('button', { name: /Export/ }));

    const menu = await screen.findByRole('menu', { name: 'Export options' });
    expect(menu.parentElement).toBe(document.body);
    expect(menu.style.position).toBe('fixed');
    expect(await screen.findByRole('checkbox', { name: 'Include all rows' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Include all columns' })).toBeInTheDocument();
    expect(await screen.findByRole('menuitem', { name: 'CSV (.csv)' })).toBeInTheDocument();
  });

  it('exports only the checked rows and columns', async () => {
    const user = userEvent.setup();
    const exportSpy = vi.spyOn(dataExport, 'exportDataset').mockResolvedValue();
    render(
      <ExportMenu
        dataset={{
          fileName: 'contacts',
          title: 'Contacts',
          headers: ['Name', 'Email'],
          rows: [['Alex', 'alex@example.com'], ['Sam', 'sam@example.com']],
          workspaceName: 'Example Workspace',
          workspaceLogoData: null,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Export/ }));
    await user.click(await screen.findByRole('checkbox', { name: /Row 1/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Email' }));
    await user.click(await screen.findByRole('menuitem', { name: 'CSV (.csv)' }));

    expect(exportSpy).toHaveBeenCalledWith('csv', expect.objectContaining({
      headers: ['Name'],
      rows: [['Sam']],
      workspaceName: 'Example Workspace',
    }));
  });
});
