'use client';

import React, { useEffect, useRef, useState } from 'react';
import { WWEFighter3D, CombatStatus } from '@/games/wwe/WWEFighter3D';
import { Shield, Zap, Swords, Trophy, RefreshCw, Flame } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

export const WWECombatCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<WWEFighter3D | null>(null);

  const [status, setStatus] = useState<CombatStatus>({
    p1Health: 100,
    p2Health: 100,
    p1Energy: 0,
    p2Energy: 0,
    winner: null,
    mode: 'vs-ai',
    p1Action: 'Ready',
    p2Action: 'Ready',
  });

  useEffect(() => {
    if (!containerRef.current) return;
    const game = new WWEFighter3D();
    game.onCombatUpdate = (s) => setStatus(s);
    game.init(containerRef.current);
    gameRef.current = game;

    return () => {
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const handleP1Attack = (type: 'punch' | 'kick' | 'finisher') => {
    if (gameRef.current) {
      gameRef.current.triggerP1Attack(type);
    }
  };

  const handleP1GuardStart = () => {
    if (gameRef.current) {
      gameRef.current.p1Guarding = true;
      soundEngine.playBlockHit();
    }
  };

  const handleP1GuardEnd = () => {
    if (gameRef.current) {
      gameRef.current.p1Guarding = false;
    }
  };

  const handleRematch = () => {
    if (gameRef.current) {
      gameRef.current.reset();
    }
  };

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-gradient-to-b from-lounge-900 via-slate-900 to-black select-none">
      {/* 3D Arena Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full min-h-screen cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Combat Health & Energy HUD */}
      <div className="absolute top-16 left-0 right-0 z-30 px-4 max-w-4xl mx-auto pointer-events-none">
        <div className="flex items-center justify-between gap-3 p-3 rounded-3xl bg-lounge-800/90 backdrop-blur-xl border border-white/10 shadow-2xl pointer-events-auto">
          {/* Player 1 Health & Energy */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="text-cyan-400">PLAYER 1 (CHAMPION)</span>
              <span className="text-white">{status.p1Health}%</span>
            </div>
            {/* Health Bar */}
            <div className="w-full h-3.5 rounded-full bg-black/60 p-0.5 overflow-hidden border border-white/10">
              <div
                style={{ width: `${status.p1Health}%` }}
                className={`h-full rounded-full transition-all duration-150 ${
                  status.p1Health > 30 ? 'bg-gradient-to-r from-cyan-500 to-emerald-400' : 'bg-rose-500 animate-pulse'
                }`}
              />
            </div>
            {/* Special Energy Meter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Finisher</span>
              <div className="flex-1 h-2 rounded-full bg-black/60 p-0.5 border border-amber-500/30 overflow-hidden">
                <div
                  style={{ width: `${status.p1Energy}%` }}
                  className={`h-full rounded-full transition-all duration-150 ${
                    status.p1Energy >= 100
                      ? 'bg-amber-400 animate-pulse shadow-lg shadow-amber-400/50'
                      : 'bg-gradient-to-r from-amber-600 to-amber-400'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Center VS Badge */}
          <div className="flex flex-col items-center px-3">
            <span className="text-sm font-black text-amber-400 tracking-wider">VS</span>
            <span className="text-[10px] text-slate-400 uppercase font-mono">ROUND 1</span>
          </div>

          {/* Player 2 Health & Energy */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="text-rose-400">PLAYER 2 (AI TITAN)</span>
              <span className="text-white">{status.p2Health}%</span>
            </div>
            {/* Health Bar */}
            <div className="w-full h-3.5 rounded-full bg-black/60 p-0.5 overflow-hidden border border-white/10">
              <div
                style={{ width: `${status.p2Health}%` }}
                className={`h-full rounded-full transition-all duration-150 ${
                  status.p2Health > 30 ? 'bg-gradient-to-r from-amber-500 to-rose-500' : 'bg-rose-600 animate-pulse'
                }`}
              />
            </div>
            {/* Special Energy Meter */}
            <div className="flex items-center gap-1.5 justify-end">
              <div className="flex-1 h-2 rounded-full bg-black/60 p-0.5 border border-rose-500/30 overflow-hidden">
                <div
                  style={{ width: `${status.p2Energy}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-150"
                />
              </div>
              <span className="text-[10px] text-rose-400 font-bold uppercase tracking-wider">Finisher</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Combat Controls Bar */}
      <div className="absolute bottom-6 left-0 right-0 z-30 flex flex-col items-center gap-3 px-4 pointer-events-none">
        {/* On-Screen Touch Combat Buttons */}
        <div className="flex items-center gap-2 sm:gap-4 pointer-events-auto">
          <button
            onClick={() => handleP1Attack('punch')}
            className="flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-cyan-500 hover:bg-cyan-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-cyan-500/30 transition-all"
          >
            <span className="text-xl">🥊</span>
            <span>JAB</span>
            <span className="text-[9px] opacity-70 font-mono">[J]</span>
          </button>

          <button
            onClick={() => handleP1Attack('kick')}
            className="flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-amber-500/30 transition-all"
          >
            <span className="text-xl">🦵</span>
            <span>KICK</span>
            <span className="text-[9px] opacity-70 font-mono">[K]</span>
          </button>

          <button
            onPointerDown={handleP1GuardStart}
            onPointerUp={handleP1GuardEnd}
            className="flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-emerald-500/30 transition-all"
          >
            <Shield className="w-5 h-5 mb-0.5" />
            <span>GUARD</span>
            <span className="text-[9px] opacity-70 font-mono">[L]</span>
          </button>

          <button
            disabled={status.p1Energy < 100}
            onClick={() => handleP1Attack('finisher')}
            className={`flex flex-col items-center justify-center w-20 h-16 sm:w-24 sm:h-20 rounded-2xl font-black text-xs transition-all shadow-xl ${
              status.p1Energy >= 100
                ? 'bg-gradient-to-tr from-amber-400 to-rose-500 text-black animate-bounce shadow-rose-500/50 cursor-pointer active:scale-90'
                : 'bg-white/10 text-slate-500 border border-white/5 cursor-not-allowed opacity-50'
            }`}
          >
            <Zap className="w-5 h-5 mb-0.5 fill-current" />
            <span>SLAM!</span>
            <span className="text-[9px] opacity-80 font-mono">[SPACE]</span>
          </button>
        </div>

        {/* Keyboard Helper Hint */}
        <p className="text-[11px] text-slate-400 font-medium tracking-wide drop-shadow text-center">
          Desktop: <b>A / D</b> to move • <b>J</b> Jab • <b>K</b> Kick • <b>L</b> Hold Guard • <b>Space</b> Finisher Slam
        </p>
      </div>

      {/* Knockout Winner Modal */}
      {status.winner && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-300">
          <div className="flex flex-col items-center gap-4 max-w-sm w-full p-6 rounded-3xl bg-lounge-800/95 border border-white/15 shadow-2xl text-center">
            <div className="p-4 rounded-3xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border border-amber-500/30 animate-bounce">
              <Trophy className="w-10 h-10 text-amber-400" />
            </div>

            <div>
              <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10px] font-black uppercase tracking-widest">
                KNOCKOUT!
              </span>
              <h2 className="text-3xl font-black text-white tracking-wide mt-2">
                {status.winner} WINS!
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                The undisputed 3D wrestling champion of the arena!
              </p>
            </div>

            <button
              onClick={handleRematch}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-500 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-sm uppercase tracking-wider shadow-xl shadow-rose-500/25 transition-all"
            >
              Start Rematch
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
