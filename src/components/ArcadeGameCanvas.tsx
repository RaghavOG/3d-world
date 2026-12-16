'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BaseArcadeEngine, ArcadeGameState } from '@/games/ArcadeTypes';
import { AIDifficulty, GameId, GameMode } from '@/lib/types';
import { Bot, Users, Sparkles, RefreshCw, Trophy, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Play, Globe } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { submitGameScore } from '@/lib/scoreClient';
import { useOnlineRoom } from '@/lib/useOnlineRoom';
import { OnlineRoomModal } from './OnlineRoomModal';
import type { Chess3D } from '@/games/chess/Chess3D';
import type { Pool8Ball3D } from '@/games/pool/Pool8Ball3D';

interface ArcadeGameCanvasProps {
  gameId: GameId;
  initialJoinCode?: string;
}

async function createEngineForGame(gameId: GameId): Promise<BaseArcadeEngine> {
  switch (gameId) {
    case 'tower-stacker': {
      const { TowerStacker3D } = await import('@/games/towerstacker/TowerStacker3D');
      return new TowerStacker3D();
    }
    case 'air-hockey': {
      const { AirHockey3D } = await import('@/games/airhockey/AirHockey3D');
      return new AirHockey3D();
    }
    case 'darts-501': {
      const { Darts501_3D } = await import('@/games/darts/Darts501_3D');
      return new Darts501_3D();
    }
    case 'mini-golf': {
      const { MiniGolf3D } = await import('@/games/minigolf/MiniGolf3D');
      return new MiniGolf3D();
    }
    case 'bowling': {
      const { Bowling3D } = await import('@/games/bowling/Bowling3D');
      return new Bowling3D();
    }
    case 'chess-3d': {
      const { Chess3D } = await import('@/games/chess/Chess3D');
      return new Chess3D();
    }
    case 'pool-8ball': {
      const { Pool8Ball3D } = await import('@/games/pool/Pool8Ball3D');
      return new Pool8Ball3D();
    }
    case 'table-tennis': {
      const { TableTennis3D } = await import('@/games/tabletennis/TableTennis3D');
      return new TableTennis3D();
    }
    default: {
      const { TowerStacker3D } = await import('@/games/towerstacker/TowerStacker3D');
      return new TowerStacker3D();
    }
  }
}

export const ArcadeGameCanvas: React.FC<ArcadeGameCanvasProps> = ({ gameId, initialJoinCode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BaseArcadeEngine | null>(null);
  const submittedRef = useRef(false);

  const [mode, setMode] = useState<GameMode>(initialJoinCode ? 'online' : 'vs-ai');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium');
  const modeRef = useRef(mode);
  const diffRef = useRef(difficulty);
  modeRef.current = mode;
  diffRef.current = difficulty;

  const online = useOnlineRoom({
    initialJoinCode,
    onConnected: (role) => {
      setMode('online');
      const eng = engineRef.current;
      if (!eng) return;
      if (gameId === 'chess-3d') {
        (eng as Chess3D).localSide = role === 'host' ? 'w' : 'b';
      } else if (gameId === 'pool-8ball') {
        (eng as Pool8Ball3D).localPlayerNum = role === 'host' ? 1 : 2;
      }
      eng.setMode('online');
    },
    onMessage: (msg) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (msg.type === 'chess_move' && gameId === 'chess-3d' && msg.move) {
        (eng as Chess3D).applyRemoteMove(msg.move as { fr: number; fc: number; tr: number; tc: number });
      } else if (msg.type === 'pool_shoot' && gameId === 'pool-8ball' && typeof msg.aimAngle === 'number' && typeof msg.shotPower === 'number') {
        (eng as Pool8Ball3D).applyRemoteShot(msg.aimAngle, msg.shotPower);
      } else if (msg.type === 'pool_sync' && gameId === 'pool-8ball' && msg.payload) {
        (eng as Pool8Ball3D).applyRemoteSync(msg.payload as Parameters<Pool8Ball3D['applyRemoteSync']>[0]);
      } else if (msg.type === 'rematch') {
        submittedRef.current = false;
        eng.reset();
      }
    },
  });
  const [state, setState] = useState<ArcadeGameState>({
    gameId,
    headline: 'Loading Arena...',
    subline: 'Initializing 3D physics...',
    scorePrimary: 0,
    scoreLabelPrimary: 'Score',
    isGameOver: false,
    winnerText: null,
    submitScoreValue: 0,
    controlsHint: 'Click / Drag in 3D Arena',
  });

  useEffect(() => {
    let cancelled = false;
    submittedRef.current = false;

    const mount = async () => {
      if (!containerRef.current) return;
      const engine = await createEngineForGame(gameId);
      if (cancelled || !containerRef.current) {
        engine.destroy();
        return;
      }
      engine.mode = mode;
      engine.aiDifficulty = difficulty;
      if (gameId === 'chess-3d') {
        const chess = engine as Chess3D;
        chess.localSide = online.role === 'guest' ? 'b' : 'w';
        chess.onOnlineMove = (move) => online.send({ type: 'chess_move', move });
      } else if (gameId === 'pool-8ball') {
        const pool = engine as Pool8Ball3D;
        pool.localPlayerNum = online.role === 'guest' ? 2 : 1;
        pool.onOnlineShoot = (aimAngle, shotPower) => online.send({ type: 'pool_shoot', aimAngle, shotPower });
        pool.onOnlineSync = (payload) => online.send({ type: 'pool_sync', payload });
      }
      engine.onArcadeUpdate = (next) => {
        setState(next);
        mcpBridge.updateArcadeState(next);
        if (next.isGameOver && !submittedRef.current) {
          submittedRef.current = true;
          submitGameScore(
            next.gameId,
            next.submitScoreValue,
            { mode: modeRef.current, difficulty: diffRef.current },
            next.submitScoreValue > 0 ? 'win' : 'loss'
          );
        }
      };
      engine.init(containerRef.current);
      engineRef.current = engine;
      mcpBridge.setArcadeEngine(engine);
    };

    mount();

    return () => {
      cancelled = true;
      mcpBridge.setArcadeEngine(null);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [gameId]);

  useEffect(() => {
    const onGlobalReset = () => {
      submittedRef.current = false;
      engineRef.current?.reset();
    };
    window.addEventListener('iraya:reset', onGlobalReset);
    return () => window.removeEventListener('iraya:reset', onGlobalReset);
  }, []);

  const handleReset = () => {
    submittedRef.current = false;
    engineRef.current?.reset();
    if (mode === 'online') online.send({ type: 'rematch' });
    soundEngine.playThud(0.2, 180);
  };

  const handleModeChange = (nextMode: GameMode) => {
    submittedRef.current = false;
    setMode(nextMode);
    if (nextMode === 'online') {
      online.setIsRoomOpen(true);
    } else {
      online.leaveRoom();
    }
    engineRef.current?.setMode(nextMode);
    soundEngine.playPlace('X');
  };

  const handleDifficultyChange = (diff: AIDifficulty) => {
    submittedRef.current = false;
    setDifficulty(diff);
    engineRef.current?.setDifficulty(diff);
    soundEngine.playPlace('O');
  };

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 select-none">
      {/* 3D WebGL Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full min-h-screen cursor-crosshair touch-none"
      />

      {/* Top Center Headline & Winner Banner */}
      <div className="absolute top-16 left-0 right-0 z-30 flex flex-col items-center gap-1.5 pointer-events-none px-4">
        <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-cyan-500/30 shadow-2xl pointer-events-auto">
          {state.isGameOver ? (
            <div className="flex items-center gap-2 text-emerald-400 font-black text-xs sm:text-sm">
              <Trophy className="w-4 h-4 text-amber-400 animate-bounce shrink-0" />
              <span>{state.winnerText || state.headline}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <span className="text-xs sm:text-sm font-black text-white">{state.headline}</span>
              <span className="text-[10px] sm:text-xs text-slate-400">{state.subline}</span>
              <div className="flex sm:hidden items-center gap-3 mt-1 text-[11px] font-bold">
                <span className="text-cyan-400">
                  {state.scoreLabelPrimary}: {state.scorePrimary}
                </span>
                {state.scoreLabelSecondary !== undefined && state.scoreSecondary !== undefined && (
                  <span className="text-rose-400">
                    {state.scoreLabelSecondary}: {state.scoreSecondary}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Left Score Card */}
      <div className="fixed bottom-24 left-4 z-30 hidden sm:flex flex-col gap-1.5 p-3 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-white/10 shadow-xl min-w-[130px]">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-slate-400 font-bold">{state.scoreLabelPrimary}</span>
          <span className="font-mono font-black text-cyan-400 text-base">{state.scorePrimary}</span>
        </div>
        {state.scoreLabelSecondary !== undefined && state.scoreSecondary !== undefined && (
          <div className="flex items-center justify-between gap-3 text-xs border-t border-white/5 pt-1.5">
            <span className="text-slate-400 font-bold">{state.scoreLabelSecondary}</span>
            <span className="font-mono font-black text-rose-400 text-base">{state.scoreSecondary}</span>
          </div>
        )}
      </div>

      {/* Right Mode / Difficulty / Reset Controls */}
      <div className="fixed bottom-24 right-4 z-30 flex flex-col items-end gap-2">
        {(state.supportsTwoPlayer || state.supportsDifficulty) && (
          <div className="flex flex-wrap justify-end gap-1.5 p-1.5 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-white/10 shadow-xl">
            {state.supportsTwoPlayer && (
              <>
                <button
                  onClick={() => handleModeChange('vs-ai')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                    mode === 'vs-ai' ? 'bg-cyan-500 text-black' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>vs AI</span>
                </button>
                <button
                  onClick={() => handleModeChange('pass-and-play')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                    mode === 'pass-and-play' ? 'bg-amber-400 text-black' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>2P Local</span>
                </button>
              </>
            )}

            {state.supportsOnline && (
              <button
                onClick={() => handleModeChange('online')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                  mode === 'online' ? 'bg-emerald-400 text-black' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{online.netState === 'connected' ? `Live (${online.roomCode})` : 'Online'}</span>
              </button>
            )}

            {state.supportsDifficulty && mode === 'vs-ai' && (
              <div className="flex items-center gap-1 pl-1 border-l border-white/10">
                {(['easy', 'medium', 'hard'] as AIDifficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => handleDifficultyChange(d)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold uppercase transition-all ${
                      difficulty === d ? 'bg-emerald-400 text-black' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          onClick={handleReset}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-bold text-xs border border-white/15 shadow-xl transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
          <span>{state.isGameOver ? 'Play Again' : 'Reset'}</span>
        </button>
      </div>

      {/* Bottom Center Controls: Fine Aim Nudge + Primary Action + Hint */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          {(gameId === 'mini-golf' || gameId === 'bowling' || gameId === 'pool-8ball' || gameId === 'air-hockey' || gameId === 'table-tennis') && (
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/90 border border-white/15 shadow-xl">
              <button
                onClick={() => engineRef.current?.nudgeControl(-1, 0)}
                aria-label="Aim Left"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 active:scale-90 text-white"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              {(gameId === 'mini-golf' || gameId === 'pool-8ball' || gameId === 'air-hockey') && (
                <>
                  <button
                    onClick={() => engineRef.current?.nudgeControl(0, -1)}
                    aria-label="Power Up / Forward"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/15 active:scale-90 text-white"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => engineRef.current?.nudgeControl(0, 1)}
                    aria-label="Power Down / Back"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/15 active:scale-90 text-white"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                onClick={() => engineRef.current?.nudgeControl(1, 0)}
                aria-label="Aim Right"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 active:scale-90 text-white"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {state.primaryActionLabel && (
            <button
              onClick={() => engineRef.current?.triggerPrimaryAction()}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 active:scale-95 text-black font-black text-xs sm:text-sm uppercase tracking-wider shadow-2xl shadow-cyan-500/30 border border-white/40 transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{state.primaryActionLabel}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-[10px] text-slate-300 backdrop-blur-md">
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>{state.controlsHint}</span>
        </div>
      </div>

      <OnlineRoomModal
        isOpen={online.isRoomOpen}
        title="Online 1v1 Match"
        gameParam={gameId}
        roomCode={online.roomCode}
        netState={online.netState}
        netTransport={online.netTransport}
        netMessage={online.netMessage}
        initialJoinCode={initialJoinCode}
        onHost={online.hostRoom}
        onJoin={online.joinRoom}
        onLeave={() => {
          online.leaveRoom();
          handleModeChange('vs-ai');
        }}
        onClose={() => online.setIsRoomOpen(false)}
      />
    </div>
  );
};
