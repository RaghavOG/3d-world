'use client';

import React from 'react';
import { X, Trophy, Medal, Crown } from 'lucide-react';
import { inMemoryScores } from '@/lib/db';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentGameTitle: string;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  currentGameTitle,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex flex-col max-w-md w-full bg-lounge-800/95 border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-black text-white">Lounge Leaderboard</h2>
              <p className="text-xs text-slate-400">{currentGameTitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 flex flex-col gap-2">
          {inMemoryScores.map((entry, index) => {
            const isFirst = index === 0;
            const isSecond = index === 1;
            const isThird = index === 2;

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                  isFirst
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-white/5 border-white/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex items-center justify-center w-6 h-6 text-xs font-black rounded-full bg-black/40">
                    {isFirst ? (
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                    ) : isSecond ? (
                      <Medal className="w-3.5 h-3.5 text-slate-300" />
                    ) : isThird ? (
                      <Medal className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="font-semibold text-white text-sm">
                    {entry.playerName}
                  </span>
                </div>

                <div className="flex items-center gap-1 font-black text-sm text-cyan-400">
                  <span>{entry.score}</span>
                  <span className="text-[10px] text-slate-400 uppercase">pts</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 bg-black/30 border-t border-white/5 text-center">
          <p className="text-[11px] text-slate-400">
            Scores automatically sync to PostgreSQL / MongoDB when online.
          </p>
        </div>
      </div>
    </div>
  );
};
