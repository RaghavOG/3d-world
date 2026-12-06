'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Volume2, VolumeX, Trophy, Grid, RotateCcw, User, Bot } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface NavbarProps {
  onOpenGames: () => void;
  onOpenLeaderboard: () => void;
  onResetGame: () => void;
  onOpenNameModal: () => void;
  playerName: string;
  currentGameTitle: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenGames,
  onOpenLeaderboard,
  onResetGame,
  onOpenNameModal,
  playerName,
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
    <header className="fixed top-0 left-0 right-0 z-50 px-2.5 sm:px-4 py-2 sm:py-3 pointer-events-none">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
        {/* Left: Brand & Game Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-3 pointer-events-auto shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-white/10 shadow-lg">
            <span className="flex h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-lounge-accent animate-pulse" />
            <span className="font-bold tracking-wider text-xs sm:text-sm bg-gradient-to-r from-lounge-accent to-emerald-400 bg-clip-text text-transparent">
              IRAYA<span className="hidden xs:inline"> 3D</span>
            </span>
          </div>

          <button
            onClick={onOpenGames}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-xs font-medium text-slate-200 shadow-md max-w-[130px] sm:max-w-none"
          >
            <Grid className="w-3.5 h-3.5 text-lounge-accent shrink-0" />
            <span className="hidden sm:inline">Game:</span>
            <span className="font-semibold text-white truncate text-[11px] sm:text-xs">{currentGameTitle}</span>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            onClick={onOpenNameModal}
            title="Set or change display name"
            className="flex items-center gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-xs font-medium text-cyan-300 shadow-md max-w-[96px] sm:max-w-[140px]"
          >
            <User className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
            <span className="truncate text-[11px] sm:text-xs font-semibold">
              {playerName || 'Guest'}
            </span>
          </button>

          <button
            onClick={onResetGame}
            title="Restart Match"
            className="p-1.5 sm:p-2 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-slate-300 hover:text-white shadow-md"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <Link
            href="/mcp"
            target="_blank"
            rel="noopener noreferrer"
            title="Open MCP Command Center in a new tab"
            className="flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-2xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 active:scale-95 transition-all backdrop-blur-md border border-fuchsia-500/30 text-xs font-semibold text-fuchsia-300 shadow-md"
          >
            <Bot className="w-3.5 h-3.5" />
            <span className="hidden md:inline">MCP</span>
          </Link>

          <button
            onClick={onOpenLeaderboard}
            title="Leaderboard"
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-xs font-medium text-amber-400 shadow-md"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ranks</span>
          </button>

          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
            className="p-1.5 sm:p-2 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all backdrop-blur-md border border-white/10 text-slate-300 hover:text-white shadow-md"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-lounge-accent" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
