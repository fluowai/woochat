import { supabaseAdmin } from '@/lib/flows/admin-client';

export async function loadLicenseDenyList(): Promise<ReadonlySet<string> | null> {
  try {
    const { data, error } = await supabaseAdmin()
      .from('license_denials')
      .select('jti');
    if (error) {
      console.error('[licensing/deny-list] select error:', error);
      return null;
    }
    const rows = (data ?? []) as { jti: string }[];
    return new Set(rows.map((row) => row.jti));
  } catch (err) {
    console.error('[licensing/deny-list] load failed:', err);
    return null;
  }
}

export async function loadLicenseDenyListVersion(): Promise<number | null> {
  try {
    const { count, error } = await supabaseAdmin()
      .from('license_denials')
      .select('jti', { count: 'exact', head: true });
    if (error) {
      console.error('[licensing/deny-list] count error:', error);
      return null;
    }
    return count ?? 0;
  } catch (err) {
    console.error('[licensing/deny-list] count failed:', err);
    return null;
  }
}
