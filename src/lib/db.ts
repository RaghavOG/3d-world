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
 * Per-game maximum realistic scores to block spoofed leaderboard payloads.
 */
export const MAX_SCORE_BY_GAME: Record<string, number> = {
  'wwe-fighters': 2500,
  'tictactoe-3d': 2500,
  'connect4-3d': 3000,
  'tower-stacker': 10000,
  'air-hockey': 2000,
  'darts-501': 1500,
  'mini-golf': 2000,
  bowling: 1500,
  'chess-3d': 3000,
  'pool-8ball': 2500,
  'table-tennis': 2500,
};

/**
 * In-memory fallback for local development or when a remote PostgreSQL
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

export interface LocalStatRecord {
  playerName: string;
  gameId: string;
  matchesWon: number;
  matchesLost: number;
  highScore: number;
  bestStreak: number;
}

export const inMemoryScores: LocalScoreRecord[] = [
  { id: '1', gameId: 'tictactoe-3d', playerName: 'GrandMaster_AI', score: 950, createdAt: new Date().toISOString() },
  { id: '2', gameId: 'tictactoe-3d', playerName: 'Alex_V', score: 820, createdAt: new Date().toISOString() },
  { id: '3', gameId: 'tictactoe-3d', playerName: 'CyberKnight', score: 710, createdAt: new Date().toISOString() },
];

export const inMemoryStats: LocalStatRecord[] = [];
