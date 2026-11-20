import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { supabaseConfig } from './config';

export async function staffSupabase() {
  const config = supabaseConfig();
  if (!config) throw new Error('The dashboard Supabase configuration is missing.');
  const store = await cookies();

  return createServerClient(config.url, config.key, {
    db: { timeout: 12_000 },
    cookies: {
      getAll: () => store.getAll(),
      setAll(updates) {
        try {
          for (const { name, value, options } of updates) store.set(name, value, options);
        } catch {
          // Server Components receive refreshed cookies through the proxy.
        }
      },
    },
  });
}
