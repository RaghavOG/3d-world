import { NextResponse } from 'next/server';
import { prisma, inMemoryStats } from '@/lib/db';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const playerName = (searchParams.get('playerName') || '').trim().slice(0, 32);

  if (!playerName) {
    return NextResponse.json({ error: 'playerName query param required' }, { status: 400 });
  }

  const summarize = (
    stats: Array<{ gameId: string; matchesWon: number; matchesLost: number; highScore: number; bestStreak: number }>
  ) => {
    const wins = stats.reduce((s, r) => s + r.matchesWon, 0);
    const losses = stats.reduce((s, r) => s + r.matchesLost, 0);
    const played = wins + losses;
    const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
    const bestStreak = stats.reduce((m, r) => Math.max(m, r.bestStreak), 0);
    const topScore = stats.reduce((m, r) => Math.max(m, r.highScore), 0);
    return { wins, losses, winRate, bestStreak, topScore };
  };

  try {
    if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost:5432')) {
      const user = await prisma.user.findUnique({
        where: { username: playerName },
        include: { stats: { orderBy: { highScore: 'desc' } } },
      });

      const stats = (user?.stats || []).map((s) => ({
        gameId: s.gameId,
        matchesWon: s.matchesWon,
        matchesLost: s.matchesLost,
        highScore: s.highScore,
        bestStreak: s.bestStreak,
      }));

      return NextResponse.json({
        success: true,
        data: { playerName, stats, totals: summarize(stats) },
      });
    }
  } catch (dbErr) {
    console.warn('Stats database offline, using memory fallback:', dbErr);
  }

  const local = inMemoryStats.filter((s) => s.playerName === playerName);
  return NextResponse.json({
    success: true,
    fallback: true,
    data: { playerName, stats: local, totals: summarize(local) },
  });
}
