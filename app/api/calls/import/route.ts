import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getProfile } from '@/lib/auth';
import { MAX_PER_CALLER } from '@/lib/prospecting/run';
import { ImportUploadError, MAX_UPLOAD_BYTES, runUploadImport } from '@/lib/prospecting/import-upload';

/**
 * POST /api/calls/import — "Import list" (multipart: file, callerIds JSON, perCaller).
 * Admin only; the handler checks the profile itself and every write goes
 * through the admin's RLS-scoped client. A route handler (not a server action)
 * so the CSV is not held to the server-action body size limit.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const fieldsSchema = z.object({
  callerIds: z.array(z.string().uuid()).min(1, 'Choose who gets these prospects.').max(10),
  perCaller: z.number().int().min(1).max(MAX_PER_CALLER),
});

export async function POST(request: NextRequest) {
  const me = await getProfile();
  if (!me || !me.is_active) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (me.role !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 });

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !(file instanceof File)) {
    return NextResponse.json({ error: 'Choose a CSV file to import.' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'That file is over 4 MB. Split it into smaller files and import them one at a time.' },
      { status: 413 }
    );
  }

  let raw: unknown;
  try {
    raw = {
      callerIds: JSON.parse(String(form.get('callerIds') ?? '[]')),
      perCaller: Number(form.get('perCaller')),
    };
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const parsed = fieldsSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? 'Invalid request' }, { status: 400 });
  }

  try {
    const supabase = await createClient();
    const result = await runUploadImport(supabase, me, {
      csvText: await file.text(),
      fileName: file.name,
      callerIds: parsed.data.callerIds,
      perCaller: parsed.data.perCaller,
    });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof ImportUploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: `The import failed: ${(e as Error).message}` }, { status: 500 });
  }
}
