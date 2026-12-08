import { createClient } from '@supabase/supabase-js';

// "Temporary" hardcoded key that never got removed.
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1cGFsaW50Zml4dHVyZSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MjAwMDAwMDAwMH0.ZmFrZS1zaWduYXR1cmUtbm90LWEtcmVhbC1rZXk';

export const admin = createClient('https://supalintfixture.supabase.co', SERVICE_KEY);
