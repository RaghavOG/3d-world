export type GameId = 
  | 'tictactoe-3d'
  | 'wwe-fighters'
  | 'connect4-3d'
  | 'tower-stacker'
  | 'air-hockey'
  | 'darts-501'
  | 'mini-golf'
  | 'bowling'
  | 'basketball'
  | 'cornhole'
  | 'chess-3d'
  | 'pool-8ball'
  | 'table-tennis'
  | 'jenga-tower'
  | 'labyrinth'
  | 'carrom';

export interface GameInfo {
  id: GameId;
  title: string;
  category: 'Tabletop' | 'Target & Alley' | 'Sports & Physics' | 'Combat & Action';
  difficulty: 'Easy' | 'Medium' | 'Advanced';
  status: 'Playable' | 'In Development' | 'Planned';
  description: string;
  icon: string;
}

export type PlayerSymbol = 'X' | 'O' | null;

export type GameMode = 'vs-ai' | 'pass-and-play' | 'online';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

export interface ScorePayload {
  gameId: string;
  userId?: string;
  playerName: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  score: number;
  createdAt: string;
  metadata?: Record<string, unknown>;
}
