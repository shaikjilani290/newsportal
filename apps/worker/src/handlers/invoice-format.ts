/** Standard PDF fonts are WinAnsi-only; keep Latin text and fall back safely. */
export function latin(value: string, fallback: string): string {
  const cleaned = value.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

export function numberFormat(value: number): string {
  return 'Rs. ' + (value / 100).toFixed(2);
}

export function formatDate(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
