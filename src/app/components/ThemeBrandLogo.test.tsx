import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeBrandLogo } from './ThemeBrandLogo';

afterEach(cleanup);

describe('ThemeBrandLogo', () => {
  it('provides transparent light and dark logo assets without an attribution overlay', () => {
    const { container } = render(<ThemeBrandLogo className="brand-partner-logo" alt="LeadPilot CRM" />);

    const lightLogo = container.querySelector('.theme-brand-logo-image-light');
    const darkLogo = container.querySelector('.theme-brand-logo-image-dark');
    expect(container.querySelectorAll('img')).toHaveLength(2);
    expect(lightLogo).toHaveAttribute('src', '/brand-workspace-transparent.webp');
    expect(darkLogo).toHaveAttribute('src', '/brand-signin.webp');
    expect(container.querySelector('.theme-brand-powered-by')).not.toBeInTheDocument();
  });
});
