import { admin } from '../../../lib/supabase-admin';

export async function GET() {
  const { data } = await admin.from('profiles').select('*');
  return Response.json(data);
}

export async function DELETE(request: Request) {
  const { id } = await request.json();
  await admin.from('profiles').delete().eq('id', id);
  return new Response(null, { status: 204 });
}
