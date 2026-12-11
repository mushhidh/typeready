export const documentTypes = ['FCOM', 'QRH', 'AFM', 'FCTM', 'Training', 'Other'] as const;
export const maxPdfBytes = 100 * 1024 * 1024;

export function pdfPage(value: unknown, pages: number) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) return null;
  const page = Number(value);
  return page <= pages ? page : null;
}

export function pdfRange(value: string | null, size: number) {
  if (value === null) return { from: 0, to: size - 1, partial: false };
  const match = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const amount = Number(match[2]);
    return amount > 0 ? { from: Math.max(0, size - amount), to: size - 1, partial: true } : null;
  }
  const from = Number(match[1]);
  const to = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return from <= to ? { from, to, partial: true } : null;
}
