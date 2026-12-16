import { GameId } from './types';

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

export async function submitGameScore(
  gameId: GameId,
  score: number,
  metadata?: Record<string, unknown>
): Promise<boolean> {
  if (typeof window === 'undefined' || !Number.isFinite(score) || score <= 0) return false;
  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameId,
        playerName: getSavedPlayerName(),
        score: Math.round(score),
        metadata,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
