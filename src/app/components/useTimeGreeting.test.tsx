import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTimeGreeting } from './useTimeGreeting';

function Greeting() {
  return <p>{useTimeGreeting()}</p>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useTimeGreeting', () => {
  it('switches to evening at 5 PM while the page remains open', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 16, 59));
    render(<Greeting />);

    expect(screen.getByText('Good afternoon')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('Good evening')).toBeTruthy();
  });
});
