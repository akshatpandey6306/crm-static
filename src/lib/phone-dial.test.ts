import { describe, expect, it } from 'vitest';
import { phoneDialHref, whatsappHref } from './phone-dial';

describe('phone dialing links', () => {
  it('normalizes separators without changing whether the number is international', () => {
    expect(phoneDialHref('98765 43210')).toBe('tel:9876543210');
    expect(phoneDialHref('+1 (202) 555-0144')).toBe('tel:+12025550144');
    expect(phoneDialHref('001-202-555-0144')).toBe('tel:0012025550144');
  });

  it('does not create dialing links for empty or non-numeric values', () => {
    expect(phoneDialHref('   ')).toBeUndefined();
    expect(phoneDialHref('extension')).toBeUndefined();
  });

  it('creates a digits-only WhatsApp link', () => {
    expect(whatsappHref('+1 (202) 555-0144')).toBe('https://wa.me/12025550144');
    expect(whatsappHref('')).toBeUndefined();
  });
});
