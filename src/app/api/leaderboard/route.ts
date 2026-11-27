import { NextResponse } from 'next/server';
import { prisma, inMemoryScores } from '@/lib/db';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const gameId = searchParams.get('gameId') || 'tictactoe-3d';

  try {
    if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost:5432')) {
      const topScores = await prisma.score.findMany({
        where: { gameId },
        orderBy: { score: 'desc' },
        take: 20,
        include: { user: { select: { username: true } } },
      });

      if (topScores.length > 0) {
        const formatted = topScores.map((s) => ({
          id: s.id,
          playerName: s.user.username,
          score: s.score,
          createdAt: s.createdAt.toISOString(),
          metadata: s.metaData,
        }));
        return NextResponse.json({ success: true, data: formatted });
      }
    }
  } catch (dbErr) {
    console.warn('Database offline, using memory fallback:', dbErr);
  }

  // Fallback
  const filtered = inMemoryScores
    .filter((s) => s.gameId === gameId)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  return NextResponse.json({ success: true, data: filtered, fallback: true });
}
