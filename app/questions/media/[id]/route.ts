import { parseId } from '../../../../lib/atr';
import { database } from '../../../../lib/database';
import { isLocalEditor } from '../../../../lib/local-access';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response(null, { status: 404 });
  const [image] = await database().$queryRaw<{ bytes: Uint8Array; content_type: string }[]>`
    SELECT i.bytes, i.content_type FROM question_images i JOIN questions q ON q.id = i.question_id
    WHERE i.question_id = ${id} AND (q.status = 'published' OR ${await isLocalEditor()})
  `;
  if (!image) return new Response(null, { status: 404 });
  return new Response(Buffer.from(image.bytes), { headers: {
    'Content-Type': image.content_type, 'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'",
  } });
}
