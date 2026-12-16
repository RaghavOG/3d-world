'use client';

import React, { useEffect, useState } from 'react';
import { NetState, NetTransport, buildInviteLink, normaliseRoomCode } from '@/lib/netplay';
import { Globe, Copy, Check, Link2, Loader2, X, Users } from 'lucide-react';

interface OnlineRoomModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  gameParam: string;
  roomCode: string;
  netState: NetState;
  netTransport: NetTransport;
  netMessage: string;
  initialJoinCode?: string;
  onHost: () => void;
  onJoin: (code: string) => void;
  onLeave: () => void;
  onClose: () => void;
}

export const OnlineRoomModal: React.FC<OnlineRoomModalProps> = ({
  isOpen,
  title,
  subtitle = 'Play live with a friend using WebRTC + automatic cloud relay.',
  gameParam,
  roomCode,
  netState,
  netTransport,
  netMessage,
  initialJoinCode,
  onHost,
  onJoin,
  onLeave,
  onClose,
}) => {
  const [joinInput, setJoinInput] = useState(initialJoinCode ? normaliseRoomCode(initialJoinCode) : '');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (initialJoinCode) setJoinInput(normaliseRoomCode(initialJoinCode));
  }, [initialJoinCode]);

  if (!isOpen) return null;

  const copyText = async (which: 'code' | 'link', val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(which);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      /* ignore clipboard deny */
    }
  };

  const isBusy = netState === 'opening' || netState === 'waiting' || netState === 'connecting';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-slate-900/95 border border-cyan-500/30 rounded-3xl shadow-2xl overflow-hidden p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
              <Globe className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">{title}</h2>
              <p className="text-[11px] text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {netState === 'connected' ? (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-black text-emerald-300 uppercase">
                <Users className="w-4 h-4" /> Friend Connected ({roomCode})
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/40 text-cyan-300 font-bold uppercase">
                {netTransport === 'relay' ? 'Cloud Relay' : 'WebRTC P2P'}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-emerald-400 text-black font-black text-xs uppercase"
              >
                Back to Game
              </button>
              <button
                onClick={onLeave}
                className="px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold text-xs uppercase"
              >
                Disconnect
              </button>
            </div>
          </div>
        ) : roomCode && (netState === 'waiting' || netState === 'opening') ? (
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-bold uppercase">Room Code</span>
              <span className="flex items-center gap-1.5 text-[11px] text-amber-300 font-bold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Waiting for friend...
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-black/50 border border-cyan-500/30">
              <span className="text-2xl font-black font-mono tracking-[0.25em] text-cyan-300">{roomCode}</span>
              <button
                onClick={() => copyText('code', roomCode)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                {copied === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied === 'code' ? 'Copied' : 'Code'}</span>
              </button>
            </div>
            <button
              onClick={() => copyText('link', buildInviteLink(roomCode, gameParam))}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-bold"
            >
              {copied === 'link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}
              <span>{copied === 'link' ? 'Invite Link Copied!' : 'Copy Direct Invite Link'}</span>
            </button>
            <button
              onClick={onLeave}
              className="py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 text-xs font-bold"
            >
              Cancel Room
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <button
              onClick={onHost}
              disabled={isBusy}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 text-black font-black text-xs uppercase tracking-wider shadow-xl disabled:opacity-60"
            >
              {isBusy ? 'Connecting...' : 'Create Online Room'}
            </button>

            <div className="flex items-center gap-2 text-[10px] text-slate-500 uppercase font-bold">
              <div className="flex-1 h-px bg-white/10" />
              <span>OR JOIN WITH CODE</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <div className="flex gap-2">
              <input
                value={joinInput}
                onChange={(e) => setJoinInput(normaliseRoomCode(e.target.value))}
                placeholder="ABCDE"
                maxLength={5}
                className="flex-1 px-4 py-2.5 rounded-xl bg-black/50 border border-white/15 text-center font-mono text-base font-black tracking-[0.2em] text-white uppercase focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={() => joinInput.length >= 4 && onJoin(joinInput)}
                disabled={joinInput.length < 4 || isBusy}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:brightness-110 disabled:opacity-40 text-black font-black text-xs uppercase"
              >
                Join
              </button>
            </div>

            {netMessage && (
              <p className={`text-xs text-center ${netState === 'error' ? 'text-rose-400' : 'text-slate-400'}`}>
                {netMessage}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
