'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSession, isPassword, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/session';

export async function signIn(form: FormData): Promise<void> {
  if (!isPassword(String(form.get('password') ?? ''))) redirect('/login?wrong=1');
  (await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  });
  redirect('/');
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}
