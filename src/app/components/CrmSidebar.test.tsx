import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crmNavigation } from '../../lib/crm-navigation';
import CrmSidebar from './CrmSidebar';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    <a href={href} {...props}>{children}</a>,
}));
vi.mock('./WorkspaceSwitcher', () => ({ default: () => <div>Workspace switcher</div> }));
vi.mock('./HelpPopover', () => ({ default: () => <button type="button">Help</button> }));
vi.mock('./ThemeBrandLogo', () => ({ ThemeBrandLogo: () => <span>LeadPilot</span> }));

afterEach(cleanup);

describe('CrmSidebar', () => {
  it('keeps the same grouped navigation while marking the current module', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const enabledModules = crmNavigation.map(({ href }) => href.slice(1));
    const view = render(<CrmSidebar active="Deals" enabledModules={enabledModules} collapsed={false} onToggle={onToggle} />);

    expect(screen.getByText('WORKSPACE')).toBeInTheDocument();
    expect(screen.getByText('OPERATIONS')).toBeInTheDocument();
    expect(screen.getByText('INSIGHTS')).toBeInTheDocument();
    expect(screen.getByText('ADMINISTRATION')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
    const assistant = await screen.findByRole('button', { name: 'Open AI assistant, coming soon.' });
    expect(assistant.parentElement?.parentElement).toHaveClass('sidebar');

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(onToggle).toHaveBeenCalledOnce();

    view.rerender(<CrmSidebar active="Activities" enabledModules={enabledModules} collapsed={false} onToggle={onToggle} />);
    expect(screen.getByRole('link', { name: 'Activities' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('WORKSPACE')).toBeInTheDocument();
  });
});
