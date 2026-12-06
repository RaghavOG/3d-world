'use client';

import React from 'react';
import Link from 'next/link';
import { GameInfo, GameId } from '@/lib/types';
import { X, Play, Lock, CheckCircle2, Flame } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface GameSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeGameId: GameId;
  onSelectGame: (id: GameId) => void;
}

export const CATALOG: GameInfo[] = [
  {
    id: 'wwe-fighters',
    title: '3D WWE Fighters',
    category: 'Combat & Action',
    difficulty: 'Medium',
    status: 'Playable',
    description: '3D wrestling arena with jabs, dropkicks, defensive blocks, and cinematic finisher slams.',
    icon: '🥊⚡',
  },
  {
    id: 'tictactoe-3d',
    title: '3D Tic-Tac-Toe',
    category: 'Tabletop',
    difficulty: 'Easy',
    status: 'Playable',
    description: 'Classic 3x3 floating glass grid with procedural metallic pieces and Minimax AI.',
    icon: '❌⭕',
  },
  {
    id: 'connect4-3d',
    title: '3D Connect 4',
    category: 'Tabletop',
    difficulty: 'Easy',
    status: 'Playable',
    description: 'Vertical wooden rack with gravity-dropping checkers and tactical AI.',
    icon: '🔴🟡',
  },
  {
    id: 'tower-stacker',
    title: '3D Tower Stacker',
    category: 'Tabletop',
    difficulty: 'Easy',
    status: 'In Development',
    description: 'Precision slice-and-stack blocks with dynamic color gradients.',
    icon: '🧱',
  },
  {
    id: 'air-hockey',
    title: '3D Air Hockey',
    category: 'Sports & Physics',
    difficulty: 'Easy',
    status: 'In Development',
    description: 'Frictionless air table with rubber rail bounces and goalie AI.',
    icon: '🏒',
  },
  {
    id: 'darts-501',
    title: 'Darts 501',
    category: 'Target & Alley',
    difficulty: 'Easy',
    status: 'In Development',
    description: 'Official bristle dartboard with flight arc physics and double-out finishes.',
    icon: '🎯',
  },
  {
    id: 'mini-golf',
    title: '3D Mini Golf',
    category: 'Sports & Physics',
    difficulty: 'Medium',
    status: 'Planned',
    description: 'Putting green with slopes, bumpers, sand traps, and drag power gauge.',
    icon: '⛳',
  },
  {
    id: 'bowling',
    title: 'Ten-Pin Bowling',
    category: 'Target & Alley',
    difficulty: 'Medium',
    status: 'Planned',
    description: 'Polished hardwood lane with hook swipe gestures and multi-pin chain reactions.',
    icon: '🎳',
  },
  {
    id: 'chess-3d',
    title: '3D Chess',
    category: 'Tabletop',
    difficulty: 'Medium',
    status: 'Planned',
    description: 'Procedurally lathed marble/wood pieces with legal moves engine and AI.',
    icon: '♟️',
  },
  {
    id: 'pool-8ball',
    title: '8-Ball Pool',
    category: 'Sports & Physics',
    difficulty: 'Advanced',
    status: 'Planned',
    description: 'Full billiards simulation with cue stick pull, English spin, and pocket drops.',
    icon: '🎱',
  },
  {
    id: 'table-tennis',
    title: 'Table Tennis',
    category: 'Sports & Physics',
    difficulty: 'Advanced',
    status: 'Planned',
    description: 'High-speed ping pong with paddle slice angles and rally physics.',
    icon: '🏓',
  },
];

export const GameSelectorModal: React.FC<GameSelectorModalProps> = ({
  isOpen,
  onClose,
  activeGameId,
  onSelectGame,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex flex-col max-w-2xl w-full max-h-[85vh] bg-lounge-800/95 border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏆</span>
            <div>
              <h2 className="text-lg font-black text-white">IRAYA 3D Lounge</h2>
              <p className="text-xs text-slate-400">3 Playable 3D Arenas • {CATALOG.length} Total Hubs</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/about"
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-cyan-300 border border-white/10 transition-colors"
            >
              Guide &amp; FAQ
            </Link>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Game List */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CATALOG.map((game) => {
            const isCurrent = game.id === activeGameId;
            const isPlayable = game.status === 'Playable';

            return (
              <div
                key={game.id}
                onClick={() => {
                  if (isPlayable) {
                    soundEngine.playPlace('X');
                    onSelectGame(game.id);
                    onClose();
                  } else {
                    soundEngine.playThud(0.1, 80);
                  }
                }}
                className={`relative flex flex-col justify-between p-4 rounded-2xl border transition-all ${
                  isCurrent
                    ? 'bg-cyan-500/10 border-cyan-500/50 shadow-lg shadow-cyan-500/10'
                    : isPlayable
                    ? 'bg-white/5 hover:bg-white/10 border-white/10 cursor-pointer active:scale-98'
                    : 'bg-white/[0.02] border-white/5 opacity-60 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-2xl">{game.icon}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        game.status === 'Playable'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : game.status === 'In Development'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-slate-700/30 text-slate-400 border border-slate-700/50'
                      }`}
                    >
                      {game.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-white text-sm">{game.title}</h3>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                    {game.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">{game.category}</span>
                  {isPlayable ? (
                    <span className="flex items-center gap-1 font-bold text-cyan-400">
                      <Play className="w-3 h-3 fill-current" /> Play Now
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500">
                      <Lock className="w-3 h-3" /> Coming in Next Phase
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
