import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSession, SESSION_COOKIE } from './session.ts';

export async function requireSession(): Promise<void> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isSession(session)) redirect('/login');
}
