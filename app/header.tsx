import Link from 'next/link';
import { countAttention, getChecks } from '@/lib/checks';
import { PEOPLE, type Person } from '@/lib/people';
import { signOut } from './actions';
import { AutoRefresh } from './auto-refresh';

export async function Header({ current }: { current: Person | 'status' }) {
  const attention = countAttention(await getChecks());
  return (
    <header>
      <AutoRefresh />
      <nav aria-label="Pages">
        {PEOPLE.map((name) => (
          <Link key={name} href={`/${name}`} aria-current={name === current ? 'page' : undefined}>
            {name} logs
          </Link>
        ))}
        <Link href="/status" aria-current={current === 'status' ? 'page' : undefined}>
          Status
          {attention > 0 && (
            <span className="count">
              {attention}
              <span className="visually-hidden"> need attention</span>
            </span>
          )}
        </Link>
      </nav>
      <form action={signOut}>
        <button type="submit" className="quiet">
          Sign out
        </button>
      </form>
    </header>
  );
}
