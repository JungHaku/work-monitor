import { formatClock, formatDuration, minutesInto } from '@/lib/format';
import type { Person } from '@/lib/people';
import type { Stretch, Timeline } from '@/lib/totals';

const DAY = 24 * 60;
const HOURS_PER_LABEL = 4;
const TOP_STRETCHES = 8;

const period = ({ start, end }: Stretch) =>
  start === end ? formatClock(start) : `${formatClock(start)} to ${formatClock(end)}`;

export function TimelineSection({ person, timeline }: { person: Person; timeline: Timeline }) {
  const { dayStart, stretches } = timeline;
  if (stretches.length === 0) return null;

  const firstHour = Number(dayStart.slice(0, 2));
  const labels = Array.from({ length: 24 / HOURS_PER_LABEL + 1 }, (_, i) => {
    const hour = (firstHour + i * HOURS_PER_LABEL) % 24;
    return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
  });
  return (
    <section>
      <h3>When {person} was active</h3>
      <div className="strip" role="img" aria-label="Timeline of the day. The table below has the same times.">
        {stretches.map((stretch) => {
          const from = minutesInto(dayStart, stretch.start);
          // A stretch that runs to the very end of the day ends where the next day starts.
          const to = stretch.start === stretch.end ? from : minutesInto(dayStart, stretch.end) || DAY;
          return (
            <span
              key={from}
              title={`${period(stretch)}: ${formatDuration(stretch.seconds)} active`}
              style={{ left: `${(from / DAY) * 100}%`, width: `${((to - from) / DAY) * 100}%` }}
            />
          );
        })}
      </div>
      <div className="hours" aria-hidden="true">
        {labels.map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>
      <Stretches stretches={stretches.slice(0, TOP_STRETCHES)} />
      {stretches.length > TOP_STRETCHES && (
        <details>
          <summary>{stretches.length - TOP_STRETCHES} more</summary>
          <Stretches stretches={stretches.slice(TOP_STRETCHES)} />
        </details>
      )}
    </section>
  );
}

function Stretches({ stretches }: { stretches: Stretch[] }) {
  return (
    <table className="stretches">
      <thead>
        <tr>
          <th>Stretch</th>
          <th>Mostly in</th>
          <th>Active</th>
        </tr>
      </thead>
      <tbody>
        {stretches.map((stretch) => (
          <tr key={stretch.start}>
            <td>{period(stretch)}</td>
            <td>
              {stretch.app} ({formatDuration(stretch.appSeconds)})
            </td>
            <td>{formatDuration(stretch.seconds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
