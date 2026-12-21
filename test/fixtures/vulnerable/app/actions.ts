'use server';

import { admin } from '@/lib/supabase-admin';

export async function deleteInvoice(id: string) {
  await admin.from('invoices').delete().eq('id', id);
}
