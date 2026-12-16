import { NextResponse } from 'next/server';
import { prisma, inMemoryScores, inMemoryStats, MAX_SCORE_BY_GAME } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { gameId, playerName, score, metadata, outcome } = body;

    if (!gameId || typeof gameId !== 'string' || !playerName || typeof playerName !== 'string' || typeof score !== 'number' || !Number.isFinite(score)) {
      return NextResponse.json({ error: 'Missing required score fields' }, { status: 400 });
    }

    const cleanName = playerName.trim().slice(0, 32);
    const maxAllowed = MAX_SCORE_BY_GAME[gameId];
    if (!cleanName || maxAllowed === undefined) {
      return NextResponse.json({ error: 'Invalid playerName or unknown gameId' }, { status: 400 });
    }

    const cleanScore = Math.round(score);
    if (cleanScore < 0 || cleanScore > maxAllowed) {
      return NextResponse.json(
        { error: `Score ${cleanScore} out of bounds for ${gameId} (0..${maxAllowed})` },
        { status: 400 }
      );
    }

    const resolvedOutcome: 'win' | 'loss' | 'draw' =
      outcome === 'win' || outcome === 'loss' || outcome === 'draw'
        ? outcome
        : cleanScore > 0
        ? 'win'
        : 'draw';

    const metaObj = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {};
    const incomingStreak =
      typeof metaObj.streak === 'number' && Number.isFinite(metaObj.streak)
        ? Math.max(0, Math.min(100, Math.round(metaObj.streak)))
        : resolvedOutcome === 'win'
        ? 1
        : 0;

    // Try saving to PostgreSQL via Prisma
    try {
      if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost:5432')) {
        const user = await prisma.user.upsert({
          where: { username: cleanName },
          create: { username: cleanName },
          update: {},
        });

        let scoreRecord = null;
        if (cleanScore > 0) {
          scoreRecord = await prisma.score.create({
            data: {
              gameId,
              score: cleanScore,
              metaData: JSON.parse(JSON.stringify(metaObj)),
              userId: user.id,
            },
          });
        }

        const existingStat = await prisma.userGameStat.findUnique({
          where: { userId_gameId: { userId: user.id, gameId } },
        });

        const nextWon = (existingStat?.matchesWon ?? 0) + (resolvedOutcome === 'win' ? 1 : 0);
        const nextLost = (existingStat?.matchesLost ?? 0) + (resolvedOutcome === 'loss' ? 1 : 0);
        const nextHigh = Math.max(existingStat?.highScore ?? 0, cleanScore);
        const nextStreak = Math.max(existingStat?.bestStreak ?? 0, incomingStreak);

        const statRecord = await prisma.userGameStat.upsert({
          where: { userId_gameId: { userId: user.id, gameId } },
          create: {
            userId: user.id,
            gameId,
            matchesWon: resolvedOutcome === 'win' ? 1 : 0,
            matchesLost: resolvedOutcome === 'loss' ? 1 : 0,
            highScore: cleanScore,
            bestStreak: incomingStreak,
          },
          update: {
            matchesWon: nextWon,
            matchesLost: nextLost,
            highScore: nextHigh,
            bestStreak: nextStreak,
          },
        });

        return NextResponse.json({ success: true, data: scoreRecord ?? statRecord, stat: statRecord });
      }
    } catch (dbErr) {
      console.warn('Database offline or unreachable, falling back to local memory store:', dbErr);
    }

    // In-memory fallback
    let localEntry = null;
    if (cleanScore > 0) {
      localEntry = {
        id: String(Date.now()),
        gameId,
        playerName: cleanName,
        score: cleanScore,
        createdAt: new Date().toISOString(),
        metadata: metaObj,
      };
      inMemoryScores.push(localEntry);
      inMemoryScores.sort((a, b) => b.score - a.score);
    }

    let stat = inMemoryStats.find((s) => s.playerName === cleanName && s.gameId === gameId);
    if (!stat) {
      stat = { playerName: cleanName, gameId, matchesWon: 0, matchesLost: 0, highScore: 0, bestStreak: 0 };
      inMemoryStats.push(stat);
    }
    if (resolvedOutcome === 'win') stat.matchesWon += 1;
    if (resolvedOutcome === 'loss') stat.matchesLost += 1;
    stat.highScore = Math.max(stat.highScore, cleanScore);
    stat.bestStreak = Math.max(stat.bestStreak, incomingStreak);

    return NextResponse.json({ success: true, data: localEntry ?? stat, stat, fallback: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to record score', details: String(error) }, { status: 500 });
  }
}
