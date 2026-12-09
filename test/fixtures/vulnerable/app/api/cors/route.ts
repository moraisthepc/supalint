export async function GET(request: Request) {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
        'Access-Control-Allow-Credentials': 'true',
      },
    },
  );
}
