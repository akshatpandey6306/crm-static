import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import InfoPopover from './InfoPopover';

afterEach(() => {
  cleanup();
  window.innerWidth = 1024;
});

describe('InfoPopover', () => {
  it('shows explanatory content on request and closes with Escape', async () => {
    const user = userEvent.setup();
    render(<InfoPopover title="Workspace access">Only active workspace members can sign in.</InfoPopover>);

    const trigger = screen.getByRole('button', { name: 'Information: Workspace access' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Only active workspace members can sign in.');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('supports links in an interactive popover and returns focus on Escape', async () => {
    const user = userEvent.setup();
    render(<InfoPopover title="SMTP setup" interactive><a href="https://example.com">Open setup guide</a></InfoPopover>);

    const trigger = screen.getByRole('button', { name: 'Information: SMTP setup' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'SMTP setup' });
    const link = screen.getByRole('link', { name: 'Open setup guide' });
    expect(dialog).toContainElement(link);
    expect(link).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('portals mobile help into the viewport rather than clipping it in the module layout', async () => {
    window.innerWidth = 402;
    const user = userEvent.setup();
    render(<div className="overflow-hidden"><InfoPopover title="Mobile help">Helpful details.</InfoPopover></div>);

    await user.click(screen.getByRole('button', { name: 'Information: Mobile help' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip.parentElement).toBe(document.body);
    expect(tooltip).toHaveClass('info-popover-panel-mobile');
    expect(tooltip.style.left).not.toBe('');
    expect(tooltip.style.top).not.toBe('');
  });
});
