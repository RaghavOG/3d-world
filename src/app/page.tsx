'use client';

import React, { useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { GameCanvas } from '@/components/GameCanvas';
import { GameSelectorModal } from '@/components/GameSelectorModal';
import { LeaderboardModal } from '@/components/LeaderboardModal';
import { GameId } from '@/lib/types';

export default function Home() {
  const [activeGameId, setActiveGameId] = useState<GameId>('tictactoe-3d');
  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);

  return (
    <main className="relative w-full h-full min-h-screen overflow-hidden">
      {/* Top Navbar */}
      <Navbar
        currentGameTitle="3D Tic-Tac-Toe"
        onOpenGames={() => setIsGamesOpen(true)}
        onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
        onResetGame={() => {
          // Triggers canvas reset through custom event or state
          window.dispatchEvent(new CustomEvent('omniplay:reset'));
        }}
      />

      {/* 3D Interactive Game Arena */}
      <GameCanvas />

      {/* Modals */}
      <GameSelectorModal
        isOpen={isGamesOpen}
        onClose={() => setIsGamesOpen(false)}
        activeGameId={activeGameId}
        onSelectGame={(id) => setActiveGameId(id)}
      />

      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        currentGameTitle="3D Tic-Tac-Toe"
      />
    </main>
  );
}
