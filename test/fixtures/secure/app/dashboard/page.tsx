import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: invoices } = await supabase.from('invoices').select('*');
  return <pre>{JSON.stringify(invoices, null, 2)}</pre>;
}
