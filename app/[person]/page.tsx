import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { formatAgo, formatDate, formatDuration, shiftDate } from '@/lib/format';
import { isPerson, type Person } from '@/lib/people';
import { getAdvice, getDays, getEntry, getHealth, listDates } from '@/lib/store';
import type { Item, Totals } from '@/lib/totals';
import { Header } from '../header';
import { AdviceSection } from './advice';
import { ClaudeAndYouTube } from './claude-and-youtube';
import { SummarizeButton } from './summarize-button';
import { TimelineSection } from './timeline';

const RECENT_DAYS = 14;
const TOP_ITEMS = 10;

export async function generateMetadata({ params }: PageProps<'/[person]'>): Promise<Metadata> {
  return { title: `${(await params).person} logs` };
}

export default async function PersonPage({ params, searchParams }: PageProps<'/[person]'>) {
  const { person } = await params;
  if (!isPerson(person)) notFound();
  await requireSession();

  const { day } = await searchParams;
  const dates = await listDates(person);
  const picked = dates.find((date) => date === day);
  const date = picked ?? dates.at(-1);

  return (
    <>
      <Header current={person} />
      <main>
        <h1 className="visually-hidden">{person} logs</h1>
        {date ? <Day person={person} date={date} dates={dates} /> : <NothingYet person={person} />}
      </main>
    </>
  );
}

function NothingYet({ person }: { person: Person }) {
  return (
    <section className="nothing-yet">
      <h2>Nothing from {person} yet</h2>
      <p>This page fills in after the first upload from {person}’s computer.</p>
    </section>
  );
}

async function Day({ person, date, dates }: { person: Person; date: string; dates: string[] }) {
  const latest = dates[dates.length - 1];
  // Show the latest two weeks, or the two weeks up to an older day.
  const last = date > shiftDate(latest, -RECENT_DAYS) ? latest : date;
  const recent = Array.from({ length: RECENT_DAYS }, (_, i) => shiftDate(last, i - RECENT_DAYS + 1));
  const [days, entry, advice, health] = await Promise.all([
    getDays(person, recent),
    getEntry(person, date),
    getAdvice(person, date),
    getHealth(),
  ]);
  const totals = days[recent.indexOf(date)];
  if (!totals) notFound();

  const index = dates.indexOf(date);
  return (
    <>
      <div className="day-heading">
        <h2>{formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
        <DayLink person={person} date={dates[index - 1]} label="Previous day" arrow="←" />
        <DayLink person={person} date={dates[index + 1]} label="Next day" arrow="→" />
      </div>
      <p className="hero">
        {formatDuration(totals.activeSeconds)} <span>active</span>
      </p>
      {date === latest && health[person] && <p className="muted">Updated {formatAgo(health[person].at)}</p>}

      <section className="journal">
        <div className="journal-heading">
          <h3>Journal</h3>
          {entry && !entry.isFinal && <p>Written {formatAgo(entry.at)}</p>}
          {date === latest && <SummarizeButton key={person} person={person} savedAt={entry?.at ?? null} />}
        </div>
        {entry ? (
          entry.text.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)
        ) : (
          <p className="muted">No entry for this day yet.</p>
        )}
      </section>

      {advice && <AdviceSection advice={advice} />}
      {totals.timeline && <TimelineSection person={person} timeline={totals.timeline} />}
      <ClaudeAndYouTube claude={totals.claude} youtube={totals.youtube} />

      <div className="lists">
        <BarList title="Apps" items={totals.apps} total={totals.activeSeconds} empty="No apps recorded." />
        <BarList title="Sites" items={totals.sites} total={totals.activeSeconds} empty="No sites recorded." />
      </div>

      <RecentDays person={person} dates={recent} days={days} selected={date} />
    </>
  );
}

function DayLink({ person, date, label, arrow }: { person: Person; date?: string; label: string; arrow: string }) {
  if (!date) return <span className="day-link" aria-hidden="true">{arrow}</span>;
  return (
    <Link className="day-link" href={`/${person}?day=${date}`} aria-label={label} title={label}>
      {arrow}
    </Link>
  );
}

function BarList({ title, items, total, empty }: { title: string; items: Item[]; total: number; empty: string }) {
  const longest = items[0]?.seconds ?? 0;
  const rows = items.map(({ name, seconds }) => (
    <li key={name} title={`${Math.round((seconds / total) * 100)}% of active time`}>
      <span className="name">{name}</span>
      <span className="value">{formatDuration(seconds)}</span>
      <span className="bar" style={{ width: `${(seconds / longest) * 100}%` }} />
    </li>
  ));
  return (
    <section>
      <h3>{title}</h3>
      {rows.length === 0 && <p className="muted">{empty}</p>}
      <ol className="bars">{rows.slice(0, TOP_ITEMS)}</ol>
      {rows.length > TOP_ITEMS && (
        <details>
          <summary>{rows.length - TOP_ITEMS} more</summary>
          <ol className="bars">{rows.slice(TOP_ITEMS)}</ol>
        </details>
      )}
    </section>
  );
}

type RecentDaysProps = { person: Person; dates: string[]; days: (Totals | null)[]; selected: string };

function RecentDays({ person, dates, days, selected }: RecentDaysProps) {
  const longest = Math.max(...days.map((day) => day?.activeSeconds ?? 0));
  return (
    <section>
      <h3>Active time, last {RECENT_DAYS} days</h3>
      <ol className="columns">
        {dates.map((date, i) => {
          const seconds = days[i]?.activeSeconds;
          const dayNumber = formatDate(date, { day: 'numeric' });
          if (!seconds) {
            return (
              <li key={date}>
                <span className="column" aria-hidden="true">
                  <span className="plot" />
                  {dayNumber}
                </span>
              </li>
            );
          }
          return (
            <li key={date}>
              <Link
                className="column"
                href={`/${person}?day=${date}`}
                aria-current={date === selected ? 'date' : undefined}
                aria-label={`${formatDate(date, { month: 'long', day: 'numeric' })}: ${formatDuration(seconds)} active`}
              >
                <span className="plot">
                  <span className="amount">{formatDuration(seconds)}</span>
                  <span className="fill" style={{ height: `${(seconds / longest) * 100}%` }} />
                </span>
                {dayNumber}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
