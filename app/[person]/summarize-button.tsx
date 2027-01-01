'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const CHECK_EVERY = 4_000;
const GIVE_UP_AFTER = 120_000;
const SETUP = 'https://github.com/JungHaku/work-monitor#summarize-today';

/**
 * Opens the Summarize Today app on this computer, which has Claude write the
 * entry with its owner's own subscription. The page then checks for the new entry.
 * Entries also update by themselves; this is for not waiting.
 */
export function SummarizeButton({ person, savedAt }: { person: string; savedAt: number | null }) {
  const router = useRouter();
  const [pressed, setPressed] = useState<{ savedAt: number | null } | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const isDone = pressed !== null && pressed.savedAt !== savedAt;
  const isWaiting = pressed !== null && !isDone && !gaveUp;

  useEffect(() => {
    if (!isWaiting) return;
    const check = setInterval(() => router.refresh(), CHECK_EVERY);
    const giveUp = setTimeout(() => setGaveUp(true), GIVE_UP_AFTER);
    return () => {
      clearInterval(check);
      clearTimeout(giveUp);
    };
  }, [isWaiting, router]);

  function press() {
    setPressed({ savedAt });
    setGaveUp(false);
    window.location.href = `work-monitor://summarize?person=${person}`;
  }

  return (
    <>
      <button type="button" onClick={press} disabled={isWaiting}>
        Summarize today
      </button>
      <p role="status">
        {isWaiting && 'Claude is writing it on your computer. This can take a minute.'}
        {isDone && 'Updated.'}
        {gaveUp && !isDone && (
          <>
            Nothing new came back. This only works on {person}’s computer, after <a href={SETUP}>setup</a>.
          </>
        )}
      </p>
    </>
  );
}
