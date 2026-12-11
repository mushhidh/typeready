export const atrCode = 'ATR72-600';
export const prepwareSource = 'ATR 72-600 Prepware (FCOM Revision 79.0)';

export function parseId(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value)) return null;
  const id = BigInt(value);
  return id <= BigInt('9223372036854775807') ? id : null;
}
