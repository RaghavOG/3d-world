'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WWEFighter3D, CombatStatus } from '@/games/wwe/WWEFighter3D';
import { NetSession, NetState, NetTransport, buildInviteLink, normaliseRoomCode } from '@/lib/netplay';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { submitGameScore } from '@/lib/scoreClient';
import { AIDifficulty } from '@/lib/types';
import {
  Shield, Zap, Trophy, Flame, Bot, Users, Globe, Copy, Check, Link2, ArrowLeft, Loader2,
  ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
} from 'lucide-react';

interface WWECombatCanvasProps {
  /** Room code from an invite link (?join=CODE) - connects straight away */
  initialJoinCode?: string;
}

type Screen = 'menu' | 'hosting' | 'joining' | 'playing';

const INITIAL_STATUS: CombatStatus = {
  p1Health: 100,
  p2Health: 100,
  p1Energy: 0,
  p2Energy: 0,
  winner: null,
  mode: 'vs-ai',
  p1Action: 'Ready',
  p2Action: 'Ready',
  phase: 'lobby',
  countdown: 0,
  youAre: 0,
  difficulty: 'medium',
  combo: 0,
};

export const WWECombatCanvas: React.FC<WWECombatCanvasProps> = ({ initialJoinCode }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<WWEFighter3D | null>(null);
  const sessionRef = useRef<NetSession | null>(null);

  const [status, setStatus] = useState<CombatStatus>(INITIAL_STATUS);
  const [screen, setScreen] = useState<Screen>('menu');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium');
  const [roomCode, setRoomCode] = useState('');
  const [joinInput, setJoinInput] = useState(initialJoinCode ? normaliseRoomCode(initialJoinCode) : '');
  const [netState, setNetState] = useState<NetState>('idle');
  const [netTransport, setNetTransport] = useState<NetTransport>('webrtc');
  const [netMessage, setNetMessage] = useState('');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const game = new WWEFighter3D();
    game.onCombatUpdate = (s) => {
      setStatus(s);
      if (s.phase !== 'lobby') setScreen('playing');
    };
    game.init(containerRef.current);
    gameRef.current = game;
    mcpBridge.setWWE(game);

    return () => {
      mcpBridge.setWWE(null);
      sessionRef.current?.dispose();
      sessionRef.current = null;
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const prevWinnerRef = useRef<CombatStatus['winner']>(null);
  useEffect(() => {
    if (status.winner && status.winner !== prevWinnerRef.current) {
      const iWon = status.youAre === 2 ? status.winner === 'Player 2' : status.winner === 'Player 1';
      if (iWon) {
        const hpLeft = status.youAre === 2 ? status.p2Health : status.p1Health;
        submitGameScore(
          'wwe-fighters',
          Math.max(100, Math.round(350 + hpLeft * 4 + status.combo * 30)),
          { mode: status.mode, difficulty: status.difficulty },
          'win'
        );
      } else {
        submitGameScore('wwe-fighters', 0, { mode: status.mode, difficulty: status.difficulty }, 'loss');
      }
    }
    prevWinnerRef.current = status.winner;
  }, [status.winner, status.youAre, status.p1Health, status.p2Health, status.combo, status.mode, status.difficulty]);

  useEffect(() => {
    const handleReset = () => {
      if (status.mode !== 'online') {
        gameRef.current?.startMatch(status.mode === 'pass-and-play' ? 'pass-and-play' : 'vs-ai', difficulty);
      }
    };
    window.addEventListener('iraya:reset', handleReset);
    return () => window.removeEventListener('iraya:reset', handleReset);
  }, [status.mode, difficulty]);

  const leaveOnline = useCallback(() => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setNetState('idle');
    setNetMessage('');
    setRoomCode('');
    setOpponentLeft(false);
  }, []);

  const backToMenu = useCallback(() => {
    leaveOnline();
    gameRef.current?.toLobby();
    setScreen('menu');
  }, [leaveOnline]);

  const attachSession = useCallback((session: NetSession) => {
    sessionRef.current = session;
    setRoomCode(session.code);
  }, []);

  const handleNetState = useCallback((state: NetState, message: string) => {
    setNetState(state);
    setNetMessage(message);
    if (sessionRef.current) {
      setNetTransport(sessionRef.current.transport);
    }
    if (state === 'connected' && sessionRef.current) {
      setOpponentLeft(false);
      setScreen('playing');
      soundEngine.playWin();
      soundEngine.playRingBell();
      gameRef.current?.startOnline(sessionRef.current);
    }
    if (state === 'closed') setOpponentLeft(true);
  }, []);

  const startLocal = (mode: 'vs-ai' | 'pass-and-play') => {
    leaveOnline();
    setScreen('playing');
    gameRef.current?.startMatch(mode, difficulty);
  };

  const createRoom = async () => {
    leaveOnline();
    setScreen('hosting');
    try {
      const session = await NetSession.host(handleNetState);
      attachSession(session);
      // the code is assigned once the broker accepts the id
      const poll = window.setInterval(() => {
        if (sessionRef.current === session && session.code) {
          setRoomCode(session.code);
          window.clearInterval(poll);
        }
        if (sessionRef.current !== session) window.clearInterval(poll);
      }, 150);
    } catch {
      setNetState('error');
      setNetMessage('Online play could not start in this browser.');
    }
  };

  const joinRoom = useCallback(
    async (rawCode: string) => {
      const code = normaliseRoomCode(rawCode);
      if (code.length < 5) {
        setNetState('error');
        setNetMessage('Room codes have 5 characters.');
        setScreen('joining');
        return;
      }
      leaveOnline();
      setScreen('joining');
      try {
        const session = await NetSession.join(code, handleNetState);
        attachSession(session);
      } catch {
        setNetState('error');
        setNetMessage('Online play could not start in this browser.');
      }
    },
    [attachSession, handleNetState, leaveOnline]
  );

  // Invite link: ?join=CODE connects automatically
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (initialJoinCode && !autoJoinedRef.current) {
      autoJoinedRef.current = true;
      void joinRoom(initialJoinCode);
    }
  }, [initialJoinCode, joinRoom]);

  const copy = async (what: 'code' | 'link') => {
    const text = what === 'code' ? roomCode : buildInviteLink(roomCode);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('fallback');
      }
      setCopied(what);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = text;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopied(what);
        window.setTimeout(() => setCopied(null), 1800);
      } catch {
        /* ignore */
      }
    }
  };

  /* ---------------------------------------------------------- touch input */
  const press = (x: number, z: number) => gameRef.current?.setTouchMove(x, z);
  const release = () => gameRef.current?.setTouchMove(0, 0);

  const dpad = (label: React.ReactNode, x: number, z: number, cls: string) => (
    <button
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic/expired pointer capture errors
        }
        press(x, z);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      className={`absolute w-12 h-12 rounded-xl bg-white/10 border border-white/20 text-white flex items-center justify-center active:bg-cyan-400/40 touch-none select-none ${cls}`}
    >
      {label}
    </button>
  );

  const inMatch = screen === 'playing' && status.phase !== 'lobby';
  const youAre = status.youAre;
  const isOnline = status.mode === 'online';
  const p1Name = isOnline ? (youAre === 1 ? 'YOU (HOST)' : 'HOST') : status.mode === 'pass-and-play' ? 'PLAYER 1' : 'YOU';
  const p2Name = isOnline ? (youAre === 2 ? 'YOU (GUEST)' : 'GUEST') : status.mode === 'pass-and-play' ? 'PLAYER 2' : `AI TITAN (${status.difficulty.toUpperCase()})`;

  const winnerText = (() => {
    if (!status.winner) return '';
    const winnerId = status.winner === 'Player 1' ? 1 : 2;
    if (isOnline) return youAre === winnerId ? 'YOU WIN!' : 'YOU LOSE';
    if (status.mode === 'vs-ai') return winnerId === 1 ? 'YOU WIN!' : 'AI WINS';
    return `${status.winner} WINS!`;
  })();

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-gradient-to-b from-lounge-900 via-slate-900 to-black select-none">
      {/* 3D Arena Viewport */}
      <div ref={containerRef} className="w-full h-full min-h-screen cursor-grab active:cursor-grabbing touch-none" />

      {/* ------------------------------------------------ MODE MENU / LOBBY */}
      {(screen === 'menu' || screen === 'hosting' || screen === 'joining') && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-md my-16 p-5 rounded-3xl bg-lounge-800/95 border border-white/10 shadow-2xl">
            {screen === 'menu' && (
              <div className="flex flex-col gap-3">
                <div className="text-center mb-1">
                  <h2 className="text-2xl font-black tracking-wide text-white">WWE ARENA</h2>
                  <p className="text-xs text-slate-400 mt-1">Pick how you want to fight</p>
                </div>

                {/* VS AI */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 mb-2 text-sm font-bold text-white">
                    <Bot className="w-4 h-4 text-cyan-400" /> Solo vs AI
                  </div>
                  <div className="flex gap-1.5 mb-2.5">
                    {(['easy', 'medium', 'hard'] as AIDifficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all ${
                          difficulty === d
                            ? 'bg-cyan-400 text-black border-cyan-300'
                            : 'bg-black/30 text-slate-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => startLocal('vs-ai')}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-sm uppercase tracking-wider active:scale-95 transition-all"
                  >
                    Fight the AI
                  </button>
                </div>

                {/* Local 2P */}
                <button
                  onClick={() => startLocal('pass-and-play')}
                  className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-left transition-all active:scale-[0.98]"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Users className="w-4 h-4 text-amber-400" /> 2 players, one keyboard
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">P1: WASD · J/K/L · Space &nbsp;|&nbsp; P2: Arrows · , . / · Enter</p>
                </button>

                {/* Online */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 mb-2 text-sm font-bold text-white">
                    <Globe className="w-4 h-4 text-rose-400" /> Play a friend online
                  </div>
                  <button
                    onClick={createRoom}
                    className="w-full py-2.5 mb-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-400 text-black font-black text-sm uppercase tracking-wider active:scale-95 transition-all"
                  >
                    Create room &amp; invite
                  </button>
                  <div className="flex gap-2">
                    <input
                      value={joinInput}
                      onChange={(e) => setJoinInput(normaliseRoomCode(e.target.value))}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') void joinRoom(joinInput);
                      }}
                      placeholder="ROOM CODE"
                      maxLength={5}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white text-center font-mono font-black tracking-[0.35em] placeholder:tracking-widest placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      onClick={() => void joinRoom(joinInput)}
                      className="px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-black uppercase tracking-wider active:scale-95 transition-all"
                    >
                      Join
                    </button>
                  </div>
                </div>
              </div>
            )}

            {screen === 'hosting' && (
              <div className="flex flex-col items-center gap-3 text-center">
                <h2 className="text-xl font-black text-white">Your room is open</h2>
                {netState === 'error' ? (
                  <p className="text-sm text-rose-400">{netMessage}</p>
                ) : roomCode ? (
                  <>
                    <p className="text-xs text-slate-400">Share this code or link with your friend</p>
                    <div className="px-6 py-3 rounded-2xl bg-black/40 border border-cyan-400/40 font-mono text-4xl font-black tracking-[0.35em] text-cyan-300">
                      {roomCode}
                    </div>
                    <div className="flex gap-2 w-full">
                      <button
                        onClick={() => copy('code')}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white active:scale-95 transition-all"
                      >
                        {copied === 'code' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        Copy code
                      </button>
                      <button
                        onClick={() => copy('link')}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white active:scale-95 transition-all"
                      >
                        {copied === 'link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}
                        Copy invite link
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-amber-300">
                      <Loader2 className="w-4 h-4 animate-spin" /> {netMessage || 'Waiting for your friend to join...'}
                    </div>
                    <p className="text-[11px] text-slate-500">Keep this tab open. The match starts automatically when they join.</p>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin" /> Creating room...
                  </div>
                )}
                <button
                  onClick={backToMenu}
                  className="flex items-center gap-1.5 mt-1 text-xs font-bold text-slate-400 hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Cancel
                </button>
              </div>
            )}

            {screen === 'joining' && (
              <div className="flex flex-col items-center gap-3 text-center">
                <h2 className="text-xl font-black text-white">Joining room {normaliseRoomCode(joinInput) || roomCode}</h2>
                {netState === 'error' ? (
                  <>
                    <p className="text-sm text-rose-400">{netMessage}</p>
                    <button
                      onClick={() => void joinRoom(normaliseRoomCode(joinInput) || roomCode)}
                      className="px-4 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-xs font-bold text-cyan-300"
                    >
                      Retry Connection
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin" /> {netMessage || 'Connecting...'}
                  </div>
                )}
                <button
                  onClick={backToMenu}
                  className="flex items-center gap-1.5 mt-1 text-xs font-bold text-slate-400 hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ----------------------------------------------------------- HUD */}
      {inMatch && (
        <>
          <div className="absolute top-16 left-0 right-0 z-30 px-4 max-w-4xl mx-auto pointer-events-none">
            <div className="flex items-center justify-between gap-3 p-3 rounded-3xl bg-lounge-800/90 backdrop-blur-xl border border-white/10 shadow-2xl">
              <FighterBar
                name={p1Name}
                health={status.p1Health}
                energy={status.p1Energy}
                action={status.p1Action}
                color="cyan"
              />
              <div className="flex flex-col items-center px-2">
                <span className="text-sm font-black text-amber-400 tracking-wider">VS</span>
                {isOnline && (
                  <span className="text-[9px] text-emerald-400 uppercase font-mono">
                    {netTransport === 'relay' ? 'relay' : 'p2p'}
                  </span>
                )}
              </div>
              <FighterBar
                name={p2Name}
                health={status.p2Health}
                energy={status.p2Energy}
                action={status.p2Action}
                color="rose"
                mirrored
              />
            </div>
          </div>

          {status.combo >= 2 && status.phase === 'fight' && (
            <div className="absolute top-40 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 text-amber-300 font-black text-2xl drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]">
              <Flame className="w-6 h-6" /> {status.combo} HIT COMBO
            </div>
          )}

          {status.phase === 'countdown' && (
            <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
              <span key={status.countdown} className="text-8xl font-black text-white drop-shadow-[0_0_30px_rgba(244,63,94,0.8)]">
                {status.countdown > 0 ? status.countdown : 'FIGHT!'}
              </span>
            </div>
          )}

          {/* Touch movement pad (visible on mobile & tablet touch viewports) */}
          <div
            data-testid="wwe-touch-dpad"
            className="lg:hidden absolute bottom-5 left-3 sm:left-5 z-30 w-32 h-32 sm:w-36 sm:h-36"
          >
            {dpad(<ChevronUp className="w-5 h-5" />, 0, 1, 'left-1/2 -translate-x-1/2 top-0 w-10 h-10 sm:w-12 sm:h-12')}
            {dpad(<ChevronDown className="w-5 h-5" />, 0, -1, 'left-1/2 -translate-x-1/2 bottom-0 w-10 h-10 sm:w-12 sm:h-12')}
            {dpad(<ChevronLeft className="w-5 h-5" />, -1, 0, 'left-0 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12')}
            {dpad(<ChevronRight className="w-5 h-5" />, 1, 0, 'right-0 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12')}
          </div>

          {/* Combat buttons (2x2 compact cluster on right for mobile/tablet, centered row on desktop) */}
          <div className="absolute bottom-5 right-3 sm:right-5 lg:left-0 lg:right-0 z-30 flex flex-col items-end lg:items-center gap-2 sm:gap-3 pointer-events-none">
            <div
              data-testid="wwe-combat-buttons"
              className="grid grid-cols-2 lg:flex lg:items-center gap-2 sm:gap-3 pointer-events-auto"
            >
              <button
                onClick={() => gameRef.current?.localAttack('punch')}
                className="flex flex-col items-center justify-center w-16 h-14 sm:w-20 sm:h-20 rounded-2xl bg-cyan-500 hover:bg-cyan-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-cyan-500/30 transition-all"
              >
                <span className="text-lg sm:text-xl">🥊</span>
                <span>PUNCH</span>
                <span className="text-[9px] opacity-70 font-mono">[J]</span>
              </button>
              <button
                onClick={() => gameRef.current?.localAttack('kick')}
                className="flex flex-col items-center justify-center w-16 h-14 sm:w-20 sm:h-20 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-amber-500/30 transition-all"
              >
                <span className="text-lg sm:text-xl">🦵</span>
                <span>KICK</span>
                <span className="text-[9px] opacity-70 font-mono">[K]</span>
              </button>
              <button
                onPointerDown={() => gameRef.current?.setTouchGuard(true)}
                onPointerUp={() => gameRef.current?.setTouchGuard(false)}
                onPointerLeave={() => gameRef.current?.setTouchGuard(false)}
                onPointerCancel={() => gameRef.current?.setTouchGuard(false)}
                className="flex flex-col items-center justify-center w-16 h-14 sm:w-20 sm:h-20 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-90 text-black font-black text-xs shadow-lg shadow-emerald-500/30 transition-all touch-none"
              >
                <Shield className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5" />
                <span>GUARD</span>
                <span className="text-[9px] opacity-70 font-mono">[L]</span>
              </button>
              <button
                disabled={(youAre === 2 ? status.p2Energy : status.p1Energy) < 100}
                onClick={() => gameRef.current?.localAttack('finisher')}
                className={`flex flex-col items-center justify-center w-16 h-14 sm:w-24 sm:h-20 rounded-2xl font-black text-xs transition-all shadow-xl ${
                  (youAre === 2 ? status.p2Energy : status.p1Energy) >= 100
                    ? 'bg-gradient-to-tr from-amber-400 to-rose-500 text-black animate-bounce shadow-rose-500/50 cursor-pointer active:scale-90'
                    : 'bg-white/10 text-slate-500 border border-white/5 cursor-not-allowed opacity-50'
                }`}
              >
                <Zap className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5 fill-current" />
                <span>SLAM!</span>
                <span className="text-[9px] opacity-80 font-mono">[SPACE]</span>
              </button>
            </div>

            <p className="hidden lg:block text-[11px] text-slate-400 font-medium tracking-wide drop-shadow text-center">
              <b>W A S D</b> move around your opponent • <b>J</b> punch (tap twice for a combo) • <b>K</b> kick • <b>L</b> hold to guard •{' '}
              <b>Space</b> finisher when the bar is full • drag to rotate the camera
            </p>
          </div>
        </>
      )}

      {/* Opponent disconnected */}
      {opponentLeft && screen === 'playing' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="flex flex-col items-center gap-3 max-w-sm w-full p-6 rounded-3xl bg-lounge-800/95 border border-white/15 shadow-2xl text-center">
            <h2 className="text-xl font-black text-white">Opponent disconnected</h2>
            <p className="text-xs text-slate-400">{netMessage || 'Your opponent left the match.'}</p>
            <button
              onClick={backToMenu}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-500 to-cyan-400 text-black font-extrabold text-sm uppercase tracking-wider active:scale-95 transition-all"
            >
              Back to menu
            </button>
          </div>
        </div>
      )}

      {/* Knockout Winner Modal */}
      {status.winner && !opponentLeft && screen === 'playing' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-4 max-w-sm w-full p-6 rounded-3xl bg-lounge-800/95 border border-white/15 shadow-2xl text-center">
            <div className="p-4 rounded-3xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border border-amber-500/30 animate-bounce">
              <Trophy className="w-10 h-10 text-amber-400" />
            </div>
            <div>
              <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10px] font-black uppercase tracking-widest">
                KNOCKOUT!
              </span>
              <h2 className="text-3xl font-black text-white tracking-wide mt-2">{winnerText}</h2>
            </div>
            <div className="flex gap-2 w-full">
              <button
                onClick={() => gameRef.current?.reset()}
                className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-500 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-sm uppercase tracking-wider shadow-xl shadow-rose-500/25 transition-all"
              >
                {youAre === 2 ? 'Ask rematch' : 'Rematch'}
              </button>
              <button
                onClick={backToMenu}
                className="px-4 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-sm active:scale-95 transition-all"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface FighterBarProps {
  name: string;
  health: number;
  energy: number;
  action: string;
  color: 'cyan' | 'rose';
  mirrored?: boolean;
}

const FighterBar: React.FC<FighterBarProps> = ({ name, health, energy, action, color, mirrored }) => {
  const nameCls = color === 'cyan' ? 'text-cyan-400' : 'text-rose-400';
  return (
    <div className="flex-1 flex flex-col gap-1.5 min-w-0">
      <div className={`flex items-center justify-between text-xs font-black gap-2 ${mirrored ? 'flex-row-reverse' : ''}`}>
        <span className={`${nameCls} truncate`}>{name}</span>
        <span className="text-white">{health}%</span>
      </div>
      <div className="w-full h-3.5 rounded-full bg-black/60 p-0.5 overflow-hidden border border-white/10">
        <div
          style={{ width: `${health}%`, marginLeft: mirrored ? 'auto' : undefined }}
          className={`h-full rounded-full transition-all duration-150 ${
            health > 30
              ? color === 'cyan'
                ? 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                : 'bg-gradient-to-l from-amber-500 to-rose-500'
              : 'bg-rose-500 animate-pulse'
          }`}
        />
      </div>
      <div className={`flex items-center gap-1.5 ${mirrored ? 'flex-row-reverse' : ''}`}>
        <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Finisher</span>
        <div className="flex-1 h-2 rounded-full bg-black/60 p-0.5 border border-amber-500/30 overflow-hidden">
          <div
            style={{ width: `${energy}%`, marginLeft: mirrored ? 'auto' : undefined }}
            className={`h-full rounded-full transition-all duration-150 ${
              energy >= 100 ? 'bg-amber-400 animate-pulse shadow-lg shadow-amber-400/50' : 'bg-gradient-to-r from-amber-600 to-amber-400'
            }`}
          />
        </div>
      </div>
      <span className={`text-[10px] font-mono text-slate-400 truncate ${mirrored ? 'text-right' : ''}`}>{action}</span>
    </div>
  );
};
