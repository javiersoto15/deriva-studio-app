/** "12345678" → "1234 5678", while typing too. */
export function formatLocalPhone(digits: string): string {
  return digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits;
}
