import { useState } from 'react';

export function AdminPanel() {
  const [key] = useState(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return <span>{key ? 'admin mode' : 'read only'}</span>;
}
