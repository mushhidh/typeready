import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const dynamic = 'force-static';

const filename = 'TypeReady-ATR-cockpit-offline.html';

export async function GET() {
  const html = await readFile(resolve('public', 'atr-cockpit', filename), 'utf8');

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + filename + '"',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
