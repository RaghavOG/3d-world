import type { GameId } from './types';
import { recordArenaWin } from './progression';

export function getSavedPlayerName(): string {
  if (typeof window === 'undefined') return 'Player';
  try {
    return (
      localStorage.getItem('iraya_player_name')?.trim() ||
      localStorage.getItem('omniplay_player_name')?.trim() ||
      'Guest'
    );
  } catch {
    return 'Guest';
  }
}

function nextWinStreak(gameId: GameId, outcome: 'win' | 'loss' | 'draw'): number {
  if (typeof window === 'undefined') return outcome === 'win' ? 1 : 0;
  try {
    const key = `iraya_streak_${gameId}`;
    const cur = Number(localStorage.getItem(key) || '0') || 0;
    const next = outcome === 'win' ? cur + 1 : outcome === 'loss' ? 0 : cur;
    localStorage.setItem(key, String(next));
    return next;
  } catch {
    return outcome === 'win' ? 1 : 0;
  }
}

export async function submitGameScore(
  gameId: GameId,
  score: number,
  metadata?: Record<string, unknown>,
  outcome?: 'win' | 'loss' | 'draw'
): Promise<boolean> {
  if (typeof window === 'undefined' || !Number.isFinite(score) || score < 0) return false;
  const resolvedOutcome: 'win' | 'loss' | 'draw' = outcome ?? (score > 0 ? 'win' : 'draw');
  if (resolvedOutcome === 'draw' && score <= 0) return false;
  if (resolvedOutcome === 'win') recordArenaWin(gameId);

  const streak = nextWinStreak(gameId, resolvedOutcome);
  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameId,
        playerName: getSavedPlayerName(),
        score: Math.round(score),
        outcome: resolvedOutcome,
        metadata: { ...(metadata || {}), streak },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
