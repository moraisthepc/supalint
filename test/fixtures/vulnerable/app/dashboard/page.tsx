'use client';

import { createClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export default function Dashboard() {
  const [invoices, setInvoices] = useState<unknown[]>([]);
  useEffect(() => {
    supabase.from('invoices').select('*').then(({ data }) => setInvoices(data ?? []));
  }, []);
  return <pre>{JSON.stringify(invoices, null, 2)}</pre>;
}
