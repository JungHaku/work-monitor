import 'server-only';
import { cache } from 'react';
import { PEOPLE, type Person } from './people.ts';
import { checksFor, journalDay, type Check } from './status.ts';
import { getDays, getEntry, getHealth, listDates } from './store.ts';

/** Everyone's checks, for the Status page and the count next to its link. Read once per page. */
export const getChecks = cache(async (): Promise<Record<Person, Check[]>> => {
  const health = await getHealth();
  const { date } = journalDay();
  const pairs = await Promise.all(
    PEOPLE.map(async (person) => {
      const latest = (await listDates(person)).at(-1);
      const [summary, entry, [totals]] = await Promise.all([
        latest ? getEntry(person, latest) : null,
        getEntry(person, date),
        getDays(person, [date]),
      ]);
      const journal = { isWritten: Boolean(entry?.isFinal), hasTotals: Boolean(totals) };
      return [person, checksFor(person, { health: health[person], summary, journal })] as const;
    }),
  );
  return Object.fromEntries(pairs) as Record<Person, Check[]>;
});

export const countAttention = (checks: Record<Person, Check[]>): number =>
  Object.values(checks).flat().filter((check) => check.state === 'attention').length;
