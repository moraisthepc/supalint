import type { NextApiRequest, NextApiResponse } from 'next';
import { admin } from '../../lib/supabase-admin';

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  const { data } = await admin.from('invoices').select('*');
  res.status(200).json(data);
}
