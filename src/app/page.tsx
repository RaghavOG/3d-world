'use client';

import React, { useEffect, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { WorldCanvas } from '@/components/WorldCanvas';
import { GameCanvas } from '@/components/GameCanvas';
import { WWECombatCanvas } from '@/components/WWECombatCanvas';
import { Connect4Canvas } from '@/components/Connect4Canvas';
import { GameSelectorModal } from '@/components/GameSelectorModal';
import { LeaderboardModal } from '@/components/LeaderboardModal';
import { NamePromptModal } from '@/components/NamePromptModal';
import { GameId } from '@/lib/types';
import { ArrowLeft } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

export default function Home() {
  const [viewMode, setViewMode] = useState<'world' | 'game'>('world');
  const [activeGameId, setActiveGameId] = useState<GameId>('wwe-fighters');
  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  // Invite links look like /?join=ABCDE and drop the visitor straight into that WWE room
  const [joinCode, setJoinCode] = useState<string | undefined>(undefined);

  useEffect(() => {
    const savedName = localStorage.getItem('omniplay_player_name') || '';
    const prompted = localStorage.getItem('omniplay_name_prompted') === '1';
    if (savedName) setPlayerName(savedName);

    const code = new URLSearchParams(window.location.search).get('join');
    if (code) {
      setJoinCode(code);
      window.history.replaceState(null, '', window.location.pathname);
      setActiveGameId('wwe-fighters');
      setViewMode('game');
    } else if (!prompted) {
      setIsNameModalOpen(true);
    }
  }, []);

  const handleSaveName = (name: string) => {
    setPlayerName(name);
    if (name) {
      localStorage.setItem('omniplay_player_name', name);
    } else {
      localStorage.removeItem('omniplay_player_name');
    }
    localStorage.setItem('omniplay_name_prompted', '1');
    setIsNameModalOpen(false);
  };

  const handleSkipName = () => {
    localStorage.setItem('omniplay_name_prompted', '1');
    setIsNameModalOpen(false);
  };

  const handleLaunchGame = (gameId: GameId) => {
    setActiveGameId(gameId);
    setViewMode('game');
  };

  const handleReturnToLounge = () => {
    soundEngine.playThud(0.2, 160);
    setJoinCode(undefined);
    setViewMode('world');
  };

  const getGameTitle = () => {
    if (viewMode === 'world') return '3D City & Drive';
    if (activeGameId === 'wwe-fighters') return '3D WWE Fighters';
    if (activeGameId === 'connect4-3d') return '3D Connect 4';
    if (activeGameId === 'tictactoe-3d') return '3D Tic-Tac-Toe';
    return '3D Game Arena';
  };

  return (
    <main className="relative w-full h-full min-h-screen overflow-hidden bg-lounge-900">
      {/* Top Navbar */}
      <Navbar
        currentGameTitle={getGameTitle()}
        playerName={playerName}
        onOpenNameModal={() => setIsNameModalOpen(true)}
        onOpenGames={() => setIsGamesOpen(true)}
        onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
        onResetGame={() => {
          if (viewMode === 'game') {
            window.dispatchEvent(new CustomEvent('omniplay:reset'));
          }
        }}
      />

      {/* Main Viewport */}
      {viewMode === 'world' ? (
        <WorldCanvas onLaunchGame={handleLaunchGame} playerName={playerName} />
      ) : (
        <div className="relative w-full h-full min-h-screen">
          {/* Back to 3D World Lounge Button */}
          <button
            onClick={handleReturnToLounge}
            className="fixed top-16 left-4 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-lounge-800/90 hover:bg-lounge-800 active:scale-95 backdrop-blur-md border border-white/10 text-xs font-bold text-slate-200 hover:text-white shadow-xl transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            <span>Exit to 3D City</span>
          </button>

          {/* Conditional Game Arena */}
          {activeGameId === 'wwe-fighters' ? (
            <WWECombatCanvas initialJoinCode={joinCode} />
          ) : activeGameId === 'connect4-3d' ? (
            <Connect4Canvas />
          ) : (
            <GameCanvas />
          )}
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
        currentGameTitle={getGameTitle()}
      />

      <NamePromptModal
        isOpen={isNameModalOpen}
        initialName={playerName}
        onSave={handleSaveName}
        onSkip={handleSkipName}
      />
    </main>
  );
}
