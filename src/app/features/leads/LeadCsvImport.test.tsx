import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LeadCsvImport from './LeadCsvImport';

vi.mock('./LeadCapacity', () => ({
  LeadCapacityMeter: () => null,
  useLeadCapacity: () => ({ capacity: null, error: '', refresh: vi.fn() }),
}));

afterEach(cleanup);

describe('LeadCsvImport', () => {
  it('opens the CSV workflow in a modal and closes it with Escape', async () => {
    const user = userEvent.setup();
    render(<LeadCsvImport onImported={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import CSV' }));
    expect(screen.getByRole('dialog', { name: 'Import leads from CSV' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Choose lead CSV')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
