'use client';

import React, { useEffect, useState } from 'react';
import { X, Trophy, Medal, Crown, Loader2, RefreshCw, BarChart3, Flame } from 'lucide-react';
import { CATALOG } from './GameSelectorModal';
import { GameId, LeaderboardEntry } from '@/lib/types';
import { getSavedPlayerName } from '@/lib/scoreClient';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentGameTitle: string;
  activeGameId?: GameId;
}

interface StatRow {
  gameId: string;
  matchesWon: number;
  matchesLost: number;
  highScore: number;
  bestStreak: number;
}

interface PlayerStatsPayload {
  playerName: string;
  stats: StatRow[];
  totals: { wins: number; losses: number; winRate: number; bestStreak: number; topScore: number };
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  currentGameTitle,
  activeGameId = 'wwe-fighters',
}) => {
  const [tab, setTab] = useState<'global' | 'stats'>('global');
  const [selectedGameId, setSelectedGameId] = useState<GameId>(activeGameId);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStatsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [isFallback, setIsFallback] = useState(false);

  useEffect(() => {
    if (isOpen) setSelectedGameId(activeGameId);
  }, [isOpen, activeGameId]);

  const fetchScores = async (gameId: GameId) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leaderboard?gameId=${encodeURIComponent(gameId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setEntries(Array.isArray(json.data) ? json.data : []);
        setIsFallback(Boolean(json.fallback));
      }
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyStats = async () => {
    setLoading(true);
    try {
      const name = getSavedPlayerName();
      const res = await fetch(`/api/stats?playerName=${encodeURIComponent(name)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setPlayerStats(json.data || null);
        setIsFallback(Boolean(json.fallback));
      }
    } catch {
      setPlayerStats(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (tab === 'global') fetchScores(selectedGameId);
    else fetchMyStats();
  }, [isOpen, tab, selectedGameId]);

  if (!isOpen) return null;

  const activeGameMeta = CATALOG.find((g) => g.id === selectedGameId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex flex-col max-w-lg w-full max-h-[85vh] bg-lounge-800/95 border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            {tab === 'global' ? (
              <Trophy className="w-5 h-5 text-amber-400" />
            ) : (
              <BarChart3 className="w-5 h-5 text-cyan-400" />
            )}
            <div>
              <h2 className="text-base font-black text-white">
                {tab === 'global' ? 'IRAYA Live Leaderboard' : `Career Stats — ${getSavedPlayerName()}`}
              </h2>
              <p className="text-xs text-slate-400">
                {tab === 'global'
                  ? activeGameMeta
                    ? `${activeGameMeta.icon} ${activeGameMeta.title}`
                    : currentGameTitle
                  : 'Win rate, streaks & personal bests across all 11 arenas'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => (tab === 'global' ? fetchScores(selectedGameId) : fetchMyStats())}
              title="Refresh"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Top Switch Tabs: Global Rankings vs My Stats */}
        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            onClick={() => setTab('global')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
              tab === 'global'
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-white/5 text-slate-300 hover:text-white border-white/10'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Global Rankings</span>
          </button>
          <button
            onClick={() => setTab('stats')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
              tab === 'stats'
                ? 'bg-cyan-400 text-black border-cyan-300'
                : 'bg-white/5 text-slate-300 hover:text-white border-white/10'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>My Stats</span>
          </button>
        </div>

        {/* Game filter tabs (Global Rankings only) */}
        {tab === 'global' && (
          <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CATALOG.map((g) => (
              <button
                key={g.id}
                onClick={() => setSelectedGameId(g.id)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap border transition-all ${
                  selectedGameId === g.id
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                    : 'bg-white/5 text-slate-400 hover:text-white border-white/5'
                }`}
              >
                {g.icon} {g.title.replace(/^3D\s+/, '')}
              </button>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="p-5 flex-1 overflow-y-auto flex flex-col gap-2">
          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
              <span>Loading cloud data...</span>
            </div>
          ) : tab === 'global' ? (
            entries.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No recorded scores for this arena yet. Play a round to claim #1!
              </div>
            ) : (
              entries.map((entry, index) => {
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
                      <span>{entry.score.toLocaleString()}</span>
                      <span className="text-[10px] text-slate-400 uppercase">pts</span>
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-4 gap-2">
                <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-center">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Wins</div>
                  <div className="text-base font-black text-emerald-400 font-mono">
                    {playerStats?.totals.wins ?? 0}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-center">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Win %</div>
                  <div className="text-base font-black text-cyan-400 font-mono">
                    {playerStats?.totals.winRate ?? 0}%
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-center">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Streak</div>
                  <div className="text-base font-black text-amber-400 font-mono flex items-center justify-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {playerStats?.totals.bestStreak ?? 0}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-center">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Best</div>
                  <div className="text-base font-black text-white font-mono">
                    {playerStats?.totals.topScore ?? 0}
                  </div>
                </div>
              </div>

              {!playerStats || playerStats.stats.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No career matches recorded for {getSavedPlayerName()} yet. Finish a game to log your stats!
                </div>
              ) : (
                playerStats.stats.map((row) => {
                  const meta = CATALOG.find((c) => c.id === row.gameId);
                  const total = row.matchesWon + row.matchesLost;
                  const pct = total > 0 ? Math.round((row.matchesWon / total) * 100) : 0;
                  return (
                    <div
                      key={row.gameId}
                      className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{meta?.icon || '🎮'}</span>
                        <div>
                          <div className="text-xs font-extrabold text-white">
                            {meta?.title || row.gameId}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {row.matchesWon}W – {row.matchesLost}L ({pct}%) • Best streak {row.bestStreak}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-black font-mono text-cyan-400">
                          {row.highScore.toLocaleString()}
                        </div>
                        <div className="text-[9px] text-slate-400 uppercase font-bold">High Score</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="p-3.5 bg-black/30 border-t border-white/5 text-center">
          <p className="text-[11px] text-slate-400">
            {isFallback
              ? 'Local mode — connect DATABASE_URL for cloud rankings & career stats.'
              : 'Live PostgreSQL cloud rankings & career stats synced automatically.'}
          </p>
        </div>
      </div>
    </div>
  );
};
