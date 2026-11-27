'use client';

import React from 'react';
import { Sun, Moon, Gauge } from 'lucide-react';

interface CityMinimapProps {
  playerPos: { x: number; z: number };
  playerYaw: number;
  timeOfDay: number;
  isNight: boolean;
  isDriving: boolean;
  speed: number;
  onToggleDayNight: () => void;
  onOpenMap?: () => void;
}

export const CityMinimap: React.FC<CityMinimapProps> = ({
  playerPos,
  playerYaw,
  timeOfDay,
  isNight,
  isDriving,
  speed,
  onToggleDayNight,
  onOpenMap,
}) => {
  // Format hour into 12-hour AM/PM with IST (Indian Standard Time)
  const hourInt = Math.floor(timeOfDay);
  const minutes = Math.floor((timeOfDay - hourInt) * 60);
  const period = hourInt >= 12 ? 'PM' : 'AM';
  const displayHour = hourInt % 12 === 0 ? 12 : hourInt % 12;
  const timeString = `${displayHour}:${minutes < 10 ? '0' : ''}${minutes} ${period}`;

  const isSunset = timeOfDay >= 17.2 && timeOfDay <= 19.3;
  const timePhaseLabel = isSunset ? 'Sunset' : isNight ? 'Night' : 'Daylight';

  // Minimap coordinate mapping (-45 to +45 in world space maps to 0 to 120 px)
  const mapSize = 120;
  const scale = mapSize / 90; // 90 meters across
  const mapCenterX = mapSize / 2;
  const mapCenterY = mapSize / 2;

  const playerMapX = Math.max(8, Math.min(mapSize - 8, mapCenterX + playerPos.x * scale));
  const playerMapY = Math.max(8, Math.min(mapSize - 8, mapCenterY + playerPos.z * scale));

  const buildings = [
    { x: 0, z: -26, icon: '🥊', color: '#f43f5e' }, // WWE
    { x: -20, z: -6, icon: '❌', color: '#00f0ff' }, // Arcade
    { x: -20, z: 10, icon: '🔴', color: '#f43f5e' }, // Connect 4
    { x: -20, z: 26, icon: '♟️', color: '#f59e0b' }, // Chess
    { x: 20, z: -6, icon: '🧱', color: '#10b981' }, // Stacker
    { x: 20, z: 10, icon: '🏒', color: '#38bdf8' }, // Hockey
    { x: 20, z: 26, icon: '🎳', color: '#a855f7' }, // Bowling
    { x: 0, z: 36, icon: '🎱', color: '#059669' }, // Pool
  ];

  const kmh = Math.round(Math.abs(speed) * 3.6);

  return (
    <div className="fixed top-16 right-4 z-40 flex flex-col items-end gap-2 pointer-events-none select-none">
      {/* Day / Night Clock Widget */}
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-lounge-800/90 backdrop-blur-md border border-white/10 shadow-xl pointer-events-auto">
        <button
          onClick={onToggleDayNight}
          title="Toggle Day / Night"
          className={`p-1.5 rounded-xl transition-all active:scale-90 ${
            isNight ? 'bg-indigo-500/20 text-indigo-400' : 'bg-amber-500/20 text-amber-400'
          }`}
        >
          {isNight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
        <div className="flex flex-col">
          <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
            {timePhaseLabel}
          </span>
          <span className="text-xs font-mono font-bold text-white tracking-wide">
            {timeString}
          </span>
        </div>
      </div>

      {/* Speedometer (Only visible when driving car) */}
      {isDriving && (() => {
        const displayKmh = Number.isFinite(kmh) ? Math.max(0, kmh) : 0;
        return (
          <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-black/85 backdrop-blur-md border border-amber-500/30 shadow-2xl pointer-events-auto animate-in zoom-in-95 duration-200">
            <Gauge className="w-5 h-5 text-amber-400 animate-pulse" />
            <div className="flex flex-col items-center">
              <span className="text-2xl font-black text-white font-mono leading-none tracking-tight">
                {displayKmh}
              </span>
              <span className="text-[9px] text-amber-400 font-bold uppercase tracking-widest">
                KM / H
              </span>
            </div>
            <div className="flex flex-col items-center pl-2 border-l border-white/10 text-[10px] font-bold text-slate-400">
              <span>GEAR</span>
              <span className="text-cyan-400 font-mono text-xs">
                {speed < -0.3
                  ? 'R'
                  : displayKmh === 0
                  ? 'P'
                  : displayKmh > 190
                  ? 'BOOST'
                  : displayKmh > 180
                  ? '6'
                  : displayKmh > 140
                  ? '5'
                  : displayKmh > 100
                  ? '4'
                  : displayKmh > 65
                  ? '3'
                  : displayKmh > 28
                  ? '2'
                  : '1'}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Circular Radar Minimap (Click to Expand Full World Map) */}
      <div
        onClick={onOpenMap}
        title="Click to Open Full City Map [M]"
        className="relative w-[120px] h-[120px] rounded-full bg-lounge-800/90 backdrop-blur-md border-2 border-white/15 shadow-2xl overflow-hidden pointer-events-auto cursor-pointer hover:border-cyan-400/70 hover:scale-105 active:scale-95 transition-all group"
      >
        {/* Radar Crosshairs */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-full h-[1px] bg-white/5" />
          <div className="h-full w-[1px] bg-white/5 absolute" />
          <div className="w-20 h-20 rounded-full border border-white/5 absolute" />
        </div>

        {/* Road representations on radar */}
        {/* Main Avenue */}
        <div className="absolute left-[54px] top-0 bottom-0 w-[12px] bg-slate-700/40 pointer-events-none" />
        {/* Cross Avenue */}
        <div className="absolute top-[54px] left-0 right-0 h-[12px] bg-slate-700/40 pointer-events-none" />

        {/* Building Pins */}
        {buildings.map((b, i) => {
          const bx = mapCenterX + b.x * scale;
          const by = mapCenterY + b.z * scale;
          return (
            <div
              key={i}
              style={{ left: `${bx}px`, top: `${by}px` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] transform drop-shadow pointer-events-none"
            >
              {b.icon}
            </div>
          );
        })}

        {/* Player Indicator (Red/Cyan Arrow facing direction) */}
        <div
          style={{
            left: `${playerMapX}px`,
            top: `${playerMapY}px`,
            transform: `translate(-50%, -50%) rotate(${playerYaw}rad)`,
          }}
          className="absolute w-3 h-3 flex items-center justify-center pointer-events-none"
        >
          <div className="w-2.5 h-2.5 bg-cyan-400 rounded-full shadow-lg shadow-cyan-400/80 border border-white" />
        </div>

        {/* Compass Cardinal 'N' */}
        <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-black text-cyan-400 font-mono pointer-events-none">
          N
        </span>

        {/* Hover Hint Overlay */}
        <div className="absolute inset-0 bg-cyan-500/20 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-events-none">
          <span className="text-[10px] font-black text-white bg-black/70 px-2 py-0.5 rounded-full uppercase tracking-wider border border-cyan-400/50">
            Map [M]
          </span>
        </div>
      </div>
    </div>
  );
};
