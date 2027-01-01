import type { Advice } from '@/lib/advice';
import { formatAgo } from '@/lib/format';

export function AdviceSection({ advice: { at, days, workedOn, advice } }: { advice: Advice }) {
  return (
    <section className="advice">
      <h3>What to do better</h3>
      <ol>
        {advice.map(({ action, reason }) => (
          <li key={action}>
            <b>{action}</b>
            <span>{reason}</span>
          </li>
        ))}
      </ol>
      <h3 className="worked-on">What the time went to</h3>
      <p>{workedOn.join(' · ')}</p>
      <p className="muted">
        Claude’s take on {days === 1 ? '1 day' : `the last ${days} days with activity`}, written {formatAgo(at)}. It can get things wrong.
      </p>
    </section>
  );
}
