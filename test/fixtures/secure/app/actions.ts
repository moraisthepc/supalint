'use server';

import { createClient } from '@/lib/supabase/server';

export async function deleteInvoice(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  await supabase.from('invoices').delete().eq('id', id);
}
