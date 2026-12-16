'use client';

import React, { useEffect, useRef, useState } from 'react';
import { TicTacToe3D, GameStatus } from '@/games/tictactoe3d/TicTacToe3D';
import { GameMode, AIDifficulty } from '@/lib/types';
import { Bot, Users, Sparkles, RefreshCw, Trophy, ShieldAlert, Globe } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { submitGameScore } from '@/lib/scoreClient';
import { useOnlineRoom } from '@/lib/useOnlineRoom';
import { OnlineRoomModal } from './OnlineRoomModal';

export const GameCanvas: React.FC<{ initialJoinCode?: string }> = ({ initialJoinCode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<TicTacToe3D | null>(null);

  const [status, setStatus] = useState<GameStatus>({
    currentTurn: 'X',
    winner: null,
    winningLine: null,
    isAiThinking: false,
    scoreX: 0,
    scoreO: 0,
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
        gameRef.current.localSymbol = role === 'host' ? 'X' : 'O';
        gameRef.current.reset();
      }
    },
    onMessage: (msg) => {
      if (msg.type === 'ttt_move' && typeof msg.index === 'number') {
        gameRef.current?.applyRemoteMove(msg.index);
      } else if (msg.type === 'rematch') {
        gameRef.current?.reset();
      }
    },
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const game = new TicTacToe3D();
    game.mode = mode;
    game.aiDifficulty = difficulty;
    game.onOnlineMove = (index) => {
      online.send({ type: 'ttt_move', index });
    };
    game.onStateUpdate = (newStatus) => {
      setStatus(newStatus);
    };

    game.init(containerRef.current);
    gameRef.current = game;
    mcpBridge.setTicTacToe(game);

    return () => {
      mcpBridge.setTicTacToe(null);
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const prevWinnerRef = useRef<GameStatus['winner']>(null);
  useEffect(() => {
    if (status.winner && status.winner !== prevWinnerRef.current) {
      const mySym = mode === 'online' && online.role === 'guest' ? 'O' : 'X';
      if (status.winner === mySym) {
        submitGameScore('tictactoe-3d', 250 + (mySym === 'X' ? status.scoreX : status.scoreO) * 50, { mode, difficulty }, 'win');
      } else if (status.winner !== 'draw') {
        submitGameScore('tictactoe-3d', 0, { mode, difficulty }, 'loss');
      }
    }
    prevWinnerRef.current = status.winner;
  }, [status.winner, status.scoreX, status.scoreO, mode, difficulty, online.role]);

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
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-gradient-to-b from-lounge-900 via-lounge-800 to-lounge-900 select-none">
      {/* 3D WebGL Canvas Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full min-h-screen cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Center: Current Turn & Status Badge */}
      <div className="absolute top-16 left-0 right-0 z-30 flex justify-center pointer-events-none px-4">
        <div className="flex items-center gap-3 px-5 py-2 rounded-2xl bg-lounge-800/85 backdrop-blur-md border border-white/10 shadow-2xl pointer-events-auto">
          {status.isAiThinking ? (
            <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>AI is thinking...</span>
            </div>
          ) : status.winner ? (
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <Trophy className="w-4 h-4 text-amber-400 animate-bounce" />
              <span>
                {status.winner === 'draw'
                  ? 'Stalemate! Match Tied'
                  : `Player ${status.winner} Wins!`}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 font-medium">Turn:</span>
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-all shadow-inner ${
                  status.currentTurn === 'X'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-current animate-ping" />
                <span>Player {status.currentTurn}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Center: Controls & Scoreboard */}
      <div className="absolute bottom-6 left-0 right-0 z-30 flex flex-col items-center gap-3 pointer-events-none px-4">
        {/* Score Cards */}
        <div className="flex items-center gap-2 sm:gap-4 pointer-events-auto">
          <div className="flex flex-col items-center px-4 py-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-cyan-500/20 shadow-lg">
            <span className="text-[10px] uppercase tracking-wider text-cyan-400 font-bold">Player X</span>
            <span className="text-lg font-black text-white">{status.scoreX}</span>
          </div>

          <div className="flex flex-col items-center px-3 py-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-slate-700/50 shadow-lg">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Draws</span>
            <span className="text-lg font-black text-slate-300">{status.draws}</span>
          </div>

          <div className="flex flex-col items-center px-4 py-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-amber-500/20 shadow-lg">
            <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">Player O</span>
            <span className="text-lg font-black text-white">{status.scoreO}</span>
          </div>
        </div>

        {/* Mode & Difficulty Selector */}
        <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-auto bg-lounge-800/90 backdrop-blur-md px-3 py-2 rounded-2xl border border-white/10 shadow-2xl">
          {/* Mode Switch */}
          <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/5">
            <button
              onClick={() => handleModeChange('vs-ai')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                mode === 'vs-ai'
                  ? 'bg-cyan-500 text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>VS AI</span>
            </button>
            <button
              onClick={() => handleModeChange('pass-and-play')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                mode === 'pass-and-play'
                  ? 'bg-cyan-500 text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>2P Local</span>
            </button>
            <button
              onClick={() => handleModeChange('online')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                mode === 'online'
                  ? 'bg-emerald-400 text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{online.netState === 'connected' ? `Live (${online.roomCode})` : 'Online'}</span>
            </button>
          </div>

          {/* Difficulty (only in AI mode) */}
          {mode === 'vs-ai' && (
            <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/5">
              {(['easy', 'medium', 'hard'] as AIDifficulty[]).map((d) => (
                <button
                  key={d}
                  onClick={() => handleDifficultyChange(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
                    difficulty === d
                      ? 'bg-amber-500 text-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {d === 'hard' ? 'Master' : d}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-xs font-semibold text-slate-200 transition-all border border-white/10"
          >
            <RefreshCw className="w-3 h-3 text-cyan-400" />
            <span>New Round</span>
          </button>
        </div>

        {/* Helpful Tip */}
        <p className="text-[11px] text-slate-400 font-medium tracking-wide drop-shadow">
          Drag to rotate 3D camera • Tap any cell to place piece
        </p>
      </div>

      {/* Winner Overlay Banner Modal */}
      {status.winner && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="flex flex-col items-center gap-4 max-w-sm w-full p-6 rounded-3xl bg-lounge-800/95 border border-white/15 shadow-2xl text-center">
            <div className="p-3 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-amber-500/20 border border-white/10">
              <Sparkles className="w-8 h-8 text-amber-400 animate-spin" />
            </div>

            <div>
              <h2 className="text-2xl font-black text-white tracking-wide">
                {status.winner === 'draw'
                  ? 'Honorable Draw!'
                  : `Victory for Player ${status.winner}!`}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {status.winner === 'draw'
                  ? 'No player gave an inch this round.'
                  : `Three consecutive pieces aligned across the 3D grid.`}
              </p>
            </div>

            <button
              onClick={handleReset}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-sm tracking-wide shadow-lg shadow-cyan-500/20 transition-all"
            >
              Play Next Round
            </button>
          </div>
        </div>
      )}
      <OnlineRoomModal
        isOpen={online.isRoomOpen}
        title="3D Tic-Tac-Toe Online"
        gameParam="tictactoe-3d"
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
