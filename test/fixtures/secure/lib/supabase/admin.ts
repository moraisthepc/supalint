import 'server-only';
import { createClient } from '@supabase/supabase-js';

// Service role client: only imported by server code that has already checked the user.
export const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);
