export const documentTypes = ['FCOM', 'QRH', 'AFM', 'FCTM', 'Training', 'Other'] as const;
export const maxPdfBytes = 100 * 1024 * 1024;
export const maxDocumentBatch = 10;

export function documentTypeFromFilename(filename: string) {
  const name = filename.toUpperCase();
  return documentTypes.find(type => new RegExp('(?:^|[^A-Z])' + type.toUpperCase() + '(?:[^A-Z]|$)').test(name)) ?? 'Other';
}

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
export function documentTitleFromFilename(filename: string) {
  return (filename.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.pdf$/i, '').replace(/_/g, ' ').trim().slice(0, 160);
}
export function pdfPages(value: unknown, max = 999999999): number[] | null {
  if (typeof value !== 'string' || !value.trim() || value.length > 600) return null;
  const pages = new Set<number>();
  for (const part of value.split(',')) {
    const match = /^([1-9]\d{0,8})(?:\s*[-–—]\s*([1-9]\d{0,8}))?$/.exec(part.trim());
    if (!match) return null;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first > last || last > max || last - first >= 50) return null;
    for (let page = first; page <= last; page++) pages.add(page);
    if (pages.size > 50) return null;
  }
  return [...pages];
}
