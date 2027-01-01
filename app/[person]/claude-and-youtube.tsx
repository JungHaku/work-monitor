import { formatDuration } from '@/lib/format';
import type { ClaudeCounts, YouTubeCounts } from '@/lib/totals';

export function ClaudeAndYouTube({ claude, youtube }: { claude?: ClaudeCounts; youtube?: YouTubeCounts }) {
  if (!claude && !youtube) return null;
  const counts: [string, string | number][] = [];
  if (claude) {
    counts.push(
      ['Claude prompts', claude.prompts],
      ['Claude sessions', claude.sessions],
      ['Helper agents', claude.agents],
      ['Claude worked', formatDuration(claude.seconds)],
      ['Of that, while away', formatDuration(claude.awaySeconds)],
    );
  }
  if (youtube) counts.push(['YouTube videos', youtube.videos], ['Videos on screen', formatDuration(youtube.seconds)]);
  return (
    <section>
      <h3>Claude and YouTube</h3>
      <dl className="counts">
        {counts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">
        The prompts and video titles stay on the computer they came from. <a href="work-monitor://details">Open yours</a>
      </p>
    </section>
  );
}
