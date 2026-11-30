import { getSupabaseClient } from '../../lib/supabase';

export const MAX_DISPLAY_NAME_LENGTH = 80;

export async function getStudentDisplayName(studentId: string, signal?: AbortSignal): Promise<string | null> {
  let query = getSupabaseClient()
    .from('profiles')
    .select('display_name')
    .eq('id', studentId);
  if (signal) query = query.abortSignal(signal);

  const { data, error } = await query.maybeSingle().retry(false).overrideTypes<{ display_name: string | null }, { merge: false }>();
  if (error) throw error;
  return data?.display_name ?? null;
}

export async function saveStudentDisplayName(studentId: string, rawName: string): Promise<string> {
  const displayName = rawName.trim();
  if (!displayName || displayName.length > MAX_DISPLAY_NAME_LENGTH) {
    throw new Error(`Enter a display name up to ${MAX_DISPLAY_NAME_LENGTH} characters.`);
  }

  const client = getSupabaseClient();
  // Use update-then-insert so only the granted column privileges (UPDATE display_name, INSERT id/display_name) are exercised.
  const updated = await client
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', studentId)
    .select('display_name')
    .retry(false)
    .overrideTypes<{ display_name: string | null }[], { merge: false }>();

  if (updated.error) throw updated.error;
  if (updated.data.length > 0) return updated.data[0].display_name ?? displayName;

  const inserted = await client
    .from('profiles')
    .insert({ id: studentId, display_name: displayName })
    .select('display_name')
    .single()
    .retry(false)
    .overrideTypes<{ display_name: string | null }, { merge: false }>();

  if (inserted.error) throw inserted.error;
  return inserted.data.display_name ?? displayName;
}
