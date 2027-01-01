import { bearerKey, personForKey } from '@/lib/session';
import { parseHealth } from '@/lib/status';
import { saveHealth } from '@/lib/store';

export async function PUT(request: Request) {
  const person = personForKey(bearerKey(request));
  if (!person) return Response.json({ error: 'Wrong upload key.' }, { status: 401 });
  const health = parseHealth(await request.json().catch(() => null));
  if (!health) return Response.json({ error: 'Not a valid status.' }, { status: 400 });

  await saveHealth(person, health);
  return Response.json({ saved: person });
}
