// The date shown in Settings as "Song list updated": the day the song data files last changed.
// Read from git when the build runs. A shallow checkout (the deploy workflow clones one commit) has no history,
// so there it is the day of that commit, which is the day of the deploy. Never a made-up date: with no git, it is the build day.
import { execFileSync } from 'node:child_process';

const DATA_FILES = ['data/songs.csv', 'data/artists.csv', 'data/aliases.csv'];

export function dataUpdatedDate(): string {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...DATA_FILES], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch {
    // no git here: use the build day below
  }
  return new Date().toISOString().slice(0, 10);
}
