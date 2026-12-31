import type { Metadata } from 'next';
import { signIn } from '../actions';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { wrong } = await searchParams;
  return (
    <main className="login">
      <h1>work-monitor</h1>
      <form action={signIn}>
        <label htmlFor="password">Shared password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-describedby={wrong ? 'wrong' : undefined}
          autoFocus
          required
        />
        {wrong && (
          <p id="wrong" role="alert">
            That password isn’t right. Try again.
          </p>
        )}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
