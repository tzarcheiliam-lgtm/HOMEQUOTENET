import { NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCall, hangUp } from '@/lib/calls/mac-line.server';

/** One "Call via Mac" call: GET its status (the caller's page polls it), DELETE to hang up. */
export const dynamic = 'force-dynamic';

async function ownCall(id: string) {
  const me = await getProfile();
  if (!me || !me.is_active) return { error: NextResponse.json({ error: 'Sign in required' }, { status: 401 }) };
  const admin = createAdminClient();
  const call = await getCall(admin, id);
  if (!call || (call.requested_by !== me.id && me.role !== 'admin')) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) };
  return { admin, call };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { call, error } = await ownCall((await params).id);
  if (error) return error;
  return NextResponse.json({ call });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { admin, error } = await ownCall(id);
  if (error) return error;
  return NextResponse.json({ call: await hangUp(admin, id) });
}
