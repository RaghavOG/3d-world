import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/**
 * In-memory fallback for local development or when a remote PostgreSQL/MongoDB
 * instance is not yet provisioned. Ensures the app is 100% playable out of the box!
 */
export interface LocalScoreRecord {
  id: string;
  gameId: string;
  playerName: string;
  score: number;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export const inMemoryScores: LocalScoreRecord[] = [
  { id: '1', gameId: 'tictactoe-3d', playerName: 'GrandMaster_AI', score: 950, createdAt: new Date().toISOString() },
  { id: '2', gameId: 'tictactoe-3d', playerName: 'Alex_V', score: 820, createdAt: new Date().toISOString() },
  { id: '3', gameId: 'tictactoe-3d', playerName: 'CyberKnight', score: 710, createdAt: new Date().toISOString() },
];
