import { isPerson, PEOPLE } from '@/lib/people';
import { bearerKey, isJournalKey, personForKey } from '@/lib/session';
import { getDays, getEntry, saveEntry } from '@/lib/store';
import { isDate } from '@/lib/totals';

const MAX_ENTRY = 5000;

const refuse = (status: number, error: string) => Response.json({ error }, { status });

export async function GET(request: Request) {
  if (!isJournalKey(bearerKey(request))) return refuse(401, 'Wrong journal key.');
  const date = new URL(request.url).searchParams.get('date');
  if (!isDate(date)) return refuse(400, 'Add a date like ?date=2026-12-31.');

  const people = await Promise.all(
    PEOPLE.map(async (person) => {
      const [[day], entry] = await Promise.all([getDays(person, [date]), getEntry(person, date)]);
      // The journal is about what the time went to, so it isn't told when someone was active.
      const totals = day && { ...day, timeline: undefined };
      return [person, { totals, entry }] as const;
    }),
  );
  return Response.json({ date, people: Object.fromEntries(people) });
}

/** The journal key can save anyone's entry. An upload key can only save its owner's. */
export async function PUT(request: Request) {
  const key = bearerKey(request);
  const owner = personForKey(key);
  if (!owner && !isJournalKey(key)) return refuse(401, 'Wrong key.');
  const { person, date, entry } = (await request.json().catch(() => null)) ?? {};
  if (typeof person !== 'string' || !isPerson(person)) return refuse(400, 'Unknown person.');
  if (owner && owner !== person) return refuse(403, `This key can only write to ${owner}'s page.`);
  if (!isDate(date)) return refuse(400, 'Not a valid date.');
  if (typeof entry !== 'string' || !entry.trim() || entry.length > MAX_ENTRY) {
    return refuse(400, `An entry needs 1 to ${MAX_ENTRY} characters.`);
  }
  const [totals] = await getDays(person, [date]);
  if (!totals) return refuse(404, `${person} has no totals for ${date}.`);

  // Upload keys summarize a day that's still going. The journal key finishes it.
  await saveEntry(person, date, { text: entry.trim(), at: Date.now(), isFinal: !owner });
  return Response.json({ saved: `${person} ${date}` });
}
