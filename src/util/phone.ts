/**
 * A number without a leading "+" is a national one of the selected country, however it got into the
 * field: typed over the selected dial code, pasted or autofilled.
 */
export function withDialCode(next: string, previous: string, dialCode: string): string {
  if (next.startsWith('+') || !/\d/.test(next)) return next
  // Only the "+" itself was deleted: the dial code is still there.
  if (`+${next}` === previous) return next
  return `+${dialCode}${next}`
}
