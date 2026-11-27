'use client';

import React, { useState } from 'react';
import { Volume2, VolumeX, Trophy, Grid, RotateCcw, Sparkles } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface NavbarProps {
  onOpenGames: () => void;
  onOpenLeaderboard: () => void;
  onResetGame: () => void;
  currentGameTitle: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenGames,
  onOpenLeaderboard,
  onResetGame,
  currentGameTitle,
}) => {
  const [soundEnabled, setSoundEnabled] = useState(true);

  const toggleSound = () => {
    const next = !soundEnabled;
    soundEngine.enabled = next;
    setSoundEnabled(next);
    if (next) soundEngine.playPlace('X');
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-4 py-3 pointer-events-none">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        {/* Left: Brand & Game Switcher */}
        <div className="flex items-center gap-3 pointer-events-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-white/10 shadow-lg">
            <span className="flex h-2.5 w-2.5 rounded-full bg-lounge-accent animate-pulse" />
            <span className="font-bold tracking-wider text-sm bg-gradient-to-r from-lounge-accent to-emerald-400 bg-clip-text text-transparent">
              OMNIPLAY 3D
            </span>
          </div>

          <button
            onClick={onOpenGames}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-xs font-medium text-slate-200 shadow-md"
          >
            <Grid className="w-3.5 h-3.5 text-lounge-accent" />
            <span className="hidden sm:inline">Game:</span>
            <span className="font-semibold text-white">{currentGameTitle}</span>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={onResetGame}
            title="Restart Match"
            className="p-2 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-slate-300 hover:text-white shadow-md"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenLeaderboard}
            title="Leaderboard"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-xs font-medium text-amber-400 shadow-md"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ranks</span>
          </button>

          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
            className="p-2 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-slate-300 hover:text-white shadow-md"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-lounge-accent" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
