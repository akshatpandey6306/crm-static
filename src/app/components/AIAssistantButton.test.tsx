import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import AIAssistantButton from './AIAssistantButton';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.innerWidth = 1024;
});

describe('AIAssistantButton', () => {
  it('renders the assistant inside the desktop sidebar without floating controls', async () => {
    render(<main className="app-shell"><aside className="sidebar"><AIAssistantButton /></aside></main>);

    const button = await screen.findByRole('button', { name: 'Open AI assistant, coming soon.' });
    expect(button.parentElement?.parentElement).toHaveClass('sidebar');
    expect(button).toHaveAttribute('title', 'AI assistant');
  });

  it('keeps the mobile launcher in its own shell when another module shell is present', async () => {
    window.innerWidth = 390;
    render(
      <>
        <main className="app-shell"><aside className="sidebar" /></main>
        <main className="app-shell"><aside className="sidebar"><AIAssistantButton /></aside></main>
      </>,
    );

    const button = await screen.findByRole('button', { name: 'Open AI assistant, coming soon.' });
    const shells = document.querySelectorAll('.app-shell');
    expect(button.closest('.app-shell')).toBe(shells[1]);
  });

  it('opens a greeting popup with the waving assistant and coming-soon message', async () => {
    const user = userEvent.setup();
    window.innerWidth = 390;
    render(<main className="app-shell"><AIAssistantButton /></main>);

    await user.click(await screen.findByRole('button', { name: 'Open AI assistant, coming soon.' }));

    const popup = await screen.findByRole('dialog', { name: 'AI assistant preview' });
    expect(popup).toHaveTextContent(/Hello!.*Your AI assistant is coming soon\./);
    expect(popup.querySelector('.ai-assistant-popover-bot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open AI assistant, coming soon.' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('anchors the mobile launcher at the lower right above the footer area', async () => {
    window.innerWidth = 390;
    render(<main className="app-shell"><AIAssistantButton /></main>);

    const button = await screen.findByRole('button', { name: 'Open AI assistant, coming soon.' });
    expect(button.parentElement).toHaveStyle({ right: '16px', bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' });
  });
});
