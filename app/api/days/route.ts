import { personForKey } from '@/lib/session';
import { saveDay } from '@/lib/store';
import { parseTotals } from '@/lib/totals';

const MAX_LENGTH = 500_000;

const refuse = (status: number, error: string) => Response.json({ error }, { status });

export async function PUT(request: Request) {
  const key = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const person = personForKey(key);
  if (!person) return refuse(401, 'Wrong upload key.');

  const text = await request.text();
  if (text.length > MAX_LENGTH) return refuse(413, 'Too much data.');

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, 'Not valid JSON.');
  }
  const totals = parseTotals(body);
  if (!totals) return refuse(400, 'Not a valid day of totals.');

  await saveDay(person, totals);
  return Response.json({ saved: totals.date });
}
