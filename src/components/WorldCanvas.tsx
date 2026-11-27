'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LoungeWorld, StationData } from '@/games/world/LoungeWorld';
import { WorldNPC } from '@/games/world/NPCManager';
import { VirtualJoystick } from './VirtualJoystick';
import { CityMinimap } from './CityMinimap';
import { WorldMapModal } from './WorldMapModal';
import { GameId } from '@/lib/types';
import { Play, Compass, Car, Footprints, Sparkles, Volume2, VolumeX, Map, MessageSquare } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

interface WorldCanvasProps {
  onLaunchGame: (gameId: GameId) => void;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({ onLaunchGame }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<LoungeWorld | null>(null);

  const [nearbyStation, setNearbyStation] = useState<StationData | null>(null);
  const [nearbyNpc, setNearbyNpc] = useState<WorldNPC | null>(null);
  const [isDriving, setIsDriving] = useState(false);
  const [isNearCar, setIsNearCar] = useState(false);
  const [isCarMuted, setIsCarMuted] = useState(soundEngine.isCarMuted);
  const [isMobile, setIsMobile] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);

  // Minimap & World state
  const [playerPos, setPlayerPos] = useState({ x: 0, z: 14 });
  const [playerYaw, setPlayerYaw] = useState(0);
  const [timeOfDay, setTimeOfDay] = useState(14.0);
  const [isNight, setIsNight] = useState(false);
  const [speed, setSpeed] = useState(0);
  const [driftInfo, setDriftInfo] = useState({ isDrifting: false, points: 0, multiplier: 1.0 });
  const [isAutodrive, setIsAutodrive] = useState(false);

  useEffect(() => {
    setIsMobile('ontouchstart' in window || navigator.maxTouchPoints > 0);

    if (!containerRef.current) return;
    const world = new LoungeWorld();
    world.onProximityChange = (station) => {
      setNearbyStation(station);
    };
    world.onNpcChange = (npc) => {
      setNearbyNpc(npc);
    };
    world.onDrivingChange = (driving) => {
      setIsDriving(driving);
    };
    world.onCarProximityChange = (near) => {
      setIsNearCar(near);
    };
    world.onTimeChange = (hours, night) => {
      setTimeOfDay(hours);
      setIsNight(night);
    };

    world.init(containerRef.current);
    worldRef.current = world;

    const interval = setInterval(() => {
      if (worldRef.current) {
        const pos = worldRef.current.isDriving
          ? worldRef.current.playerCar.group.position
          : worldRef.current.playerPosition;
        setPlayerPos({ x: pos.x, z: pos.z });
        setPlayerYaw(worldRef.current.yaw);
        setSpeed(worldRef.current.isDriving ? worldRef.current.playerCar.speed : 0);
        setIsAutodrive(worldRef.current.isAutodrive);

        if (worldRef.current.vehiclePhysics) {
          setDriftInfo({
            isDrifting: worldRef.current.vehiclePhysics.isDrifting,
            points: worldRef.current.vehiclePhysics.driftPoints,
            multiplier: worldRef.current.vehiclePhysics.driftComboMultiplier,
          });
        }
      }
    }, 66);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') {
        if (world.currentNearbyStation && world.currentNearbyStation.status === 'Playable') {
          soundEngine.playPlace('X');
          onLaunchGame(world.currentNearbyStation.id);
        } else if (world.npcManager?.currentNearbyNpc?.actionGameId) {
          soundEngine.playPlace('X');
          onLaunchGame(world.npcManager.currentNearbyNpc.actionGameId);
        }
      }
      if (e.code === 'KeyM') {
        setIsMapOpen((prev) => !prev);
        soundEngine.playPlace('O');
      }
      if (e.code === 'Escape') {
        setIsMapOpen(false);
      }
      if (e.code === 'KeyU') {
        const muted = soundEngine.toggleCarMute();
        setIsCarMuted(muted);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearInterval(interval);
      window.removeEventListener('keydown', handleKeyDown);
      world.destroy();
      worldRef.current = null;
    };
  }, [onLaunchGame]);

  const handleToggleCar = () => {
    if (worldRef.current) {
      worldRef.current.toggleDriveMode();
    }
  };

  const handleToggleDayNight = () => {
    if (worldRef.current) {
      worldRef.current.toggleDayNight();
    }
  };

  const handleTeleport = (stationId: GameId) => {
    if (worldRef.current) {
      worldRef.current.teleportTo(stationId);
    }
  };

  const handleHighwayTeleport = () => {
    if (worldRef.current) {
      worldRef.current.teleportToPosition(0, 0, 160);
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

      {/* Circular Radar Minimap, Clock & Speedometer */}
      <CityMinimap
        playerPos={playerPos}
        playerYaw={playerYaw}
        timeOfDay={timeOfDay}
        isNight={isNight}
        isDriving={isDriving}
        speed={speed}
        onToggleDayNight={handleToggleDayNight}
        onOpenMap={() => {
          setIsMapOpen(true);
          soundEngine.playPlace('O');
        }}
      />

      {/* Car Driving Prompt (Appears when near the sports car on foot) */}
      {isNearCar && !isDriving && (
        <div
          className={`absolute ${
            nearbyStation ? 'top-44' : 'top-20'
          } left-0 right-0 z-40 flex justify-center p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-200 transition-all`}
        >
          <button
            onClick={handleToggleCar}
            className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-emerald-400 text-black font-black text-sm uppercase tracking-wider shadow-2xl shadow-cyan-500/30 pointer-events-auto hover:brightness-110 active:scale-95 transition-all"
          >
            <Car className="w-5 h-5 fill-current" />
            <span>Enter & Drive Sports Car</span>
            <span className="font-mono text-xs bg-black/20 px-2 py-0.5 rounded">[F]</span>
          </button>
        </div>
      )}

      {/* Building Proximity Banner (Appears when close to any Game Building) */}
      {nearbyStation && (
        <div className="absolute top-20 left-0 right-0 z-40 flex justify-center p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row items-center gap-3 p-4 sm:px-6 sm:py-3.5 rounded-3xl bg-lounge-800/95 backdrop-blur-xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 pointer-events-auto">
            <span className="text-3xl">{nearbyStation.icon}</span>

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
                {nearbyStation.id === 'wwe-fighters'
                  ? 'Step inside the wrestling ring for full 3D combat action.'
                  : nearbyStation.status === 'Playable'
                  ? 'Walk or drive inside to start playing.'
                  : 'Under construction for subsequent phases.'}
              </p>
            </div>

            {nearbyStation.status === 'Playable' ? (
              <button
                onClick={() => {
                  soundEngine.playPlace('X');
                  onLaunchGame(nearbyStation.id);
                }}
                className="flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Enter & Play</span>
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

      {/* Interactive NPC Dialogue Speech Bubble (When standing/driving near an NPC) */}
      {!nearbyStation && nearbyNpc && (
        <div className="absolute top-20 left-0 right-0 z-40 flex justify-center p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row items-center gap-3.5 p-4 sm:px-6 sm:py-3.5 rounded-3xl bg-slate-900/95 backdrop-blur-xl border border-cyan-400/30 shadow-2xl shadow-cyan-500/20 pointer-events-auto max-w-xl">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-cyan-400" />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="font-extrabold text-white text-sm">{nearbyNpc.name}</h3>
                <span className="text-[10px] text-cyan-400 font-bold bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                  {nearbyNpc.title} • {nearbyNpc.district}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                &ldquo;{nearbyNpc.dialogue}&rdquo;
              </p>
            </div>

            {nearbyNpc.actionGameId && (
              <button
                onClick={() => {
                  soundEngine.playPlace('X');
                  onLaunchGame(nearbyNpc.actionGameId!);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 transition-all whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{nearbyNpc.actionLabel || 'Enter & Play'}</span>
                <span className="hidden sm:inline opacity-60 font-mono text-[10px] bg-black/20 px-1.5 py-0.5 rounded">
                  [E]
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Controls: Drive Car, City Map & Audio Buttons */}
      <div className="absolute top-20 left-4 z-40 flex items-center gap-2.5 pointer-events-auto">
        <button
          onClick={() => {
            setIsMapOpen(true);
            soundEngine.playPlace('O');
          }}
          className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 border border-cyan-500/40 text-xs font-bold shadow-xl transition-all active:scale-95"
          title="Open Full City Map & Gaming Hubs (M key)"
        >
          <Map className="w-4 h-4" />
          <span>City Map [M]</span>
        </button>

        <button
          onClick={handleToggleCar}
          className={`flex items-center gap-2 px-4 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 ${
            isDriving
              ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30'
              : 'bg-slate-800/80 text-slate-300 border-white/10 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Car className="w-4 h-4" />
          <span>{isDriving ? 'Exit Car [F]' : 'Drive Car [F]'}</span>
        </button>

        <button
          onClick={() => {
            const muted = soundEngine.toggleCarMute();
            setIsCarMuted(muted);
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 ${
            isCarMuted
              ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 hover:bg-rose-500/30'
              : 'bg-slate-800/80 text-slate-300 border-white/10 hover:text-white hover:bg-slate-800'
          }`}
          title="Toggle Car Audio Noise (U key)"
        >
          {isCarMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          <span>{isCarMuted ? 'Muted' : 'Sound'}</span>
        </button>
      </div>

      {/* Mobile Virtual Joystick */}
      {isMobile && (
        <div className="absolute bottom-24 left-6 z-40 pointer-events-auto">
          <VirtualJoystick onMove={handleJoystickMove} />
        </div>
      )}

      {/* Drift Points HUD Banner (Positioned top-center below Autodrive banner so it never obscures Minimap/Speedometer) */}
      {isDriving && (driftInfo.isDrifting || driftInfo.points > 0) && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center pointer-events-none animate-in fade-in zoom-in-95 duration-150">
          <div className="px-5 py-2 rounded-2xl bg-gradient-to-r from-amber-500/90 to-rose-600/90 text-white font-black text-sm tracking-wider shadow-2xl flex items-center gap-2.5 border border-white/30 backdrop-blur-md">
            <span>🔥 DRIFT</span>
            <span className="text-amber-200">+{driftInfo.points.toLocaleString()} PTS</span>
            {driftInfo.multiplier > 1.0 && (
              <span className="px-1.5 py-0.5 rounded-lg bg-black/40 text-[11px] text-amber-300 font-bold">
                x{driftInfo.multiplier.toFixed(1)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Autodrive HUD Banner */}
      {isDriving && isAutodrive && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
          <div className="px-5 py-1.5 rounded-full bg-cyan-500/80 backdrop-blur-md text-white font-black text-xs tracking-widest shadow-2xl flex items-center gap-2 border border-white/30 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>AUTODRIVE ACTIVE [C]</span>
          </div>
        </div>
      )}

      {/* Bottom Navigation Dock */}
      <div className="absolute bottom-5 left-0 right-0 z-30 flex flex-col items-center gap-2 pointer-events-none px-4">
        {/* Desktop Navigation Helper Hint */}
        {!isMobile && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[11px] text-slate-300">
            {isDriving ? (
              <>
                <Car className="w-3.5 h-3.5 text-amber-400" />
                <span><b>W:</b> Gas • <b>S:</b> Brake/Reverse • <b>A/D:</b> Steer • <b>Space:</b> Drift • <b>Shift:</b> Nitro Boost • <b>C:</b> Autodrive • <b>R:</b> Reset Car • <b>M:</b> Map • <b>F:</b> Exit</span>
              </>
            ) : (
              <>
                <Footprints className="w-3.5 h-3.5 text-cyan-400" />
                <span><b>W A S D:</b> Walk • <b>Space:</b> Jump • <b>F:</b> Drive Car • <b>M:</b> City Map & Hubs • <b>T:</b> Toggle Day/Night</span>
              </>
            )}
          </div>
        )}

        {/* Fast Travel Dock */}
        <div className="flex items-center gap-2 overflow-x-auto max-w-full p-1.5 rounded-2xl bg-lounge-800/85 backdrop-blur-md border border-white/10 shadow-2xl pointer-events-auto scrollbar-none">
          <div className="flex items-center gap-1.5 px-2.5 text-xs font-bold text-slate-400">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Fast Travel:</span>
          </div>

          {/* Scenic Highway cruise jump button */}
          <button
            onClick={handleHighwayTeleport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-xs font-semibold text-amber-300 hover:text-white transition-all whitespace-nowrap border border-amber-500/30"
            title="Fast Travel to Scenic Grand Highway for long high-speed drives"
          >
            <span>🛣️🏎️</span>
            <span>Scenic Highway</span>
          </button>

          {[
            { id: 'wwe-fighters', name: 'WWE Colosseum', icon: '🥊⚡' },
            { id: 'tictactoe-3d', name: 'Cyber Arcade', icon: '❌⭕' },
            { id: 'connect4-3d', name: 'Connect 4', icon: '🔴🟡' },
            { id: 'chess-3d', name: 'Chess Pavilion', icon: '♟️' },
            { id: 'bowling', name: 'Bowling Palace', icon: '🎳' },
            { id: 'pool-8ball', name: 'Billiards Club', icon: '🎱' },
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

      {/* Interactive Full City Map & Gaming Hubs Modal */}
      <WorldMapModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        stations={worldRef.current?.stations || []}
        playerPos={playerPos}
        playerYaw={playerYaw}
        isDriving={isDriving}
        timeOfDay={timeOfDay}
        onFastTravel={handleTeleport}
        onLaunchGame={onLaunchGame}
      />
    </div>
  );
};
