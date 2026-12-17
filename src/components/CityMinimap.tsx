'use client';

import React from 'react';
import { Sun, Moon, Gauge } from 'lucide-react';
import { CITY_LANDMARKS, GAME_STATION_COORDS } from '@/games/world/CityLandmarks';
import { RING } from '@/games/world/RingRoad';
import { HARBOR_CANAL } from '@/games/world/HarborCanal';
import { computeGridGpsRoute } from '@/lib/gpsRoute';

interface CityMinimapProps {
  playerPos: { x: number; z: number };
  playerYaw: number;
  timeOfDay: number;
  isNight: boolean;
  isDriving: boolean;
  speed: number;
  rivals?: Array<{ id: string; name: string; x: number; z: number }>;
  raceFinish?: { x: number; z: number } | null;
  friendMarker?: { x: number; z: number; label: string } | null;
  waypoint?: { x: number; z: number; label: string } | null;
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
  rivals = [],
  raceFinish = null,
  friendMarker = null,
  waypoint = null,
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

  const kmh = Math.round(Math.abs(speed) * 3.6);
  // Speed-adaptive radar span: 150m in city, zooming smoothly out to 240m above 100 km/h
  const radarSpan = kmh > 100 ? Math.min(240, 150 + (kmh - 100) * 0.9) : 150;
  const toPercentX = (x: number) => 50 + ((x - playerPos.x) / radarSpan) * 100;
  const toPercentZ = (z: number) => 50 + ((z - playerPos.z) / radarSpan) * 100;

  const roadLinesX = [-280, -120, 40, 200, 360];
  const roadLinesZ = [-280, -120, 40, 200, 360];

  const waypointPts = waypoint ? computeGridGpsRoute(playerPos, waypoint) : [];
  const waypointAngle = waypoint ? Math.atan2(waypoint.x - playerPos.x, -(waypoint.z - playerPos.z)) : 0;
  const waypointDist = waypoint ? Math.round(Math.hypot(waypoint.x - playerPos.x, waypoint.z - playerPos.z)) : 0;
  const waypointOffRadar = waypoint ? waypointDist > radarSpan * 0.45 : false;

  const STATION_ICONS: Record<string, string> = {
    'wwe-fighters': '🥊',
    'tictactoe-3d': '❌',
    'connect4-3d': '🔴',
    'chess-3d': '♟️',
    'tower-stacker': '🧱',
    'air-hockey': '🏒',
    bowling: '🎳',
    'pool-8ball': '🎱',
    'darts-501': '🎯',
    'mini-golf': '⛳',
    'table-tennis': '🏓',
  };
  const buildings = GAME_STATION_COORDS.map((st) => ({
    x: st.x,
    z: st.z,
    icon: STATION_ICONS[st.id] || '🎮',
  }));

  return (
    <div className="fixed top-14 right-2 sm:top-16 sm:right-4 z-30 flex flex-col items-end gap-1.5 sm:gap-2 pointer-events-none select-none">
      {/* Day / Night Clock Widget */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl bg-lounge-800/90 backdrop-blur-md border border-white/10 shadow-xl pointer-events-auto">
        <button
          onClick={onToggleDayNight}
          title="Toggle Day / Night"
          className={`p-1 sm:p-1.5 rounded-xl transition-all active:scale-90 ${
            isNight ? 'bg-indigo-500/20 text-indigo-400' : 'bg-amber-500/20 text-amber-400'
          }`}
        >
          {isNight ? <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
        </button>
        <div className="flex flex-col">
          <span className="text-[9px] sm:text-[10px] text-amber-400 font-bold uppercase tracking-wider">
            {timePhaseLabel}
          </span>
          <span className="text-[10px] sm:text-xs font-mono font-bold text-white tracking-wide">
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
              <span
                data-testid="speedometer-kmh"
                className="text-2xl font-black text-white font-mono leading-none tracking-tight"
              >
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
        className="relative w-[92px] h-[92px] sm:w-[120px] sm:h-[120px] rounded-full bg-lounge-800/90 backdrop-blur-md border-2 border-white/15 shadow-2xl overflow-hidden pointer-events-auto cursor-pointer hover:border-cyan-400/70 hover:scale-105 active:scale-95 transition-all group"
      >
        {/* Radar Crosshairs */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-full h-[1px] bg-white/5" />
          <div className="h-full w-[1px] bg-white/5 absolute" />
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-white/5 absolute" />
        </div>

        {/* Road representations on radar */}
        {roadLinesX.map((rx) => (
          <div
            key={`rx-${rx}`}
            style={{ left: `${toPercentX(rx)}%` }}
            className="absolute top-0 bottom-0 w-[6%] -translate-x-1/2 bg-slate-700/55 pointer-events-none"
          />
        ))}
        {roadLinesZ.map((rz) => (
          <div
            key={`rz-${rz}`}
            style={{ top: `${toPercentZ(rz)}%` }}
            className="absolute left-0 right-0 h-[6%] -translate-y-1/2 bg-slate-700/55 pointer-events-none"
          />
        ))}

        {/* Grand Ring Boulevard Ring Segment on Radar */}
        <div
          style={{
            left: `${toPercentX(RING.cx)}%`,
            top: `${toPercentZ(RING.cz)}%`,
            width: `${(RING.radius * 2 / radarSpan) * 100}%`,
            height: `${(RING.radius * 2 / radarSpan) * 100}%`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-slate-700/65 pointer-events-none"
        />

        {/* East Harbor Canal Waterfront */}
        <div
          style={{
            left: `${toPercentX(HARBOR_CANAL.x)}%`,
            width: `${((HARBOR_CANAL.halfWidth * 2) / radarSpan) * 100}%`,
          }}
          className="absolute top-0 bottom-0 -translate-x-1/2 bg-sky-500/30 border-x border-cyan-400/40 pointer-events-none"
        />

        {/* Active GPS Route Line */}
        {waypointPts.length > 1 && (
          <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
            <polyline
              fill="none"
              stroke="#00f0ff"
              strokeWidth="2.2"
              strokeDasharray="3.2 2.2"
              points={waypointPts.map((p) => `${toPercentX(p.x)},${toPercentZ(p.z)}`).join(' ')}
            />
          </svg>
        )}

        {/* Civic Landmarks (Hospital, School, Shops, etc.) */}
        {CITY_LANDMARKS.map((lm) => {
          const px = toPercentX(lm.x);
          const pz = toPercentZ(lm.z);
          if (px < -10 || px > 110 || pz < -10 || pz > 110) return null;
          return (
            <div
              key={lm.id}
              style={{ left: `${px}%`, top: `${pz}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-[8px] sm:text-[9px] opacity-85 drop-shadow pointer-events-none"
            >
              {lm.icon}
            </div>
          );
        })}

        {/* Building Pins */}
        {buildings.map((b, i) => {
          const px = toPercentX(b.x);
          const pz = toPercentZ(b.z);
          if (px < -10 || px > 110 || pz < -10 || pz > 110) return null;
          return (
            <div
              key={i}
              style={{ left: `${px}%`, top: `${pz}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-[9px] sm:text-[10px] transform drop-shadow pointer-events-none"
            >
              {b.icon}
            </div>
          );
        })}

        {/* Race Finish Target */}
        {raceFinish && (() => {
          const rx = toPercentX(raceFinish.x);
          const rz = toPercentZ(raceFinish.z);
          if (rx < -10 || rx > 110 || rz < -10 || rz > 110) return null;
          return (
            <div
              style={{ left: `${rx}%`, top: `${rz}%` }}
              className="absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-300 bg-amber-400/30 animate-ping pointer-events-none"
            />
          );
        })()}

        {/* AI Rival Pins */}
        {rivals.map((rv) => {
          const rx = Math.max(6, Math.min(94, toPercentX(rv.x)));
          const rz = Math.max(6, Math.min(94, toPercentZ(rv.z)));
          return (
            <div
              key={rv.id}
              title={rv.name}
              style={{ left: `${rx}%`, top: `${rz}%` }}
              className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-fuchsia-400 border border-white shadow-md shadow-fuchsia-500/80 pointer-events-none"
            />
          );
        })}

        {/* Connected Co-Op Friend Pin */}
        {friendMarker && (
          <div
            title={friendMarker.label}
            style={{
              left: `${Math.max(7, Math.min(93, toPercentX(friendMarker.x)))}%`,
              top: `${Math.max(7, Math.min(93, toPercentZ(friendMarker.z)))}%`,
            }}
            className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400 border-2 border-white shadow-md shadow-emerald-400 animate-pulse pointer-events-none"
          />
        )}

        {/* Active GPS Waypoint Target / Off-Radar Edge Arrow */}
        {waypoint && !waypointOffRadar && (
          <div
            style={{ left: `${toPercentX(waypoint.x)}%`, top: `${toPercentZ(waypoint.z)}%` }}
            className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 border-2 border-black shadow-lg shadow-cyan-400 animate-ping pointer-events-none"
          />
        )}
        {waypoint && waypointOffRadar && (
          <div
            style={{
              left: `${50 + Math.sin(waypointAngle) * 44}%`,
              top: `${50 - Math.cos(waypointAngle) * 44}%`,
              transform: `translate(-50%, -50%) rotate(${waypointAngle}rad)`,
            }}
            className="absolute w-0 h-0 border-x-[4px] border-x-transparent border-b-[8px] border-b-cyan-300 drop-shadow pointer-events-none"
          />
        )}

        {/* Player Indicator (Centered Cyan Arrow facing direction) */}
        <div
          style={{
            left: '50%',
            top: '50%',
            transform: `translate(-50%, -50%) rotate(${-playerYaw}rad)`,
          }}
          className="absolute w-4 h-4 flex items-center justify-center pointer-events-none"
        >
          <div className="absolute -top-1.5 w-0 h-0 border-x-[4px] border-x-transparent border-b-[6px] border-b-cyan-300" />
          <div className="w-2 sm:w-2.5 h-2 sm:h-2.5 bg-cyan-400 rounded-full shadow-lg shadow-cyan-400/80 border border-white" />
        </div>

        {/* Compass Cardinal 'N' */}
        <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[8px] sm:text-[9px] font-black text-cyan-400 font-mono pointer-events-none">
          N
        </span>

        {/* Hover Hint Overlay */}
        <div className="absolute inset-0 bg-cyan-500/20 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-events-none">
          <span className="text-[9px] sm:text-[10px] font-black text-white bg-black/70 px-1.5 py-0.5 rounded-full uppercase tracking-wider border border-cyan-400/50">
            Map
          </span>
        </div>
      </div>
    </div>
  );
};
