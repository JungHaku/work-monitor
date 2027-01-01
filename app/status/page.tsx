import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth';
import { countAttention, getChecks } from '@/lib/checks';
import { PEOPLE } from '@/lib/people';
import type { Check } from '@/lib/status';
import { Header } from '../header';

export const metadata: Metadata = { title: 'Status' };

const SETUP = 'https://github.com/JungHaku/work-monitor#set-up-your-computer';
const ICONS: Record<Check['state'], string> = { ok: '✓', waiting: '–', attention: '!' };
const ORDER: Check['state'][] = ['attention', 'waiting', 'ok'];

export default async function StatusPage() {
  await requireSession();
  const checks = await getChecks();
  const attention = countAttention(checks);
  return (
    <>
      <Header current="status" />
      <main>
        <h1 className="status-lead">
          {attention === 0 ? 'Everything is working.' : `${attention} ${attention === 1 ? 'thing needs' : 'things need'} attention.`}
        </h1>
        <p className="muted">
          This page checks itself. Here’s the <a href={SETUP}>setup guide</a>.
        </p>
        {PEOPLE.map((person) => (
          <section key={person}>
            <h2>{person}</h2>
            <ul className="checks">
              {checks[person]
                .toSorted((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
                .map(({ label, state, status, detail }) => (
                  <li key={label}>
                    <span>{label}</span>
                    <span className={state}>
                      <span aria-hidden="true">{ICONS[state]}</span> {status}
                    </span>
                    {detail && <span className="detail">{detail}</span>}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
