'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Connect4_3D, Connect4Status } from '@/games/connect4/Connect4_3D';
import { GameMode, AIDifficulty } from '@/lib/types';
import { Bot, Users, Sparkles, RefreshCw, Trophy, Globe } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { submitGameScore } from '@/lib/scoreClient';
import { useOnlineRoom } from '@/lib/useOnlineRoom';
import { OnlineRoomModal } from './OnlineRoomModal';

export const Connect4Canvas: React.FC<{ initialJoinCode?: string }> = ({ initialJoinCode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Connect4_3D | null>(null);

  const [status, setStatus] = useState<Connect4Status>({
    currentTurn: 'YELLOW',
    winner: null,
    winningLine: null,
    isAiThinking: false,
    scoreYellow: 0,
    scoreRed: 0,
    draws: 0,
  });

  const [mode, setMode] = useState<GameMode>(initialJoinCode ? 'online' : 'vs-ai');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('hard');

  const online = useOnlineRoom({
    initialJoinCode,
    onConnected: (role) => {
      setMode('online');
      if (gameRef.current) {
        gameRef.current.mode = 'online';
        gameRef.current.localPiece = role === 'host' ? 'YELLOW' : 'RED';
        gameRef.current.reset();
      }
    },
    onMessage: (msg) => {
      if (msg.type === 'c4_drop' && typeof msg.col === 'number') {
        gameRef.current?.applyRemoteDrop(msg.col);
      } else if (msg.type === 'rematch') {
        gameRef.current?.reset();
      }
    },
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const game = new Connect4_3D();
    game.mode = mode;
    game.aiDifficulty = difficulty;
    game.onOnlineDrop = (col) => {
      online.send({ type: 'c4_drop', col });
    };
    game.onStateUpdate = (newStatus) => {
      setStatus(newStatus);
    };

    game.init(containerRef.current);
    gameRef.current = game;
    mcpBridge.setConnect4(game);

    return () => {
      mcpBridge.setConnect4(null);
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const prevWinnerRef = useRef<Connect4Status['winner']>(null);
  useEffect(() => {
    if (status.winner && status.winner !== prevWinnerRef.current) {
      const myPiece = mode === 'online' && online.role === 'guest' ? 'RED' : 'YELLOW';
      if (status.winner === myPiece) {
        submitGameScore('connect4-3d', 300 + (myPiece === 'YELLOW' ? status.scoreYellow : status.scoreRed) * 75, { mode, difficulty }, 'win');
      } else if (status.winner !== 'draw') {
        submitGameScore('connect4-3d', 0, { mode, difficulty }, 'loss');
      }
    }
    prevWinnerRef.current = status.winner;
  }, [status.winner, status.scoreYellow, status.scoreRed, mode, difficulty, online.role]);

  const handleModeChange = (newMode: GameMode) => {
    setMode(newMode);
    if (newMode === 'online') {
      online.setIsRoomOpen(true);
    } else {
      online.leaveRoom();
    }
    if (gameRef.current) {
      gameRef.current.mode = newMode;
      gameRef.current.reset();
      soundEngine.playPlace('X');
    }
  };

  const handleDifficultyChange = (diff: AIDifficulty) => {
    setDifficulty(diff);
    if (gameRef.current) {
      gameRef.current.aiDifficulty = diff;
      gameRef.current.reset();
      soundEngine.playPlace('O');
    }
  };

  const handleReset = () => {
    if (gameRef.current) {
      gameRef.current.reset();
      if (mode === 'online') online.send({ type: 'rematch' });
      soundEngine.playThud(0.2, 180);
    }
  };

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-gradient-to-b from-slate-950 via-blue-950 to-slate-950 select-none">
      {/* 3D WebGL Canvas Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full min-h-screen cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Center: Current Turn & Status Badge */}
      <div className="absolute top-16 left-0 right-0 z-30 flex justify-center pointer-events-none px-4">
        <div className="flex items-center gap-3 px-5 py-2 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-cyan-500/20 shadow-2xl pointer-events-auto">
          {status.isAiThinking ? (
            <div className="flex items-center gap-2 text-rose-400 font-semibold text-sm">
              <RefreshCw className="w-4 h-4 animate-spin text-rose-400" />
              <span>AI is calculating drop...</span>
            </div>
          ) : status.winner ? (
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <Trophy className="w-4 h-4 text-amber-400 animate-bounce" />
              <span>
                {status.winner === 'draw'
                  ? 'Rack Full! Stalemate'
                  : status.winner === 'YELLOW'
                  ? 'Yellow Victorious (4-in-a-Row)!'
                  : 'Red Victorious (4-in-a-Row)!'}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 font-medium">Turn:</span>
              <div
                className={`flex items-center gap-2 px-3 py-1 rounded-xl text-xs font-black tracking-wide transition-all shadow-inner ${
                  status.currentTurn === 'YELLOW'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-amber-500/10'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-rose-500/10'
                }`}
              >
                <div
                  className={`w-2.5 h-2.5 rounded-full ${
                    status.currentTurn === 'YELLOW' ? 'bg-amber-400 animate-pulse' : 'bg-rose-500 animate-pulse'
                  }`}
                />
                <span>{status.currentTurn === 'YELLOW' ? 'YELLOW (P1)' : 'RED (AI / P2)'}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top Left Controls: Mode & Difficulty */}
      <div className="absolute top-28 left-4 z-30 flex flex-col gap-2 max-w-xs">
        {/* Game Mode */}
        <div className="flex items-center p-1 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/10 shadow-lg">
          <button
            onClick={() => handleModeChange('vs-ai')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold transition-all ${
              mode === 'vs-ai'
                ? 'bg-cyan-500 text-black shadow-md shadow-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Vs AI</span>
          </button>
          <button
            onClick={() => handleModeChange('pass-and-play')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold transition-all ${
              mode === 'pass-and-play'
                ? 'bg-cyan-500 text-black shadow-md shadow-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>2 Player</span>
          </button>
          <button
            onClick={() => handleModeChange('online')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold transition-all ${
              mode === 'online'
                ? 'bg-emerald-400 text-black shadow-md shadow-emerald-400/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{online.netState === 'connected' ? `Live (${online.roomCode})` : 'Online'}</span>
          </button>
        </div>

        {/* AI Difficulty (only when vs-ai) */}
        {mode === 'vs-ai' && (
          <div className="flex items-center p-1 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/10 shadow-lg">
            {(['easy', 'medium', 'hard'] as AIDifficulty[]).map((diff) => (
              <button
                key={diff}
                onClick={() => handleDifficultyChange(diff)}
                className={`flex-1 py-1 px-2.5 rounded-xl text-[11px] font-semibold capitalize transition-all ${
                  difficulty === diff
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {diff === 'hard' ? 'Master' : diff === 'medium' ? 'Tactical' : 'Casual'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top Right: Score Counter & Reset */}
      <div className="absolute top-28 right-4 z-30 flex items-center gap-2">
        <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/10 shadow-lg text-xs font-bold">
          <div className="flex items-center gap-1.5 text-amber-400">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
            <span>Yellow: {status.scoreYellow}</span>
          </div>
          <span className="text-slate-600">|</span>
          <div className="flex items-center gap-1.5 text-rose-400">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
            <span>Red: {status.scoreRed}</span>
          </div>
        </div>

        <button
          onClick={handleReset}
          title="Reset Match"
          className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition-all border border-white/10 shadow-lg"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Hint Banner */}
      <div className="absolute bottom-6 left-0 right-0 z-20 flex justify-center pointer-events-none px-4">
        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-950/80 backdrop-blur-md border border-white/10 shadow-xl text-xs text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          <span>Click top slots (or hover) to drop tokens • Click & drag outside rack to rotate 3D view</span>
        </div>
      </div>

      {/* Win Modal Overlay */}
      {status.winner && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="flex flex-col items-center gap-4 p-6 rounded-3xl bg-slate-900/90 border border-cyan-500/40 shadow-2xl max-w-sm w-full text-center">
            <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30">
              <Trophy className="w-10 h-10 text-amber-400 animate-bounce" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">
                {status.winner === 'draw'
                  ? 'Match Drawn!'
                  : status.winner === 'YELLOW'
                  ? 'Yellow Wins!'
                  : 'Red Wins!'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {status.winner === 'draw'
                  ? 'Rack completely filled with no 4-in-a-row.'
                  : `Connected 4 tokens with neon beam alignment.`}
              </p>
            </div>
            <button
              onClick={handleReset}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-black font-extrabold text-sm shadow-lg shadow-cyan-500/25 hover:brightness-110 active:scale-95 transition-all"
            >
              Play Again
            </button>
          </div>
        </div>
      )}
      <OnlineRoomModal
        isOpen={online.isRoomOpen}
        title="3D Connect 4 Online"
        gameParam="connect4-3d"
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
