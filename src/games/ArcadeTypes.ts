import { BaseGameEngine } from './GameEngine';
import { AIDifficulty, GameId, GameMode } from '@/lib/types';

export interface ArcadeGameState {
  gameId: GameId;
  headline: string;
  subline: string;
  scorePrimary: number;
  scoreSecondary?: number;
  scoreLabelPrimary: string;
  scoreLabelSecondary?: string;
  isGameOver: boolean;
  winnerText: string | null;
  submitScoreValue: number;
  controlsHint: string;
  supportsDifficulty?: boolean;
  supportsTwoPlayer?: boolean;
  supportsOnline?: boolean;
  primaryActionLabel?: string;
}

export abstract class BaseArcadeEngine extends BaseGameEngine {
  public onArcadeUpdate?: (state: ArcadeGameState) => void;
  public mode: GameMode = 'vs-ai';
  public aiDifficulty: AIDifficulty = 'medium';

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.reset();
  }

  public setDifficulty(diff: AIDifficulty): void {
    this.aiDifficulty = diff;
    this.reset();
  }

  public triggerPrimaryAction(): void {}

  public nudgeControl(_dx: number, _dy: number): void {}
}
