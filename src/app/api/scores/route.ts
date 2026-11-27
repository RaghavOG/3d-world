import { NextResponse } from 'next/server';
import { prisma, inMemoryScores } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { gameId, playerName, score, metadata } = body;

    if (!gameId || !playerName || typeof score !== 'number') {
      return NextResponse.json({ error: 'Missing required score fields' }, { status: 400 });
    }

    // Try saving to PostgreSQL via Prisma
    try {
      if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost:5432')) {
        const record = await prisma.score.create({
          data: {
            gameId,
            score,
            metaData: metadata || {},
            user: {
              connectOrCreate: {
                where: { username: playerName },
                create: { username: playerName },
              },
            },
          },
        });
        return NextResponse.json({ success: true, data: record });
      }
    } catch (dbErr) {
      console.warn('Database offline or unreachable, falling back to local memory store:', dbErr);
    }

    // In-memory fallback
    const localEntry = {
      id: String(Date.now()),
      gameId,
      playerName,
      score,
      createdAt: new Date().toISOString(),
      metadata,
    };
    inMemoryScores.push(localEntry);
    inMemoryScores.sort((a, b) => b.score - a.score);

    return NextResponse.json({ success: true, data: localEntry, fallback: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to record score', details: String(error) }, { status: 500 });
  }
}
