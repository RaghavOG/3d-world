'use client';

import React, { useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { WorldCanvas } from '@/components/WorldCanvas';
import { GameCanvas } from '@/components/GameCanvas';
import { GameSelectorModal } from '@/components/GameSelectorModal';
import { LeaderboardModal } from '@/components/LeaderboardModal';
import { GameId } from '@/lib/types';
import { ArrowLeft, Compass, Eye } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

export default function Home() {
  // 'world' = 3D Roaming Virtual Lounge; 'game' = In-game 3D arena
  const [viewMode, setViewMode] = useState<'world' | 'game'>('world');
  const [activeGameId, setActiveGameId] = useState<GameId>('tictactoe-3d');
  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);

  const handleLaunchGame = (gameId: GameId) => {
    setActiveGameId(gameId);
    setViewMode('game');
  };

  const handleReturnToLounge = () => {
    soundEngine.playThud(0.2, 160);
    setViewMode('world');
  };

  return (
    <main className="relative w-full h-full min-h-screen overflow-hidden bg-lounge-900">
      {/* Top Navbar */}
      <Navbar
        currentGameTitle={viewMode === 'world' ? '3D Roaming Lounge' : '3D Tic-Tac-Toe'}
        onOpenGames={() => setIsGamesOpen(true)}
        onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
        onResetGame={() => {
          if (viewMode === 'game') {
            window.dispatchEvent(new CustomEvent('omniplay:reset'));
          }
        }}
      />

      {/* Main Viewport: Either 3D Roaming World or Specific Game */}
      {viewMode === 'world' ? (
        <WorldCanvas onLaunchGame={handleLaunchGame} />
      ) : (
        <div className="relative w-full h-full min-h-screen">
          {/* Back to 3D World Lounge Button */}
          <button
            onClick={handleReturnToLounge}
            className="fixed top-16 left-4 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-lounge-800/90 hover:bg-lounge-800 active:scale-95 backdrop-blur-md border border-white/10 text-xs font-bold text-slate-200 hover:text-white shadow-xl transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            <span>Exit to 3D Lounge</span>
          </button>

          <GameCanvas />
        </div>
      )}

      {/* Modals */}
      <GameSelectorModal
        isOpen={isGamesOpen}
        onClose={() => setIsGamesOpen(false)}
        activeGameId={activeGameId}
        onSelectGame={(id) => {
          setActiveGameId(id);
          setViewMode('game');
        }}
      />

      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        currentGameTitle={viewMode === 'world' ? 'OmniPlay Global Ranks' : '3D Tic-Tac-Toe'}
      />
    </main>
  );
}
