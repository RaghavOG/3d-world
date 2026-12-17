'use client';

import React, { useEffect, useState } from 'react';
import { CAR_SPECS } from '@/games/world/physics/CarSpecs';
import { GARAGE_UPGRADES, getProgression, purchaseUpgrade, equipHornStyle, ProgressionState } from '@/lib/progression';
import { soundEngine } from '@/lib/soundEngine';
import { X, Car, Palette, Gauge, ShieldCheck, Zap, Coins, Check } from 'lucide-react';

interface GarageModalProps {
  isOpen: boolean;
  activeCarId: string;
  activePaintHex: number | null;
  onClose: () => void;
  onSelectCar: (specId: string) => void;
  onSelectPaint: (hexColor: number) => void;
}

const PAINT_SWATCHES: Array<{ name: string; hex: number; css: string }> = [
  { name: 'Cyan Pulse', hex: 0x06b6d4, css: '#06b6d4' },
  { name: 'Crimson Viper', hex: 0xe11d48, css: '#e11d48' },
  { name: 'Solar Gold', hex: 0xf59e0b, css: '#f59e0b' },
  { name: 'Emerald Venom', hex: 0x10b981, css: '#10b981' },
  { name: 'Ultraviolet', hex: 0x8b5cf6, css: '#8b5cf6' },
  { name: 'Sunset Orange', hex: 0xf97316, css: '#f97316' },
  { name: 'Midnight Pearl', hex: 0x1e293b, css: '#1e293b' },
  { name: 'Ice Silver', hex: 0xe2e8f0, css: '#e2e8f0' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  isOpen,
  activeCarId,
  activePaintHex,
  onClose,
  onSelectCar,
  onSelectPaint,
}) => {
  const [prog, setProg] = useState<ProgressionState>(() => getProgression());
  const [shopMsg, setShopMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setProg(getProgression());
      setShopMsg(null);
    }
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xl animate-in fade-in duration-150 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] rounded-3xl bg-slate-900/95 border border-orange-500/35 shadow-2xl flex flex-col overflow-hidden text-slate-100"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/20 border border-orange-400/40 flex items-center justify-center text-orange-400 text-lg">
              🔧
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-wide text-white">
                TURBO CUSTOMS GARAGE
              </h2>
              <p className="text-xs text-slate-400">
                Swap 7 cars, apply custom paint, or spend IRAYA Coins on tuner upgrades
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-black">
              <Coins className="w-3.5 h-3.5" />
              <span>{prog.coins.toLocaleString()}</span>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-2xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white border border-white/10"
              title="Close Garage (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {/* Paint & Underglow Section */}
          <section>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-orange-300 mb-2.5">
              <Palette className="w-4 h-4" />
              <span>Custom Paint &amp; Neon Underglow</span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {PAINT_SWATCHES.map((sw) => {
                const selected = activePaintHex === sw.hex;
                return (
                  <button
                    key={sw.name}
                    onClick={() => onSelectPaint(sw.hex)}
                    title={sw.name}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all active:scale-95 ${
                      selected
                        ? 'bg-white/15 border-orange-400 ring-2 ring-orange-400/40'
                        : 'bg-white/5 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full border-2 border-white/40 shadow-inner"
                      style={{ backgroundColor: sw.css }}
                    />
                    <span className="text-[10px] font-semibold text-slate-300 truncate max-w-full">
                      {sw.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 7-Car Fleet Selector */}
          <section>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cyan-300 mb-2.5">
              <Car className="w-4 h-4" />
              <span>Select Vehicle ({CAR_SPECS.length} Cars)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CAR_SPECS.map((spec) => {
                const isActive = spec.id === activeCarId;
                const topKmh = Math.round(spec.boostSpeed * 3.6);
                const hexCss = `#${spec.color.toString(16).padStart(6, '0')}`;
                return (
                  <button
                    key={spec.id}
                    onClick={() => {
                      onSelectCar(spec.id);
                      onClose();
                    }}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                      isActive
                        ? 'bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/15'
                        : 'bg-slate-800/70 border-white/10 hover:border-cyan-400/40 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3.5 h-10 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: hexCss }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-white truncate">{spec.name}</span>
                          {spec.hasPoliceLightbar && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[9px] font-bold uppercase">
                              PD
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                          <span className="flex items-center gap-1">
                            <Gauge className="w-3 h-3 text-cyan-400" />
                            {topKmh} km/h
                          </span>
                          <span className="flex items-center gap-1">
                            <Zap className="w-3 h-3 text-amber-400" />
                            Acc {spec.peakAccel}
                          </span>
                          <span className="flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-400" />
                            Grip {spec.grip}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase shrink-0 ${
                        isActive
                          ? 'bg-cyan-400 text-black'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {isActive ? 'Equipped' : 'Drive'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tuner Shop & Horns (Coin Unlocks) */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Zap className="w-4 h-4" />
                <span>Performance &amp; Horn Shop</span>
              </div>
              {shopMsg && <span className="text-[11px] font-bold text-cyan-300">{shopMsg}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GARAGE_UPGRADES.map((up) => {
                const owned = prog.ownedUpgrades.includes(up.id);
                const isEquippedHorn = up.hornStyle && prog.equippedHorn === up.hornStyle;
                return (
                  <button
                    key={up.id}
                    onClick={() => {
                      if (owned && up.hornStyle) {
                        const next = equipHornStyle(up.hornStyle);
                        setProg(next);
                        soundEngine.playCarHonk(up.hornStyle);
                        setShopMsg(`Equipped ${up.name}!`);
                      } else {
                        const res = purchaseUpgrade(up.id);
                        setProg(res.state);
                        setShopMsg(res.message);
                        if (res.ok) soundEngine.playWin();
                        else soundEngine.playThud(0.15, 90);
                      }
                    }}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                      isEquippedHorn || (owned && !up.hornStyle)
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-white/5 border-white/10 hover:border-amber-400/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl">{up.icon}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">{up.name}</div>
                        <div className="text-[10px] text-slate-400 leading-tight">{up.description}</div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase shrink-0 flex items-center gap-1 ${
                        isEquippedHorn || (owned && !up.hornStyle)
                          ? 'bg-emerald-400 text-black'
                          : owned
                          ? 'bg-cyan-400 text-black'
                          : 'bg-amber-400 text-black'
                      }`}
                    >
                      {isEquippedHorn || (owned && !up.hornStyle) ? (
                        <>
                          <Check className="w-3 h-3" /> Active
                        </>
                      ) : owned ? (
                        'Equip'
                      ) : (
                        `${up.cost} 🪙`
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
