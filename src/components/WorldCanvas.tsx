'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LoungeWorld, StationData } from '@/games/world/LoungeWorld';
import { VirtualJoystick } from './VirtualJoystick';
import { GameId } from '@/lib/types';
import { Play, Zap, Compass, MapPin, Footprints, ChevronRight } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface WorldCanvasProps {
  onLaunchGame: (gameId: GameId) => void;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({ onLaunchGame }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<LoungeWorld | null>(null);

  const [nearbyStation, setNearbyStation] = useState<StationData | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile('ontouchstart' in window || navigator.maxTouchPoints > 0);

    if (!containerRef.current) return;
    const world = new LoungeWorld();
    world.onProximityChange = (station) => {
      setNearbyStation(station);
    };
    world.init(containerRef.current);
    worldRef.current = world;

    // Listen for 'E' key to interact
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') {
        if (world.currentNearbyStation && world.currentNearbyStation.status === 'Playable') {
          soundEngine.playPlace('X');
          onLaunchGame(world.currentNearbyStation.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      world.destroy();
      worldRef.current = null;
    };
  }, [onLaunchGame]);

  const handleTeleport = (stationId: GameId) => {
    if (worldRef.current) {
      worldRef.current.teleportTo(stationId);
    }
  };

  const handleJoystickMove = (vec: { x: number; y: number }) => {
    if (worldRef.current) {
      worldRef.current.virtualJoystick.x = vec.x;
      worldRef.current.virtualJoystick.y = vec.y;
    }
  };

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-lounge-900 select-none">
      {/* 3D World Canvas Viewport */}
      <div
        ref={containerRef}
        className="w-full h-full min-h-screen cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Proximity Interaction Banner (Appears when close to any station) */}
      {nearbyStation && (
        <div className="absolute top-20 left-0 right-0 z-40 flex justify-center p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row items-center gap-3 p-4 sm:px-6 sm:py-3.5 rounded-3xl bg-lounge-800/95 backdrop-blur-xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 pointer-events-auto">
            <span className="text-2xl">{nearbyStation.icon}</span>

            <div className="text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="font-extrabold text-white text-base">{nearbyStation.title}</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    nearbyStation.status === 'Playable'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}
                >
                  {nearbyStation.status}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {nearbyStation.status === 'Playable'
                  ? 'Walk up and play this real-world 3D simulation.'
                  : 'Under construction for subsequent phases.'}
              </p>
            </div>

            {nearbyStation.status === 'Playable' ? (
              <button
                onClick={() => {
                  soundEngine.playPlace('X');
                  onLaunchGame(nearbyStation.id);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-cyan-500/25 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Station</span>
                <span className="hidden sm:inline opacity-60 font-mono text-[10px] bg-black/20 px-1.5 py-0.5 rounded">
                  [E]
                </span>
              </button>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-white/5 text-slate-400 text-xs font-semibold">
                Coming Next
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Virtual Joystick (Bottom Left) */}
      {isMobile && (
        <div className="absolute bottom-24 left-6 z-40 pointer-events-auto">
          <VirtualJoystick onMove={handleJoystickMove} />
        </div>
      )}

      {/* Bottom Fast-Travel Station Carousel */}
      <div className="absolute bottom-5 left-0 right-0 z-30 flex flex-col items-center gap-2 pointer-events-none px-4">
        {/* Desktop Navigation Helper Hint */}
        {!isMobile && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/5 text-[11px] text-slate-400">
            <Footprints className="w-3.5 h-3.5 text-cyan-400" />
            <span>Use <b>W A S D</b> or Arrow Keys to walk • Drag to look around • Walk near any table</span>
          </div>
        )}

        {/* Fast Travel Dock */}
        <div className="flex items-center gap-2 overflow-x-auto max-w-full p-1.5 rounded-2xl bg-lounge-800/80 backdrop-blur-md border border-white/10 shadow-2xl pointer-events-auto scrollbar-none">
          <div className="flex items-center gap-1.5 px-2.5 text-xs font-bold text-slate-400">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Teleport:</span>
          </div>

          {[
            { id: 'tictactoe-3d', name: 'Tic-Tac-Toe', icon: '❌⭕', active: true },
            { id: 'connect4-3d', name: 'Connect 4', icon: '🔴🟡', active: false },
            { id: 'tower-stacker', name: 'Stacker', icon: '🧱', active: false },
            { id: 'air-hockey', name: 'Air Hockey', icon: '🏒', active: false },
            { id: 'pool-8ball', name: '8-Ball Pool', icon: '🎱', active: false },
            { id: 'bowling', name: 'Bowling', icon: '🎳', active: false },
            { id: 'mini-golf', name: 'Mini Golf', icon: '⛳', active: false },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handleTeleport(item.id as GameId)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-xs font-medium text-slate-300 hover:text-white transition-all whitespace-nowrap border border-white/5"
            >
              <span>{item.icon}</span>
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
