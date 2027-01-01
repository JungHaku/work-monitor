import { parseAdvice } from '@/lib/advice';
import { bearerKey, personForKey } from '@/lib/session';
import { saveAdvice } from '@/lib/store';

export async function PUT(request: Request) {
  const person = personForKey(bearerKey(request));
  if (!person) return Response.json({ error: 'Wrong upload key.' }, { status: 401 });
  const advice = parseAdvice(await request.json().catch(() => null));
  if (!advice) return Response.json({ error: 'Not valid advice.' }, { status: 400 });

  await saveAdvice(person, advice);
  return Response.json({ saved: `${person} ${advice.date}` });
}
