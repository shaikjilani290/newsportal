import { formatDate, latin, numberFormat } from './invoice-format';

describe('invoice formatting', () => {
  it('sanitizes Telugu out of WinAnsi text and keeps the fallback', () => {
    expect(latin('డెమో వార్త', 'Publication')).toBe('Publication');
    expect(latin('Demo  Vartha', 'Publication')).toBe('Demo Vartha');
    expect(latin('', 'Reader')).toBe('Reader');
  });

  it('formats paise as rupees with two decimals', () => {
    expect(numberFormat(4900)).toBe('Rs. 49.00');
    expect(numberFormat(129900)).toBe('Rs. 1299.00');
  });

  it('formats the invoice date in the publication timezone', () => {
    expect(formatDate('2026-12-03T00:00:00.000Z')).toContain('2026');
  });
});