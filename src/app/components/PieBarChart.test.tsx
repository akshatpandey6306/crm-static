import { cleanup, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PieBarChart from './PieBarChart';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    <a href={href} {...props}>{children}</a>,
}));

afterEach(cleanup);

describe('PieBarChart', () => {
  it('renders drill-through links only for items with a destination', () => {
    render(<PieBarChart
      title="Lead status distribution"
      items={[
        { label: 'New', value: 4, color: '#123456', href: '/leads?statuses=new' },
        { label: 'Qualified', value: 2, color: '#654321' },
      ]}
      unit="leads"
    />);

    expect(screen.getByRole('link', { name: 'View 4 New leads' })).toHaveAttribute('href', '/leads?statuses=new');
    expect(screen.getByText('Qualified', { selector: '.pie-bar-legend span' }).closest('a')).toBeNull();
  });
});
