'use client';

import React, { useEffect, useState } from 'react';
import { User, Sparkles, X, ArrowRight } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface NamePromptModalProps {
  isOpen: boolean;
  initialName: string;
  onSave: (name: string) => void;
  onSkip: () => void;
}

export const NamePromptModal: React.FC<NamePromptModalProps> = ({
  isOpen,
  initialName,
  onSave,
  onSkip,
}) => {
  const [draft, setDraft] = useState(initialName);

  useEffect(() => {
    if (isOpen) {
      setDraft(initialName);
    }
  }, [isOpen, initialName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim().slice(0, 18);
    soundEngine.playPlace('O');
    onSave(cleaned);
  };

  return (
    <div
      onClick={() => onSkip()}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-slate-900/95 border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 p-6 text-white"
      >
        <button
          type="button"
          onClick={() => {
            soundEngine.playPlace('X');
            onSkip();
          }}
          aria-label="Skip name entry"
          className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
            <User className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Welcome to IRAYA 3D</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">Choose a Display Name</h2>
          </div>
        </div>

        <p className="text-xs text-slate-400 mb-4 leading-relaxed">
          Optional — enter a nickname to show above your 3D character, or skip right into the city as a guest.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={18}
              autoFocus
              placeholder="e.g. DriftKing, CyberAce... (optional)"
              className="w-full px-4 py-3 rounded-2xl bg-slate-950/80 border border-white/15 focus:border-cyan-400 focus:outline-none text-sm font-semibold text-white placeholder:text-slate-500 transition-colors"
            />
            <div className="flex justify-between mt-1.5 px-1 text-[10px] text-slate-500">
              <span>Shown on your 3D nameplate</span>
              <span>{draft.trim().length}/18</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playPlace('X');
                onSkip();
              }}
              className="flex-1 py-2.5 px-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 hover:text-white transition-all active:scale-95"
            >
              Skip (Guest)
            </button>
            <button
              type="submit"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 text-slate-950 text-xs font-extrabold uppercase tracking-wider shadow-lg shadow-cyan-500/25 transition-all active:scale-95"
            >
              <span>{draft.trim() ? 'Save & Enter' : 'Enter City'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
