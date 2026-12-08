'use client';

import { createBrowserClient } from '@supabase/ssr';
import { useEffect, useState } from 'react';

// The anon key is public by design. supalint must not flag it.
const supabase = createBrowserClient(
  'https://supalintfixture.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1cGFsaW50Zml4dHVyZSIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjIwMDAwMDAwMDB9.ZmFrZS1zaWduYXR1cmUtbm90LWEtcmVhbC1rZXk',
);

export function PublicStats() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    supabase
      .from('invoices')
      .select('*', { count: 'exact', head: true })
      .then(({ count }) => setCount(count ?? 0));
  }, []);
  return <span>{count} invoices</span>;
}
