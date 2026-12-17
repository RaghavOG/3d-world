'use client';

import React, { useEffect, useState } from 'react';
import { GameId } from '@/lib/types';
import { StationData } from '@/games/world/LoungeWorld';
import { CITY_LANDMARKS, CityLandmarkDef } from '@/games/world/CityLandmarks';
import { RING, RING_ROUNDABOUTS } from '@/games/world/RingRoad';
import { HARBOR_CANAL } from '@/games/world/HarborCanal';
import { STUNT_RAMPS, SPEED_TRAPS } from '@/games/world/WorldExtras';
import { GOLDEN_ORBS } from '@/games/world/CityMissions';
import { getProgression } from '@/lib/progression';
import { computeGridGpsRoute } from '@/lib/gpsRoute';
import {
  X,
  Compass,
  MapPin,
  Play,
  Navigation,
  Car,
  Footprints,
  Clock,
  ZoomIn,
  ZoomOut,
  LocateFixed,
  Search,
  Route,
} from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';

export interface MapMarkerPoint {
  x: number;
  z: number;
  yaw?: number;
  label?: string;
}

interface WorldMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  stations: StationData[];
  playerPos: { x: number; z: number };
  playerYaw: number;
  isDriving: boolean;
  timeOfDay: number;
  trafficPositions?: MapMarkerPoint[];
  parkedCarPositions?: MapMarkerPoint[];
  friendMarker?: { x: number; z: number; label: string } | null;
  waypoint?: { x: number; z: number; label: string } | null;
  onSetWaypoint?: (wp: { x: number; z: number; label: string } | null) => void;
  onFastTravel: (stationId: GameId) => void;
  onTeleportCoords?: (x: number, z: number) => void;
  onLaunchGame: (stationId: GameId) => void;
}

const SHORT_LABELS: Record<string, string> = {
  'wwe-fighters': 'WWE Arena',
  'tictactoe-3d': 'Tic-Tac-Toe',
  'connect4-3d': 'Connect 4',
  'chess-3d': 'Chess',
  'tower-stacker': 'Stacker',
  'air-hockey': 'Air Hockey',
  bowling: 'Bowling',
  'pool-8ball': '8-Ball Pool',
  'darts-501': 'Darts 501',
  'mini-golf': 'Mini Golf',
  'table-tennis': 'Ping-Pong',
};

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  isOpen,
  onClose,
  stations,
  playerPos,
  playerYaw,
  isDriving,
  timeOfDay,
  trafficPositions = [],
  parkedCarPositions = [],
  friendMarker = null,
  waypoint = null,
  onSetWaypoint,
  onFastTravel,
  onTeleportCoords,
  onLaunchGame,
}) => {
  const [selectedStation, setSelectedStation] = useState<StationData | null>(
    stations[0] || null
  );
  const [selectedLandmark, setSelectedLandmark] = useState<CityLandmarkDef | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [followPlayer, setFollowPlayer] = useState<boolean>(false);
  const [panOffset, setPanOffset] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const dragRef = React.useRef<{ active: boolean; moved: boolean; startX: number; startY: number; startPanX: number; startPanZ: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanZ: 0,
  });

  // Ensure a station is selected when stations load
  useEffect(() => {
    if (isOpen && stations.length > 0 && !selectedStation && !selectedLandmark) {
      setSelectedStation(stations[0]);
    }
  }, [isOpen, stations, selectedStation, selectedLandmark]);

  // Close map modal on Escape or KeyM
  useEffect(() => {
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

  const categories = ['All', 'Combat Arena', 'Tabletop', 'Sports', 'Arcade & Targets', 'Civic & Shops', 'Medical', 'Education'];
  const q = searchQuery.trim().toLowerCase();

  const filteredStations = stations.filter((st) => {
    if (q && !st.title.toLowerCase().includes(q) && !st.category.toLowerCase().includes(q)) return false;
    if (activeCategory === 'All') return true;
    if (['Civic & Shops', 'Medical', 'Education'].includes(activeCategory)) return false;
    if (activeCategory === 'Arcade & Targets') {
      return st.category.toLowerCase().includes('arcade') || st.category.toLowerCase().includes('target');
    }
    return st.category.toLowerCase().includes(activeCategory.toLowerCase());
  });

  const filteredLandmarks = CITY_LANDMARKS.filter((lm) => {
    if (q && !lm.name.toLowerCase().includes(q) && !lm.category.toLowerCase().includes(q) && !lm.shortLabel.toLowerCase().includes(q)) {
      return false;
    }
    if (activeCategory === 'All') return true;
    if (activeCategory === 'Civic & Shops') {
      return ['Civic', 'Shopping', 'Transport', 'Finance', 'Entertainment', 'Auto', 'Dining'].includes(lm.category);
    }
    if (['Medical', 'Education'].includes(activeCategory)) {
      return lm.category === activeCategory;
    }
    return false;
  });

  // Full city satellite view covering Ring Boulevard (radius 260m around 40,40), Harbor Canal (x=328), and all districts
  const baseSpan = 640 / zoom;
  const baseCenterX = followPlayer ? playerPos.x : 40;
  const baseCenterZ = followPlayer ? playerPos.z : 40;
  const centerX = baseCenterX + panOffset.x;
  const centerZ = baseCenterZ + panOffset.z;

  const toMapPercentX = (worldX: number) =>
    ((worldX - (centerX - baseSpan / 2)) / baseSpan) * 100;
  const toMapPercentZ = (worldZ: number) =>
    ((worldZ - (centerZ - baseSpan / 2)) / baseSpan) * 100;

  const clampPct = (v: number) => Math.max(4, Math.min(96, v));

  const playerMapX = clampPct(toMapPercentX(playerPos.x));
  const playerMapY = clampPct(toMapPercentZ(playerPos.z));

  const handleSelect = (st: StationData) => {
    setSelectedLandmark(null);
    setSelectedStation(st);
    soundEngine.playHover();
  };

  const handleSelectLandmark = (lm: CityLandmarkDef) => {
    setSelectedStation(null);
    setSelectedLandmark(lm);
    soundEngine.playHover();
  };

  const handleWarpLandmark = (lm: CityLandmarkDef) => {
    if (!onTeleportCoords) return;
    soundEngine.playPlace('O');
    // Drop player outside front entrance pad so they never spawn inside the building collider
    const frontDist = lm.depth / 2 + 5.5;
    const tx = lm.x + Math.sin(lm.yaw) * frontDist;
    const tz = lm.z + Math.cos(lm.yaw) * frontDist;
    onTeleportCoords(tx, tz);
    onClose();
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

  const handleMapBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    if (!onTeleportCoords) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pctX = (e.clientX - rect.left) / rect.width;
    const pctZ = (e.clientY - rect.top) / rect.height;
    const targetX = centerX - baseSpan / 2 + pctX * baseSpan;
    const targetZ = centerZ - baseSpan / 2 + pctZ * baseSpan;
    soundEngine.playPlace('O');
    onTeleportCoords(targetX, targetZ);
    onClose();
  };

  const activeRoutePts = waypoint ? computeGridGpsRoute(playerPos, waypoint) : [];

  // City blocks & parks aligned cleanly inside road corridors (-280, -120, +40, +200, +360)
  const cityBlocks = [
    { x: -98, z: -252, w: 116, h: 110, kind: 'district', label: 'NORTH MIDTOWN' },
    { x: 60, z: -252, w: 118, h: 110, kind: 'park', label: 'Civic Precints' },
    { x: -250, z: -98, w: 108, h: 116, kind: 'district', label: 'NW TECH PARK' },
    { x: -98, z: -98, w: 116, h: 116, kind: 'district', label: 'DOWNTOWN ARENAS' },
    { x: 60, z: -98, w: 118, h: 116, kind: 'park', label: 'Victory Greens' },
    { x: 220, z: -98, w: 116, h: 276, kind: 'district', label: 'EAST BOULEVARD' },
    { x: -250, z: 60, w: 108, h: 118, kind: 'park', label: 'West Fire & Greens' },
    { x: -98, z: 60, w: 116, h: 118, kind: 'park', label: 'South Gardens' },
    { x: 60, z: 60, w: 118, h: 118, kind: 'highway', label: 'BOARDWALK MALL' },
  ];

  // Real road coordinates generated by ChunkManager/RoadGenerator at cx % 2 === 0 and cz % 2 === 0
  const verticalRoads = [-280, -120, 40, 200, 360];
  const horizontalRoads = [-280, -120, 40, 200, 360];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200 select-none cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-6xl h-[92vh] max-h-[820px] rounded-3xl bg-lounge-900/95 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-slate-100 cursor-default"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 bg-lounge-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 sm:p-2.5 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 text-cyan-400">
              <Compass className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-lg font-black tracking-wide text-white">
                  IRAYA CITY GPS MAP
                </h2>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] font-black uppercase tracking-wider border border-cyan-500/30">
                  Live Satellite
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Click any Gaming Hub to inspect, or click anywhere on a street to fast travel there.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono font-bold text-amber-400">
              <Clock className="w-3.5 h-3.5" />
              <span>{timeString}</span>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 text-slate-400 hover:text-white transition-all border border-white/10"
              title="Close Map (Esc / M)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs + Map Controls */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-2 border-b border-white/5 bg-black/30 overflow-x-auto scrollbar-none shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                  activeCategory === cat
                    ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/30'
                    : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Search arena or shop..."
                className="w-32 sm:w-44 pl-7 pr-2.5 py-1 rounded-xl bg-black/50 border border-white/10 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button
              onClick={() => {
                setFollowPlayer((v) => !v);
                setPanOffset({ x: 0, z: 0 });
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                followPlayer
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50'
                  : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
              }`}
              title="Center map on player"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Center</span>
            </button>
            {(panOffset.x !== 0 || panOffset.z !== 0) && (
              <button
                onClick={() => setPanOffset({ x: 0, z: 0 })}
                className="px-2 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-[10px] font-bold text-slate-300 border border-white/10"
              >
                Reset Pan
              </button>
            )}
            <button
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.25, +(z + 0.25).toFixed(2)))}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Split Content */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Interactive City Map Viewport */}
          <div className="relative flex-1 min-h-0 bg-slate-950 p-3 sm:p-5 overflow-hidden flex items-center justify-center">
            <div
              onPointerDown={(e) => {
                dragRef.current = {
                  active: true,
                  moved: false,
                  startX: e.clientX,
                  startY: e.clientY,
                  startPanX: panOffset.x,
                  startPanZ: panOffset.z,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.startX;
                const dy = e.clientY - dragRef.current.startY;
                if (Math.hypot(dx, dy) > 6) {
                  dragRef.current.moved = true;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const scale = baseSpan / Math.max(200, rect.width);
                  setFollowPlayer(false);
                  setPanOffset({
                    x: Math.max(-280, Math.min(280, dragRef.current.startPanX - dx * scale)),
                    z: Math.max(-280, Math.min(280, dragRef.current.startPanZ - dy * scale)),
                  });
                }
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
              onClick={handleMapBackgroundClick}
              title="Drag to pan map • Click any street to fast travel"
              className="relative h-full max-h-full max-w-full aspect-square rounded-3xl bg-[#07111e] border-2 border-cyan-500/25 shadow-2xl overflow-hidden cursor-grab active:cursor-grabbing"
            >
              {/* Subtle Satellite Grid */}
              <div
                className="absolute inset-0 opacity-15 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)',
                  backgroundSize: '10% 10%',
                }}
              />

              {/* City Blocks, Green Parks & Waterfront */}
              {cityBlocks.map((b, i) => {
                const left = toMapPercentX(b.x);
                const top = toMapPercentZ(b.z);
                const wPct = (b.w / baseSpan) * 100;
                const hPct = (b.h / baseSpan) * 100;
                const bg =
                  b.kind === 'park'
                    ? 'bg-emerald-950/55 border-emerald-500/25 text-emerald-400/70'
                    : b.kind === 'highway'
                    ? 'bg-amber-950/35 border-amber-500/25 text-amber-300/75'
                    : 'bg-slate-800/45 border-slate-600/30 text-slate-400/70';

                return (
                  <div
                    key={i}
                    style={{ left: `${left}%`, top: `${top}%`, width: `${wPct}%`, height: `${hPct}%` }}
                    className={`absolute rounded-xl border ${bg} flex items-center justify-center pointer-events-none`}
                  >
                    <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest text-center px-1">
                      {b.label}
                    </span>
                  </div>
                );
              })}

              {/* District Roads (North-South, with real Central Boulevard at x=40) */}
              {verticalRoads.map((rx) => {
                const leftPct = toMapPercentX(rx);
                const isMain = rx === 40;
                const roadWidthPct = Math.max(1.5, ((isMain ? 18 : 14) / baseSpan) * 100);
                return (
                  <div
                    key={`v-${rx}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${roadWidthPct}%`,
                      transform: 'translateX(-50%)',
                    }}
                    className={`absolute top-0 bottom-0 pointer-events-none ${
                      isMain
                        ? 'bg-slate-700/85 border-x border-cyan-400/40'
                        : 'bg-slate-800/80 border-x border-slate-600/40'
                    }`}
                  >
                    <div
                      className={`h-full w-[1.5px] mx-auto ${
                        isMain ? 'bg-amber-400/70' : 'bg-amber-400/35'
                      }`}
                    />
                  </div>
                );
              })}

              {/* District Roads (East-West, with real Main Cross Boulevard at z=40) */}
              {horizontalRoads.map((rz) => {
                const topPct = toMapPercentZ(rz);
                const isMain = rz === 40;
                const roadHeightPct = Math.max(1.5, ((isMain ? 14 : 12) / baseSpan) * 100);
                return (
                  <div
                    key={`h-${rz}`}
                    style={{
                      top: `${topPct}%`,
                      height: `${roadHeightPct}%`,
                      transform: 'translateY(-50%)',
                    }}
                    className={`absolute left-0 right-0 pointer-events-none ${
                      isMain
                        ? 'bg-slate-700/85 border-y border-cyan-400/40'
                        : 'bg-slate-800/80 border-y border-slate-600/40'
                    }`}
                  >
                    <div
                      className={`w-full h-[1.5px] my-auto ${
                        isMain ? 'bg-amber-400/70' : 'bg-amber-400/35'
                      }`}
                    />
                  </div>
                );
              })}

              {/* East Harbor Canal Waterfront & 5 Suspension Bridges */}
              <div
                style={{
                  left: `${toMapPercentX(HARBOR_CANAL.x)}%`,
                  width: `${((HARBOR_CANAL.halfWidth * 2) / baseSpan) * 100}%`,
                  transform: 'translateX(-50%)',
                }}
                className="absolute top-0 bottom-0 bg-sky-600/35 border-x border-cyan-400/45 pointer-events-none"
              />
              {HARBOR_CANAL.bridgeZAxes.map((bz) => (
                <div
                  key={`br-${bz}`}
                  title="Suspension Bridge"
                  style={{
                    left: `${toMapPercentX(HARBOR_CANAL.x)}%`,
                    top: `${toMapPercentZ(bz)}%`,
                    width: `${((HARBOR_CANAL.halfWidth * 2 + 8) / baseSpan) * 100}%`,
                    height: `${(16 / baseSpan) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 bg-slate-700 border-y border-cyan-300/70 pointer-events-none z-5"
                />
              ))}

              {/* Outer City Grand Ring Boulevard (Center 40,40 radius 260m) & GPS Route Overlay */}
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="none"
              >
                <ellipse
                  cx={toMapPercentX(RING.cx)}
                  cy={toMapPercentZ(RING.cz)}
                  rx={(RING.radius / baseSpan) * 100}
                  ry={(RING.radius / baseSpan) * 100}
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.38)"
                  strokeWidth="1.6"
                />
                <ellipse
                  cx={toMapPercentX(RING.cx)}
                  cy={toMapPercentZ(RING.cz)}
                  rx={(RING.radius / baseSpan) * 100}
                  ry={(RING.radius / baseSpan) * 100}
                  fill="none"
                  stroke="rgba(250, 204, 21, 0.5)"
                  strokeWidth="0.35"
                  strokeDasharray="1.8 1.4"
                />
                {RING_ROUNDABOUTS.map((rb) => (
                  <circle
                    key={rb.id}
                    cx={toMapPercentX(rb.x)}
                    cy={toMapPercentZ(rb.z)}
                    r={(18 / baseSpan) * 100}
                    fill="rgba(15, 23, 42, 0.9)"
                    stroke="#00f0ff"
                    strokeWidth="0.6"
                  />
                ))}
                {activeRoutePts.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#00f0ff"
                    strokeWidth="0.9"
                    strokeDasharray="1.8 1.1"
                    points={activeRoutePts.map((p) => `${toMapPercentX(p.x)},${toMapPercentZ(p.z)}`).join(' ')}
                  />
                )}
              </svg>

              {/* Stunt Jump Ramps & Speed Camera Traps */}
              {STUNT_RAMPS.map((rmp) => (
                <div
                  key={rmp.id}
                  title={`Stunt Ramp: ${rmp.label}`}
                  style={{ left: `${toMapPercentX(rmp.x)}%`, top: `${toMapPercentZ(rmp.z)}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] pointer-events-none z-10 drop-shadow"
                >
                  🛫
                </div>
              ))}
              {SPEED_TRAPS.map((trp) => (
                <div
                  key={trp.id}
                  title={`Speed Trap (${trp.minKmh}+ km/h): ${trp.label}`}
                  style={{ left: `${toMapPercentX(trp.x)}%`, top: `${toMapPercentZ(trp.z)}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] pointer-events-none z-10 drop-shadow"
                >
                  📸
                </div>
              ))}
              {(() => {
                const collected = new Set(getProgression().orbsCollected);
                return GOLDEN_ORBS.filter((o) => !collected.has(o.id)).map((orb) => (
                  <div
                    key={orb.id}
                    title={`Golden Orb: ${orb.label}`}
                    style={{ left: `${toMapPercentX(orb.x)}%`, top: `${toMapPercentZ(orb.z)}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 text-[9px] pointer-events-none z-10 opacity-85"
                  >
                    🪙
                  </div>
                ));
              })()}

              {/* Central Plaza Roundabout */}
              <div
                style={{
                  left: `${toMapPercentX(0)}%`,
                  top: `${toMapPercentZ(0)}%`,
                  width: `${Math.max(10, (36 / baseSpan) * 100)}%`,
                  height: `${Math.max(10, (36 / baseSpan) * 100)}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-400/45 bg-cyan-950/40 flex items-center justify-center pointer-events-none"
              >
                <span className="text-[8px] font-black uppercase text-cyan-300 tracking-widest">
                  Plaza
                </span>
              </div>

              {/* Street Name Labels */}
              <span
                style={{ left: `${toMapPercentX(40)}%`, top: `${toMapPercentZ(185)}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-black/65 text-[8px] font-mono font-bold text-amber-300/90 pointer-events-none whitespace-nowrap"
              >
                Scenic Highway
              </span>

              {/* Parked Garage Cars */}
              {parkedCarPositions.map((car, idx) => {
                const cx = toMapPercentX(car.x);
                const cz = toMapPercentZ(car.z);
                if (cx < 0 || cx > 100 || cz < 0 || cz > 100) return null;
                return (
                  <div
                    key={`car-${idx}`}
                    style={{ left: `${cx}%`, top: `${cz}%` }}
                    title={car.label || 'Available Car'}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-sm bg-emerald-400 border border-black shadow pointer-events-none z-10"
                  />
                );
              })}

              {/* Live AI Traffic Vehicles */}
              {trafficPositions.map((tv, idx) => {
                const tx = toMapPercentX(tv.x);
                const tz = toMapPercentZ(tv.z);
                if (tx < 0 || tx > 100 || tz < 0 || tz > 100) return null;
                return (
                  <div
                    key={`tv-${idx}`}
                    style={{ left: `${tx}%`, top: `${tz}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-amber-400/90 border border-black/60 pointer-events-none z-10"
                  />
                );
              })}

              {/* Civic & Commercial Landmark Pins (Hospitals, Schools, Shops, Police, Fuel, etc.) */}
              {filteredLandmarks.map((lm) => {
                const mx = toMapPercentX(lm.x);
                const my = toMapPercentZ(lm.z);
                if (mx < -5 || mx > 105 || my < -5 || my > 105) return null;
                const isSelected = selectedLandmark?.id === lm.id;
                const dist = Math.round(Math.hypot(playerPos.x - lm.x, playerPos.z - lm.z));

                return (
                  <button
                    key={lm.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectLandmark(lm);
                    }}
                    style={{ left: `${mx}%`, top: `${my}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center transition-all ${
                      isSelected ? 'z-30 scale-115' : 'z-15 hover:scale-110'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-xl shadow-lg transition-all ${
                        isSelected
                          ? 'bg-amber-400 text-black shadow-amber-400/50 ring-4 ring-amber-400/30'
                          : 'bg-slate-900/90 text-white border border-amber-400/35 hover:border-amber-300'
                      }`}
                    >
                      <span className="text-[11px] sm:text-xs">{lm.icon}</span>
                    </div>
                    <span
                      className={`mt-0.5 px-1 py-0.5 rounded text-[8px] font-bold whitespace-nowrap shadow ${
                        isSelected
                          ? 'bg-amber-400 text-black'
                          : 'bg-black/75 text-slate-300 group-hover:text-white'
                      }`}
                    >
                      {lm.shortLabel} ({dist}m)
                    </span>
                  </button>
                );
              })}

              {/* Station Markers / Gaming Hub Pins */}
              {filteredStations.map((st) => {
                const mx = toMapPercentX(st.position.x);
                const my = toMapPercentZ(st.position.z);
                if (mx < -5 || mx > 105 || my < -5 || my > 105) return null;
                const isSelected = selectedStation?.id === st.id;
                const dist = Math.round(
                  Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z)
                );

                return (
                  <button
                    key={st.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(st);
                    }}
                    style={{ left: `${mx}%`, top: `${my}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center transition-all ${
                      isSelected ? 'z-30 scale-110' : 'z-20 hover:scale-105'
                    }`}
                  >
                    <div
                      className={`relative flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-2xl shadow-xl transition-all ${
                        isSelected
                          ? 'bg-cyan-400 text-black shadow-cyan-400/50 ring-4 ring-cyan-400/30'
                          : 'bg-lounge-800 text-white border border-white/25 hover:border-cyan-400'
                      }`}
                    >
                      <span className="text-xs sm:text-sm">{st.icon}</span>
                    </div>

                    <span
                      className={`mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap shadow-md ${
                        isSelected
                          ? 'bg-cyan-400 text-black'
                          : 'bg-black/80 text-slate-200 group-hover:text-white'
                      }`}
                    >
                      {SHORT_LABELS[st.id] || st.title} ({dist}m)
                    </span>
                  </button>
                );
              })}

              {/* Connected Co-Op Friend Pin */}
              {friendMarker && (
                <div
                  title={`Co-Op Friend: ${friendMarker.label}`}
                  style={{ left: `${toMapPercentX(friendMarker.x)}%`, top: `${toMapPercentZ(friendMarker.z)}%` }}
                  className="absolute z-35 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
                >
                  <div className="w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white shadow-lg shadow-emerald-400 animate-pulse" />
                  <span className="mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[8px] font-black whitespace-nowrap">
                    🤝 {friendMarker.label}
                  </span>
                </div>
              )}

              {/* Live Player Position & Heading Arrow */}
              <div
                style={{
                  left: `${playerMapX}%`,
                  top: `${playerMapY}%`,
                  transform: `translate(-50%, -50%) rotate(${-playerYaw}rad)`,
                }}
                className="absolute z-40 flex items-center justify-center transition-all duration-75 pointer-events-none"
              >
                <div className="absolute -top-3.5 w-0 h-0 border-x-[5px] border-x-transparent border-b-[8px] border-b-cyan-300 drop-shadow" />
                <div className="w-4 h-4 rounded-full bg-cyan-400 border-2 border-white shadow-xl shadow-cyan-400 ring-4 ring-cyan-400/30 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 bg-black rounded-full" />
                </div>
              </div>

              {/* Compass & Coordinates Overlay */}
              <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/10 text-[10px] font-mono font-black text-cyan-400 pointer-events-none">
                <span>N ▲</span>
                <span className="text-slate-400 font-normal">
                  ({Math.round(playerPos.x)}, {Math.round(playerPos.z)})
                </span>
              </div>

              {/* Legend & Scale */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                <div className="bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/10 text-[9px] font-mono text-slate-300">
                  Grid: {Math.round(baseSpan)}m × {Math.round(baseSpan)}m
                </div>
                <div className="hidden sm:flex items-center gap-2.5 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/10 text-[9px] text-slate-300">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" /> You
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-sm bg-emerald-400 inline-block" /> Cars
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Traffic
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Gaming Hub Inspector & Actions */}
          <div className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-white/10 bg-lounge-800/95 p-4 sm:p-6 flex flex-col justify-between overflow-y-auto shrink-0">
            {selectedStation ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 text-2xl sm:text-3xl shadow-xl">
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
                    <h3 className="text-lg sm:text-xl font-black text-white leading-tight">
                      {selectedStation.title}
                    </h3>
                    <span className="text-xs text-slate-400 font-semibold">
                      {selectedStation.category}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-black/40 border border-white/5">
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

                <div className="flex flex-col gap-1">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Venue Overview
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {selectedStation.id === 'wwe-fighters'
                      ? 'The grand combat arena! Features 3D wrestling matches with jabs, dropkicks, defensive blocks, and cinematic finisher slams against AI, 2P local, or online.'
                      : selectedStation.id === 'tictactoe-3d'
                      ? 'Cyber tabletop pavilion with metallic holographic pieces, Minimax AI difficulty levels, and 3D spatial camera controls.'
                      : selectedStation.id === 'connect4-3d'
                      ? 'Vertical gravity-dropping 4-in-a-row checkers with realistic drop physics and multi-tier tactical opponent AI.'
                      : selectedStation.id === 'chess-3d'
                      ? 'Sculpted 3D chess pavilion with legal move highlights, checkmate detection, and tactical AI.'
                      : selectedStation.id === 'tower-stacker'
                      ? 'Precision 3D block stacker with overhang slice debris physics and combo snap bonuses.'
                      : selectedStation.id === 'air-hockey'
                      ? 'High-speed neon air hockey table with goalie/attacker AI and paddle momentum physics.'
                      : selectedStation.id === 'darts-501'
                      ? 'Championship 20-sector sisal dartboard with double/triple rings, bullseye, and 501 checkout rules.'
                      : selectedStation.id === 'mini-golf'
                      ? '3-hole 3D putting course with bank walls, bumper obstacles, and slingshot power aiming.'
                      : selectedStation.id === 'bowling'
                      ? 'Ten-pin hardwood bowling alleys with spin physics and pin chain-reaction toppling.'
                      : selectedStation.id === 'pool-8ball'
                      ? 'Championship 8-ball billiards hall with cue power pullback, solid/stripe rules, and pocket physics.'
                      : selectedStation.id === 'table-tennis'
                      ? 'Fast-paced 3D ping-pong arena with slice angle returns and 11-point match rallies.'
                      : 'High-tech gaming lounge hub with immersive 3D multiplayer mini-games.'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 border border-white/5 text-xs text-slate-300">
                  {isDriving ? (
                    <>
                      <Car className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Driving Vehicle (Fast Travel warps car + driver)</span>
                    </>
                  ) : (
                    <>
                      <Footprints className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>On Foot (Fast Travel teleports avatar directly)</span>
                    </>
                  )}
                </div>
              </div>
            ) : selectedLandmark ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-amber-400/35 text-2xl sm:text-3xl shadow-xl">
                    {selectedLandmark.icon}
                  </div>
                  <div className="flex-1">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-1 bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      City Landmark
                    </span>
                    <h3 className="text-lg sm:text-xl font-black text-white leading-tight">
                      {selectedLandmark.name}
                    </h3>
                    <span className="text-xs text-slate-400 font-semibold">
                      {selectedLandmark.category}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-black/40 border border-white/5">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Distance
                    </span>
                    <span className="text-sm font-black text-white font-mono">
                      {Math.round(
                        Math.hypot(playerPos.x - selectedLandmark.x, playerPos.z - selectedLandmark.z)
                      )}
                      m away
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Coordinates
                    </span>
                    <span className="text-sm font-bold text-amber-300 font-mono">
                      X: {Math.round(selectedLandmark.x)}, Z: {Math.round(selectedLandmark.z)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Building Overview
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {selectedLandmark.description}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 border border-white/5 text-xs text-slate-300">
                  {isDriving ? (
                    <>
                      <Car className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Driving Vehicle (Fast Travel warps car to entrance)</span>
                    </>
                  ) : (
                    <>
                      <Footprints className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>On Foot (Fast Travel warps outside main entrance)</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-40 text-center text-slate-500">
                <MapPin className="w-8 h-8 mb-2 opacity-50" />
                <p className="text-xs">Select any Gaming Hub or City Landmark pin on the map.</p>
              </div>
            )}

            {(selectedStation || selectedLandmark) && (
              <div className="flex flex-col gap-2 pt-3 border-t border-white/10 mt-3">
                <button
                  onClick={() =>
                    selectedStation
                      ? handleWarp(selectedStation)
                      : selectedLandmark && handleWarpLandmark(selectedLandmark)
                  }
                  className="w-full flex items-center justify-center gap-2 py-2.5 sm:py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-xl shadow-cyan-500/25 transition-all"
                >
                  <Navigation className="w-4 h-4 fill-current" />
                  <span>Fast Travel Here</span>
                </button>

                {selectedStation && selectedStation.status === 'Playable' && (
                  <button
                    onClick={() => handleDirectPlay(selectedStation)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-extrabold text-xs uppercase tracking-wider border border-white/10 transition-all"
                  >
                    <Play className="w-4 h-4 fill-current text-cyan-400" />
                    <span>Enter Arena Now</span>
                  </button>
                )}

                {onSetWaypoint && (
                  <button
                    onClick={() => {
                      const target = selectedStation
                        ? { x: selectedStation.position.x, z: selectedStation.position.z, label: selectedStation.title }
                        : selectedLandmark
                        ? { x: selectedLandmark.x, z: selectedLandmark.z, label: selectedLandmark.name }
                        : null;
                      if (!target) return;
                      const isSame = waypoint && waypoint.label === target.label;
                      onSetWaypoint(isSame ? null : target);
                      soundEngine.playPlace('O');
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 active:scale-95 text-cyan-300 font-bold text-xs uppercase tracking-wider border border-cyan-500/35 transition-all"
                  >
                    <Route className="w-4 h-4" />
                    <span>
                      {waypoint && (waypoint.label === selectedStation?.title || waypoint.label === selectedLandmark?.name)
                        ? 'Clear GPS Route'
                        : 'Set GPS Waypoint'}
                    </span>
                  </button>
                )}

                {friendMarker && onSetWaypoint && (
                  <button
                    onClick={() => {
                      onSetWaypoint({ x: friendMarker.x, z: friendMarker.z, label: friendMarker.label });
                      soundEngine.playPlace('O');
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 text-emerald-300 font-bold text-xs uppercase tracking-wider border border-emerald-500/35 transition-all"
                  >
                    <span>🤝 Route to Friend ({friendMarker.label})</span>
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
