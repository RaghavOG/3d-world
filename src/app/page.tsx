'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Navbar } from '@/components/Navbar';
import { GameSelectorModal, CATALOG } from '@/components/GameSelectorModal';
import { LeaderboardModal } from '@/components/LeaderboardModal';
import { NamePromptModal } from '@/components/NamePromptModal';
import { GameId } from '@/lib/types';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';

const ArenaLoader = ({ label }: { label: string }) => (
  <div className="w-full h-full min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white gap-4">
    <div className="p-4 rounded-3xl bg-slate-900 border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 flex flex-col items-center gap-3 min-w-[240px]">
      <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
      <p className="text-sm font-black tracking-wider uppercase">{label}</p>
      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 animate-pulse" />
      </div>
    </div>
  </div>
);

const WorldCanvas = dynamic(
  () => import('@/components/WorldCanvas').then((m) => m.WorldCanvas),
  { ssr: false, loading: () => <ArenaLoader label="Loading IRAYA 3D World..." /> }
);
const GameCanvas = dynamic(
  () => import('@/components/GameCanvas').then((m) => m.GameCanvas),
  { ssr: false, loading: () => <ArenaLoader label="Loading 3D Tic-Tac-Toe..." /> }
);
const WWECombatCanvas = dynamic(
  () => import('@/components/WWECombatCanvas').then((m) => m.WWECombatCanvas),
  { ssr: false, loading: () => <ArenaLoader label="Entering WWE Arena..." /> }
);
const Connect4Canvas = dynamic(
  () => import('@/components/Connect4Canvas').then((m) => m.Connect4Canvas),
  { ssr: false, loading: () => <ArenaLoader label="Loading 3D Connect 4..." /> }
);
const ArcadeGameCanvas = dynamic(
  () => import('@/components/ArcadeGameCanvas').then((m) => m.ArcadeGameCanvas),
  { ssr: false, loading: () => <ArenaLoader label="Loading 3D Game Arena..." /> }
);

export default function Home() {
  const [viewMode, setViewMode] = useState<'world' | 'game'>('world');
  const [activeGameId, setActiveGameId] = useState<GameId>('wwe-fighters');
  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  // Invite links look like /?join=ABCDE or /?join=ABCDE&game=chess-3d
  const [joinCode, setJoinCode] = useState<string | undefined>(undefined);
  const [cityJoinCode, setCityJoinCode] = useState<string | undefined>(undefined);

  useEffect(() => {
    mcpBridge.start();
    return () => mcpBridge.stop();
  }, []);

  useEffect(() => {
    mcpBridge.setNav(
      viewMode,
      activeGameId,
      (gameId) => {
        setActiveGameId(gameId);
        setViewMode('game');
      },
      () => {
        setJoinCode(undefined);
        setViewMode('world');
      }
    );
  }, [viewMode, activeGameId]);

  useEffect(() => {
    const readCookie = (key: string): string => {
      const match = document.cookie.match(new RegExp(`(?:^|; )${key}=([^;]*)`));
      return match ? decodeURIComponent(match[1]) : '';
    };

    let savedName = '';
    let prompted = false;
    try {
      savedName =
        localStorage.getItem('iraya_player_name') ||
        localStorage.getItem('omniplay_player_name') ||
        readCookie('iraya_player_name') ||
        '';
      prompted =
        localStorage.getItem('iraya_name_prompted') === '1' ||
        localStorage.getItem('omniplay_name_prompted') === '1' ||
        readCookie('iraya_name_prompted') === '1';

      if (savedName) {
        localStorage.setItem('iraya_player_name', savedName);
        localStorage.setItem('iraya_name_prompted', '1');
      } else if (prompted) {
        localStorage.setItem('iraya_name_prompted', '1');
      }
    } catch {
      savedName = readCookie('iraya_player_name');
      prompted = readCookie('iraya_name_prompted') === '1';
    }

    if (savedName) setPlayerName(savedName);

    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    const requestedGame = params.get('game');
    if (code) {
      window.history.replaceState(null, '', window.location.pathname);
      if (requestedGame === 'city') {
        setCityJoinCode(code);
        setViewMode('world');
      } else {
        const targetGame: GameId =
          requestedGame && CATALOG.some((g) => g.id === requestedGame)
            ? (requestedGame as GameId)
            : 'wwe-fighters';
        setJoinCode(code);
        setActiveGameId(targetGame);
        setViewMode('game');
      }
    } else if (!prompted && !savedName) {
      setIsNameModalOpen(true);
    }
  }, []);

  const persistNamePrefs = (name: string | null) => {
    const maxAge = 60 * 60 * 24 * 365;
    try {
      if (name) {
        localStorage.setItem('iraya_player_name', name);
        document.cookie = `iraya_player_name=${encodeURIComponent(name)}; max-age=${maxAge}; path=/; SameSite=Lax`;
      } else if (name === '') {
        localStorage.removeItem('iraya_player_name');
        document.cookie = `iraya_player_name=; max-age=0; path=/; SameSite=Lax`;
      }
      localStorage.setItem('iraya_name_prompted', '1');
      document.cookie = `iraya_name_prompted=1; max-age=${maxAge}; path=/; SameSite=Lax`;
    } catch {
      document.cookie = `iraya_name_prompted=1; max-age=${maxAge}; path=/; SameSite=Lax`;
    }
  };

  const handleSaveName = (name: string) => {
    setPlayerName(name);
    persistNamePrefs(name);
    setIsNameModalOpen(false);
  };

  const handleSkipName = () => {
    persistNamePrefs(null);
    setIsNameModalOpen(false);
  };

  const handleLaunchGame = useCallback((gameId: GameId) => {
    setActiveGameId(gameId);
    setViewMode('game');
  }, []);

  const handleReturnToLounge = () => {
    soundEngine.playThud(0.2, 160);
    setJoinCode(undefined);
    setViewMode('world');
  };

  const getGameTitle = () => {
    if (viewMode === 'world') return '3D City & Drive';
    return CATALOG.find((g) => g.id === activeGameId)?.title || '3D Game Arena';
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
            window.dispatchEvent(new CustomEvent('iraya:reset'));
          }
        }}
      />

      {/* Main Viewport */}
      {viewMode === 'world' ? (
        <WorldCanvas
          onLaunchGame={handleLaunchGame}
          playerName={playerName}
          externalOverlayOpen={isGamesOpen || isLeaderboardOpen || isNameModalOpen}
          initialJoinCode={cityJoinCode}
        />
      ) : (
        <div className="relative w-full h-full min-h-screen">
          {/* Back to 3D World Lounge Button */}
          <button
            onClick={handleReturnToLounge}
            className="fixed top-16 left-4 z-[45] flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-lounge-800/90 hover:bg-lounge-800 active:scale-95 backdrop-blur-md border border-white/10 text-xs font-bold text-slate-200 hover:text-white shadow-xl transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            <span>Exit to 3D City</span>
          </button>

          {/* Conditional Game Arena */}
          {activeGameId === 'wwe-fighters' ? (
            <WWECombatCanvas initialJoinCode={joinCode} />
          ) : activeGameId === 'connect4-3d' ? (
            <Connect4Canvas initialJoinCode={joinCode} />
          ) : activeGameId === 'tictactoe-3d' ? (
            <GameCanvas initialJoinCode={joinCode} />
          ) : (
            <ArcadeGameCanvas gameId={activeGameId} initialJoinCode={joinCode} />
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
        activeGameId={activeGameId}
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
