import { redirect } from 'next/navigation';
import { PEOPLE } from '@/lib/people';

export default function Home() {
  redirect(`/${PEOPLE[0]}`);
}
