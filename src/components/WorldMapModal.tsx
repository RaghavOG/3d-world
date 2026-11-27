'use client';

import React, { useState } from 'react';
import { GameId } from '@/lib/types';
import { StationData } from '@/games/world/LoungeWorld';
import {
  X,
  Compass,
  MapPin,
  Play,
  Navigation,
  Car,
  Footprints,
  Clock,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface WorldMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  stations: StationData[];
  playerPos: { x: number; z: number };
  playerYaw: number;
  isDriving: boolean;
  timeOfDay: number;
  onFastTravel: (stationId: GameId) => void;
  onLaunchGame: (stationId: GameId) => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  isOpen,
  onClose,
  stations,
  playerPos,
  playerYaw,
  isDriving,
  timeOfDay,
  onFastTravel,
  onLaunchGame,
}) => {
  const [selectedStation, setSelectedStation] = useState<StationData | null>(
    stations[0] || null
  );
  const [activeCategory, setActiveCategory] = useState<string>('All');

  // Close map modal on Escape or KeyM
  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyM') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Format hour into 12-hour AM/PM with IST
  const hourInt = Math.floor(timeOfDay);
  const minutes = Math.floor((timeOfDay - hourInt) * 60);
  const period = hourInt >= 12 ? 'PM' : 'AM';
  const displayHour = hourInt % 12 === 0 ? 12 : hourInt % 12;
  const timeString = `${displayHour}:${minutes < 10 ? '0' : ''}${minutes} ${period} IST`;

  // Categories
  const categories = ['All', 'Combat Arena', 'Tabletop Arcade', 'Tabletop', 'Sports'];

  const filteredStations = stations.filter((st) => {
    if (activeCategory === 'All') return true;
    return st.category.toLowerCase().includes(activeCategory.toLowerCase());
  });

  // Map Coordinate Normalization (World space -140m to +140m mapped cleanly to 0% to 100%)
  const worldRange = 280; // 280 meters across for distributed city districts
  const toMapPercentX = (worldX: number) => {
    const raw = ((worldX + worldRange / 2) / worldRange) * 100;
    return Math.max(6, Math.min(94, raw));
  };
  const toMapPercentZ = (worldZ: number) => {
    const raw = ((worldZ + worldRange / 2) / worldRange) * 100;
    return Math.max(6, Math.min(94, raw));
  };

  const playerMapX = toMapPercentX(playerPos.x);
  const playerMapY = toMapPercentZ(playerPos.z);

  const handleSelect = (st: StationData) => {
    setSelectedStation(st);
    soundEngine.playHover();
  };

  const handleWarp = (st: StationData) => {
    soundEngine.playPlace('X');
    onFastTravel(st.id);
    onClose();
  };

  const handleDirectPlay = (st: StationData) => {
    if (st.status === 'Playable') {
      soundEngine.playPlace('X');
      onLaunchGame(st.id);
      onClose();
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200 select-none cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-6xl h-[92vh] max-h-[820px] rounded-3xl bg-lounge-900/95 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-slate-100 cursor-default"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-lounge-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 text-cyan-400">
              <Compass className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-wide text-white">CITY NAVIGATION & GAMING HUBS</h2>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] font-black uppercase tracking-wider border border-cyan-500/30">
                  Live Hologram
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Explore open-world arenas, entertainment venues, and instant fast-travel points.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live IST Clock */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono font-bold text-amber-400">
              <Clock className="w-3.5 h-3.5" />
              <span>{timeString}</span>
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 text-slate-400 hover:text-white transition-all border border-white/10"
              title="Close Map (Esc / M)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 px-6 py-2.5 border-b border-white/5 bg-black/30 overflow-x-auto scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                activeCategory === cat
                  ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/30'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Main Split Content: Map Viewport (Left 65%) + Hub Inspector (Right 35%) */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Holographic 2D City Map */}
          <div className="relative flex-1 h-full bg-slate-950 p-4 sm:p-6 overflow-hidden flex items-center justify-center">
            {/* High-tech City Map Grid Container */}
            <div className="relative w-full max-w-[560px] aspect-square rounded-3xl bg-lounge-950/80 border-2 border-cyan-500/20 shadow-inner overflow-hidden">
              {/* Radar Grid Lines */}
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #00f0ff 1px, transparent 1px), linear-gradient(to bottom, #00f0ff 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }}
              />

              {/* Central Highway Lines */}
              {/* North-South Avenue */}
              <div className="absolute left-[46%] right-[46%] top-0 bottom-0 bg-slate-800/80 border-x border-cyan-500/30">
                <div className="h-full w-[2px] mx-auto bg-amber-400/50" />
              </div>
              {/* East-West Crossways */}
              <div className="absolute top-[46%] bottom-[46%] left-0 right-0 bg-slate-800/80 border-y border-cyan-500/30">
                <div className="w-full h-[2px] my-auto bg-amber-400/50" />
              </div>

              {/* Central Plaza Roundabout */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-cyan-400/30 bg-cyan-950/20 flex items-center justify-center pointer-events-none">
                <div className="w-16 h-16 rounded-full border border-dashed border-cyan-400/50 animate-spin-slow" />
                <span className="absolute text-[8px] font-black uppercase text-cyan-400/80 tracking-widest">
                  Plaza
                </span>
              </div>

              {/* Station Markers / Gaming Hub Pins */}
              {filteredStations.map((st) => {
                const mx = toMapPercentX(st.position.x);
                const my = toMapPercentZ(st.position.z);
                const isSelected = selectedStation?.id === st.id;
                const dist = Math.round(
                  Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z)
                );

                return (
                  <button
                    key={st.id}
                    onClick={() => handleSelect(st)}
                    style={{ left: `${mx}%`, top: `${my}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center transition-all ${
                      isSelected ? 'z-30 scale-125' : 'z-20 hover:scale-110'
                    }`}
                  >
                    {/* Pulsing Pin Icon */}
                    <div
                      className={`relative flex items-center justify-center w-8 h-8 rounded-2xl shadow-xl transition-all ${
                        isSelected
                          ? 'bg-cyan-400 text-black shadow-cyan-400/50 ring-4 ring-cyan-400/30'
                          : 'bg-lounge-800 text-white border border-white/20 hover:border-cyan-400'
                      }`}
                    >
                      <span className="text-sm">{st.icon}</span>
                      {isSelected && (
                        <div className="absolute -inset-1 rounded-2xl border-2 border-cyan-400 animate-ping opacity-50" />
                      )}
                    </div>

                    {/* Compact Label */}
                    <span
                      className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap shadow-md ${
                        isSelected
                          ? 'bg-cyan-400 text-black'
                          : 'bg-black/75 text-slate-300 group-hover:text-white'
                      }`}
                    >
                      {st.title.split(' ')[0]} ({dist}m)
                    </span>
                  </button>
                );
              })}

              {/* Live Player Position Indicator */}
              <div
                style={{
                  left: `${playerMapX}%`,
                  top: `${playerMapY}%`,
                  transform: `translate(-50%, -50%) rotate(${-playerYaw}rad)`,
                }}
                className="absolute z-40 flex items-center justify-center transition-all duration-75 pointer-events-none"
              >
                {/* Heading Beam */}
                <div className="absolute -top-3 w-0 h-0 border-x-4 border-x-transparent border-b-6 border-b-cyan-400" />
                {/* Player Dot */}
                <div className="w-4 h-4 rounded-full bg-cyan-400 border-2 border-white shadow-xl shadow-cyan-400 ring-4 ring-cyan-400/30 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 bg-black rounded-full" />
                </div>
              </div>

              {/* Compass Compass Rose in corner */}
              <div className="absolute top-3 left-3 flex flex-col items-center bg-black/60 backdrop-blur-md px-2 py-1 rounded-xl border border-white/10 text-[10px] font-mono font-black text-cyan-400">
                <span>N ▲</span>
              </div>

              {/* Map Scale Indicator */}
              <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/10 text-[9px] font-mono text-slate-400">
                Scale: 110m City Sector
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Gaming Hub Inspector & Actions */}
          <div className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-white/10 bg-lounge-800/95 p-6 flex flex-col justify-between overflow-y-auto">
            {selectedStation ? (
              <div className="flex flex-col gap-5">
                {/* Station Banner */}
                <div className="flex items-start gap-4">
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 text-3xl shadow-xl">
                    {selectedStation.icon}
                  </div>
                  <div className="flex-1">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-1 ${
                        selectedStation.status === 'Playable'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {selectedStation.status}
                    </span>
                    <h3 className="text-xl font-black text-white leading-tight">
                      {selectedStation.title}
                    </h3>
                    <span className="text-xs text-slate-400 font-semibold">
                      {selectedStation.category}
                    </span>
                  </div>
                </div>

                {/* Telemetry Stats */}
                <div className="grid grid-cols-2 gap-2 p-3.5 rounded-2xl bg-black/40 border border-white/5">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Distance
                    </span>
                    <span className="text-sm font-black text-white font-mono">
                      {Math.round(
                        Math.hypot(
                          playerPos.x - selectedStation.position.x,
                          playerPos.z - selectedStation.position.z
                        )
                      )}
                      m away
                    </span>
                  </div>

                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Coordinates
                    </span>
                    <span className="text-sm font-bold text-cyan-400 font-mono">
                      X: {Math.round(selectedStation.position.x)}, Z:{' '}
                      {Math.round(selectedStation.position.z)}
                    </span>
                  </div>
                </div>

                {/* Hub Description */}
                <div className="flex flex-col gap-1.5">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Venue Overview
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {selectedStation.id === 'wwe-fighters'
                      ? 'The grand combat arena! Features 3D wrestling matches with jabs, dropkicks, defensive blocks, and cinematic finisher slams against AI or in pass-and-play.'
                      : selectedStation.id === 'tictactoe-3d'
                      ? 'Cyber tabletop pavilion with metallic holographic pieces, Minimax AI difficulty levels, and 3D spatial camera controls.'
                      : selectedStation.id === 'connect4-3d'
                      ? 'Vertical gravity-dropping 4-in-a-row checkers with realistic drop physics and tactical opponent AI.'
                      : selectedStation.id === 'bowling'
                      ? 'Ten-pin hardwood bowling alleys with spin physics and pin collision dynamics.'
                      : selectedStation.id === 'pool-8ball'
                      ? 'Championship 8-ball billiards hall with cue power gauge, rail cushions, and pocket trajectory guides.'
                      : 'High-tech gaming lounge hub with immersive 3D multiplayer mini-games.'}
                  </p>
                </div>

                {/* Player Current State Status */}
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 border border-white/5 text-xs text-slate-300">
                  {isDriving ? (
                    <>
                      <Car className="w-4 h-4 text-amber-400" />
                      <span>Driving Sports Car (Fast Travel will warp car + driver)</span>
                    </>
                  ) : (
                    <>
                      <Footprints className="w-4 h-4 text-cyan-400" />
                      <span>On Foot (Fast Travel will teleport avatar directly)</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-center text-slate-500">
                <MapPin className="w-8 h-8 mb-2 opacity-50" />
                <p className="text-xs">Select any Gaming Hub pin on the map to inspect details.</p>
              </div>
            )}

            {/* Action Buttons */}
            {selectedStation && (
              <div className="flex flex-col gap-2.5 pt-4 border-t border-white/10 mt-4">
                <button
                  onClick={() => handleWarp(selectedStation)}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-xl shadow-cyan-500/25 transition-all"
                >
                  <Navigation className="w-4 h-4 fill-current" />
                  <span>Fast Travel Here</span>
                </button>

                {selectedStation.status === 'Playable' && (
                  <button
                    onClick={() => handleDirectPlay(selectedStation)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-extrabold text-xs uppercase tracking-wider border border-white/10 transition-all"
                  >
                    <Play className="w-4 h-4 fill-current text-cyan-400" />
                    <span>Enter Arena Now</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
