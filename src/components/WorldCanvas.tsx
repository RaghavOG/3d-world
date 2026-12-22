'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LoungeWorld, StationData } from '@/games/world/LoungeWorld';
import type { CityLandmarkDef } from '@/games/world/CityLandmarks';
import { WorldNPC } from '@/games/world/NPCManager';
import type { RivalSnapshot, RaceSnapshot } from '@/games/world/RivalAgentManager';
import { VirtualJoystick } from './VirtualJoystick';
import { CityMinimap } from './CityMinimap';
import { WorldMapModal, MapMarkerPoint } from './WorldMapModal';
import { GarageModal } from './GarageModal';
import { GameId } from '@/lib/types';
import { Play, Compass, Car, Footprints, Sparkles, Volume2, VolumeX, Map, MessageSquare, Eye, Trophy, Swords, Wrench, Zap, Heart, Globe, Coins, Flag, X } from 'lucide-react';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { useOnlineRoom } from '@/lib/useOnlineRoom';
import { OnlineRoomModal } from './OnlineRoomModal';
import { getProgression, getDriverLevel, ProgressionState } from '@/lib/progression';
import { GOLDEN_ORBS } from '@/games/world/CityMissions';

interface WorldCanvasProps {
  onLaunchGame: (gameId: GameId) => void;
  playerName?: string;
  externalOverlayOpen?: boolean;
  initialJoinCode?: string;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  onLaunchGame,
  playerName = '',
  externalOverlayOpen = false,
  initialJoinCode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<LoungeWorld | null>(null);
  const onLaunchGameRef = useRef(onLaunchGame);
  onLaunchGameRef.current = onLaunchGame;

  const [nearbyStation, setNearbyStation] = useState<StationData | null>(null);
  const [nearbyLandmark, setNearbyLandmark] = useState<CityLandmarkDef | null>(null);
  const [nearbyNpc, setNearbyNpc] = useState<WorldNPC | null>(null);
  const [isDriving, setIsDriving] = useState(false);
  const [isNearCar, setIsNearCar] = useState(false);
  const [isNearTraffic, setIsNearTraffic] = useState(false);
  const [nearCarName, setNearCarName] = useState('');
  const [isCarMuted, setIsCarMuted] = useState(soundEngine.isCarMuted);
  const [isMobile, setIsMobile] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [isGarageOpen, setIsGarageOpen] = useState(false);
  const [nitroFuel, setNitroFuel] = useState(100);
  const [playerHealth, setPlayerHealth] = useState(100);
  const [staminaBoostSec, setStaminaBoostSec] = useState(0);
  const [activeCarId, setActiveCarId] = useState('roadster-gt');
  const [activePaintHex, setActivePaintHex] = useState<number | null>(null);

  // Minimap & World state
  const [playerPos, setPlayerPos] = useState({ x: 0, z: 14 });
  const [playerYaw, setPlayerYaw] = useState(0);
  const [timeOfDay, setTimeOfDay] = useState(14.0);
  const [isNight, setIsNight] = useState(false);
  const [speed, setSpeed] = useState(0);
  const [driftInfo, setDriftInfo] = useState({ isDrifting: false, points: 0, multiplier: 1.0 });
  const [isAutodrive, setIsAutodrive] = useState(false);
  const [isMobileSprint, setIsMobileSprint] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [dismissPortraitWarn, setDismissPortraitWarn] = useState(false);
  const [hintToast, setHintToast] = useState<string | null>(null);
  const [stations, setStations] = useState<StationData[]>([]);
  const [trafficPositions, setTrafficPositions] = useState<MapMarkerPoint[]>([]);
  const [parkedCarPositions, setParkedCarPositions] = useState<MapMarkerPoint[]>([]);
  const [rivals, setRivals] = useState<RivalSnapshot[]>([]);
  const [activeRace, setActiveRace] = useState<RaceSnapshot | null>(null);
  const [spectatingRivalId, setSpectatingRivalId] = useState<string | null>(null);
  const [autodriveGoalLabel, setAutodriveGoalLabel] = useState<string | null>(null);
  const [nearbySparRival, setNearbySparRival] = useState<RivalSnapshot | null>(null);
  const [friendDistM, setFriendDistM] = useState<number | null>(null);
  const [friendLabel, setFriendLabel] = useState<string>('Friend');
  const [friendMarker, setFriendMarker] = useState<{ x: number; z: number; label: string } | null>(null);
  const [waypoint, setWaypoint] = useState<{ x: number; z: number; label: string } | null>(null);
  const [progression, setProgression] = useState<ProgressionState>(() => getProgression());
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [activeMission, setActiveMission] = useState<{ id: string; title: string; dropoffLabel: string; dropoffX: number; dropoffZ: number; timeLeft: number } | null>(null);
  const [qualityMode, setQualityMode] = useState<'auto' | 'smooth' | 'high'>('auto');
  const [isWorldLoading, setIsWorldLoading] = useState(true);

  const cityOnline = useOnlineRoom({
    initialJoinCode,
    onMessage: (msg) => {
      if (msg.type === 'city_pose' && worldRef.current) {
        const fname = typeof msg.playerName === 'string' && msg.playerName ? msg.playerName : 'Friend';
        const fx = Number(msg.x) || 40;
        const fz = Number(msg.z) || 145;
        setFriendLabel(fname);
        setFriendMarker({ x: fx, z: fz, label: fname });
        worldRef.current.updateRemoteFriend({
          playerName: fname,
          x: fx,
          z: fz,
          yaw: Number(msg.yaw) || 0,
          speed: Number(msg.speed) || 0,
          isDriving: Boolean(msg.isDriving),
          carSpecId: typeof msg.carSpecId === 'string' ? msg.carSpecId : 'roadster-gt',
          paintHex: typeof msg.paintHex === 'number' ? msg.paintHex : null,
        });
      }
    },
    onClosed: () => {
      worldRef.current?.clearRemoteFriend();
      setFriendDistM(null);
      setFriendMarker(null);
    },
  });

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 768
      );
    };
    const checkOrientation = () => setIsPortrait(window.innerHeight > window.innerWidth);
    checkMobile();
    checkOrientation();
    window.addEventListener('resize', checkMobile);
    window.addEventListener('resize', checkOrientation);

    if (!containerRef.current) return;
    const world = new LoungeWorld();
    world.onProximityChange = (station) => {
      setNearbyStation(station);
    };
    world.onLandmarkChange = (landmark) => {
      setNearbyLandmark(landmark);
    };
    world.onNpcChange = (npc) => {
      setNearbyNpc(npc);
    };
    world.onDrivingChange = (driving) => {
      setIsDriving(driving);
    };
    world.onCarProximityChange = (near, name, isTraffic) => {
      setIsNearCar(near);
      setIsNearTraffic(!!isTraffic);
      setNearCarName(name ?? '');
    };
    world.onTimeChange = (hours, night) => {
      setTimeOfDay(hours);
      setIsNight(night);
    };
    world.onWorldReady = () => {
      setTimeout(() => setIsWorldLoading(false), 350);
    };
    let hintTimer: number | null = null;
    world.onHintMessage = (msg) => {
      setHintToast(msg);
      if (hintTimer !== null) clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => setHintToast(null), 2600);
    };
    world.onOpenGarageModal = () => {
      setIsGarageOpen(true);
    };
    world.onWaypointArrived = () => {
      setWaypoint(null);
    };
    world.onMissionUpdate = (m) => {
      setActiveMission(m);
    };

    const syncProg = () => {
      setProgression(getProgression());
      worldRef.current?.syncGarageUpgrades();
    };
    window.addEventListener('iraya:progression', syncProg);

    world.init(containerRef.current);
    world.setPlayerName(playerName);
    worldRef.current = world;
    // Debug handle for profiling from DevTools: window.__irayaWorld.renderer.info
    (window as unknown as { __irayaWorld?: LoungeWorld }).__irayaWorld = world;
    mcpBridge.setWorld(world);
    setStations([...world.stations]);

    let prevPosX = NaN;
    let prevPosZ = NaN;
    let prevYaw = NaN;
    let prevSpeed = NaN;
    let prevAutodrive = false;
    let prevNitro = -1;
    let prevHealth = -1;
    let prevBoost = -1;
    let prevCarId = '';
    let prevPaint: number | null = null;
    let prevGoalLabel: string | null = null;
    let prevDrifting = false;
    let prevDriftPts = -1;
    let prevFriendDist: number | null = null;
    let hudTick = 0;

    const interval = setInterval(() => {
      if (worldRef.current) {
        const w = worldRef.current;
        const pos = w.isDriving
          ? w.playerCar.group.position
          : w.playerPosition;
        const px = Math.round(pos.x * 10) / 10;
        const pz = Math.round(pos.z * 10) / 10;
        if (px !== prevPosX || pz !== prevPosZ) {
          prevPosX = px;
          prevPosZ = pz;
          setPlayerPos({ x: pos.x, z: pos.z });
        }
        const yaw = Math.round(w.getMapYaw() * 100) / 100;
        if (yaw !== prevYaw) {
          prevYaw = yaw;
          setPlayerYaw(yaw);
        }
        const spd = w.isDriving ? Math.round(w.playerCar.speed * 10) / 10 : 0;
        if (spd !== prevSpeed) {
          prevSpeed = spd;
          setSpeed(spd);
        }
        if (w.isAutodrive !== prevAutodrive) {
          prevAutodrive = w.isAutodrive;
          setIsAutodrive(w.isAutodrive);
        }

        hudTick++;
        if (hudTick % 2 === 0) {
          if (w.trafficManager) {
            setTrafficPositions(
              w.trafficManager.vehicles
                .filter((v) => !v.isDespawned)
                .map((v) => ({ x: v.group.position.x, z: v.group.position.z }))
            );
          }
          setParkedCarPositions(
            w.cars
              .filter((c) => !(w.isDriving && c.car === w.playerCar))
              .map((c) => ({ x: c.car.group.position.x, z: c.car.group.position.z, label: c.spec.name }))
          );
          if (w.rivalManager) {
            setRivals(w.rivalManager.getAllSnapshots());
            setSpectatingRivalId(w.rivalManager.spectatedRivalId);
            setActiveRace(w.rivalManager.getRaceSnapshot(pos));
            setNearbySparRival(!w.isDriving ? w.rivalManager.hasNearbySparRival(pos) : null);
          }
        }

        if (w.vehiclePhysics) {
          const dr = w.vehiclePhysics.isDrifting;
          const pts = w.vehiclePhysics.driftPoints;
          if (dr !== prevDrifting || pts !== prevDriftPts) {
            prevDrifting = dr;
            prevDriftPts = pts;
            setDriftInfo({
              isDrifting: dr,
              points: pts,
              multiplier: w.vehiclePhysics.driftComboMultiplier,
            });
          }
          const nf = Math.round(w.vehiclePhysics.nitroFuel);
          if (nf !== prevNitro) {
            prevNitro = nf;
            setNitroFuel(nf);
          }
        }
        const hp = Math.round(w.playerHealth);
        if (hp !== prevHealth) {
          prevHealth = hp;
          setPlayerHealth(hp);
        }
        const sb = Math.ceil(w.staminaBoostTimer);
        if (sb !== prevBoost) {
          prevBoost = sb;
          setStaminaBoostSec(sb);
        }
        const cid = w.activeSpec?.id || 'roadster-gt';
        if (cid !== prevCarId) {
          prevCarId = cid;
          setActiveCarId(cid);
        }
        const phex = w.playerCar?.currentAccentTint ?? null;
        if (phex !== prevPaint) {
          prevPaint = phex;
          setActivePaintHex(phex);
        }
        if (w.autodriveTargetLabel !== prevGoalLabel) {
          prevGoalLabel = w.autodriveTargetLabel;
          setAutodriveGoalLabel(w.autodriveTargetLabel);
        }
        const fd = w.getRemoteFriendDistance();
        if (fd !== prevFriendDist) {
          prevFriendDist = fd;
          setFriendDistM(fd);
        }
      }
    }, 125);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.repeat) return;
      if (e.code === 'KeyE') {
        if (world.currentNearbyStation && world.currentNearbyStation.status === 'Playable') {
          soundEngine.playPlace('X');
          onLaunchGameRef.current(world.currentNearbyStation.id);
        } else if (world.npcManager?.currentNearbyNpc?.actionGameId) {
          soundEngine.playPlace('X');
          onLaunchGameRef.current(world.npcManager.currentNearbyNpc.actionGameId);
        } else if (world.npcManager?.currentNearbyNpc?.actionLandmarkId) {
          world.triggerLandmarkService(world.npcManager.currentNearbyNpc.actionLandmarkId);
        } else if (world.currentNearbyLandmark) {
          world.triggerLandmarkService(world.currentNearbyLandmark.id);
        }
      }
      if (e.code === 'KeyM') {
        setIsMapOpen((prev) => !prev);
        soundEngine.playPlace('O');
      }
      if (e.code === 'Escape') {
        setIsMapOpen(false);
        setIsGarageOpen(false);
      }
      if (e.code === 'KeyU') {
        const muted = soundEngine.toggleCarMute();
        setIsCarMuted(muted);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (hintTimer !== null) clearTimeout(hintTimer);
      clearInterval(interval);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('iraya:progression', syncProg);
      world.destroy();
      worldRef.current = null;
      mcpBridge.setWorld(null);
    };
  }, []);

  useEffect(() => {
    worldRef.current?.setPlayerName(playerName);
  }, [playerName]);

  useEffect(() => {
    worldRef.current?.setInputPaused(isMapOpen || isGarageOpen || cityOnline.isRoomOpen || externalOverlayOpen);
  }, [isMapOpen, isGarageOpen, cityOnline.isRoomOpen, externalOverlayOpen]);

  useEffect(() => {
    if (cityOnline.netState !== 'connected') return;
    const txTimer = window.setInterval(() => {
      if (!worldRef.current) return;
      const st = worldRef.current.getMultiplayerState();
      cityOnline.send({
        type: 'city_pose',
        ...st,
        playerName: playerName || 'Friend',
      });
    }, 60);
    return () => clearInterval(txTimer);
  }, [cityOnline.netState, cityOnline.send, playerName]);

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
      worldRef.current.teleportToPosition(47.2, 0, 145);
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

      {/* Initial World Streaming Overlay (fades out once core city & physics are live; assets keep streaming in background) */}
      {isWorldLoading && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-slate-950/95 backdrop-blur-xl transition-opacity duration-500">
          <div className="relative flex flex-col items-center gap-4 p-8 rounded-3xl bg-slate-900/90 border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 max-w-xs w-full text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-cyan-500/40 animate-bounce">
              <Car className="w-7 h-7 text-black" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-wider text-white">IRAYA 3D</h2>
              <p className="text-xs text-cyan-300 mt-1">Streaming city streets, traffic &amp; arenas...</p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400 animate-pulse" />
            </div>
          </div>
        </div>
      )}

      {/* Circular Radar Minimap, Clock & Speedometer */}
      <CityMinimap
        playerPos={playerPos}
        playerYaw={playerYaw}
        timeOfDay={timeOfDay}
        isNight={isNight}
        isDriving={isDriving}
        speed={speed}
        rivals={rivals.map((r) => ({ id: r.id, name: r.name, x: r.x, z: r.z }))}
        raceFinish={activeRace ? { x: activeRace.finishX, z: activeRace.finishZ } : null}
        friendMarker={friendMarker}
        waypoint={waypoint}
        onToggleDayNight={handleToggleDayNight}
        onOpenMap={() => {
          setIsMapOpen(true);
          soundEngine.playPlace('O');
        }}
      />

      {/* Desktop Car Driving Prompt (Appears centered when near car on foot) */}
      {isNearCar && !isDriving && (
        <div
          className={`hidden sm:flex absolute ${
            nearbyStation ? 'top-44' : 'top-24'
          } left-0 right-0 z-30 justify-center p-4 pointer-events-none animate-in fade-in duration-200 transition-all`}
        >
          <button
            onClick={handleToggleCar}
            className={`flex items-center gap-3 px-6 py-3 rounded-2xl text-black font-black text-sm uppercase tracking-wider shadow-2xl pointer-events-auto hover:brightness-110 active:scale-95 transition-all border border-white/20 ${
              isNearTraffic
                ? 'bg-gradient-to-r from-amber-400 to-rose-500 shadow-amber-500/35 animate-pulse'
                : 'bg-gradient-to-r from-cyan-500 to-emerald-400 shadow-cyan-500/30'
            }`}
          >
            <Car className="w-5 h-5 fill-current" />
            <span>{isNearTraffic ? `Hijack ${nearCarName || 'Road Car'}` : `Drive ${nearCarName || 'Car'}`}</span>
            <span className="font-mono text-xs bg-black/20 px-2 py-0.5 rounded">[F]</span>
          </button>
        </div>
      )}

      {/* Building Proximity Banner (Appears when close to any Game Building) */}
      {nearbyStation && (
        <div className="absolute top-16 sm:top-24 left-2 right-2 sm:left-0 sm:right-0 z-30 flex justify-center p-2 sm:p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3 p-3 sm:px-6 sm:py-3.5 rounded-3xl bg-lounge-800/95 backdrop-blur-xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 pointer-events-auto max-w-md sm:max-w-none w-full sm:w-auto">
            <span className="text-2xl sm:text-3xl">{nearbyStation.icon}</span>

            <div className="text-center sm:text-left flex-1">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="font-extrabold text-white text-sm sm:text-base">{nearbyStation.title}</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${
                    nearbyStation.status === 'Playable'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}
                >
                  {nearbyStation.status}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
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
                className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Enter & Play</span>
                <span className="hidden sm:inline opacity-60 font-mono text-[10px] bg-black/20 px-1.5 py-0.5 rounded">
                  [E]
                </span>
              </button>
            ) : (
              <div className="px-3 py-1.5 rounded-xl bg-white/5 text-slate-400 text-xs font-semibold text-center w-full sm:w-auto">
                Coming Next
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive NPC Dialogue Speech Bubble (When standing/driving near an NPC) */}
      {!nearbyStation && nearbyNpc && (
        <div className="absolute top-16 sm:top-24 left-2 right-2 sm:left-0 sm:right-0 z-30 flex justify-center p-2 sm:p-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3.5 p-3.5 sm:px-6 sm:py-3.5 rounded-3xl bg-slate-900/95 backdrop-blur-xl border border-cyan-400/30 shadow-2xl shadow-cyan-500/20 pointer-events-auto max-w-xl w-full sm:w-auto">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="font-extrabold text-white text-xs sm:text-sm">{nearbyNpc.name}</h3>
                <span className="text-[9px] sm:text-[10px] text-cyan-400 font-bold bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                  {nearbyNpc.title} • {nearbyNpc.district}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-relaxed">
                &ldquo;{nearbyNpc.dialogue}&rdquo;
              </p>
            </div>

            {nearbyNpc.actionGameId ? (
              <button
                onClick={() => {
                  soundEngine.playPlace('X');
                  onLaunchGame(nearbyNpc.actionGameId!);
                }}
                className="flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 sm:px-5 sm:py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 transition-all whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{nearbyNpc.actionLabel || 'Enter & Play'}</span>
                <span className="hidden sm:inline opacity-60 font-mono text-[10px] bg-black/20 px-1.5 py-0.5 rounded">
                  [E]
                </span>
              </button>
            ) : nearbyNpc.actionLandmarkId ? (
              <button
                onClick={() => worldRef.current?.triggerLandmarkService(nearbyNpc.actionLandmarkId)}
                className="flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 sm:px-5 sm:py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 active:scale-95 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/25 transition-all whitespace-nowrap shrink-0"
              >
                <Wrench className="w-4 h-4" />
                <span>{nearbyNpc.actionLabel || 'Use Service'}</span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      {/* Desktop Quick Controls: Drive Car, City Map & Audio Buttons */}
      <div className="hidden sm:flex absolute top-20 left-4 z-30 items-center gap-2.5 pointer-events-auto">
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
          disabled={!isDriving && !isNearCar}
          title={!isDriving && !isNearCar ? 'Walk up to a car to get in' : undefined}
          className={`flex items-center gap-2 px-4 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${
            isDriving
              ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30'
              : 'bg-slate-800/80 text-slate-300 border-white/10 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Car className="w-4 h-4" />
          <span>{isDriving ? 'Exit Car [F]' : isNearCar ? 'Drive Car [F]' : 'Find a Car'}</span>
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

        <button
          onClick={() => {
            const next = qualityMode === 'auto' ? 'smooth' : qualityMode === 'smooth' ? 'high' : 'auto';
            setQualityMode(next);
            worldRef.current?.setQualityMode(next);
          }}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 ${
            qualityMode === 'smooth'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
              : qualityMode === 'high'
                ? 'bg-purple-500/20 text-purple-300 border-purple-400/40'
                : 'bg-slate-800/80 text-cyan-300 border-white/10 hover:bg-slate-800'
          }`}
          title="Switch 3D Graphics Quality (Auto / Smooth / High)"
        >
          <span>⚡ {qualityMode === 'auto' ? 'Auto' : qualityMode === 'smooth' ? 'Smooth' : 'High'}</span>
        </button>

        {rivals.length > 0 && (
          <button
            onClick={() => {
              const rm = worldRef.current?.rivalManager;
              if (!rm) return;
              rm.setSpectateTarget(spectatingRivalId ? 'player' : 'rival');
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 ${
              spectatingRivalId
                ? 'bg-fuchsia-500/30 text-fuchsia-200 border-fuchsia-400/60'
                : 'bg-slate-800/80 text-fuchsia-300 border-fuchsia-500/30 hover:bg-fuchsia-500/20'
            }`}
            title="Toggle Spectator Camera on AI Rival (Tab)"
          >
            <Eye className="w-4 h-4" />
            <span>{spectatingRivalId ? 'Return Cam [Tab]' : 'Spectate AI [Tab]'}</span>
          </button>
        )}

        <button
          onClick={() => cityOnline.setIsRoomOpen(true)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl backdrop-blur-md border text-xs font-bold shadow-xl transition-all active:scale-95 ${
            cityOnline.netState === 'connected'
              ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50'
              : 'bg-slate-800/80 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
          }`}
          title="Drive & roam live with a friend inside the 3D City"
        >
          <Globe className="w-4 h-4" />
          <span>{cityOnline.netState === 'connected' ? `Co-Op (${cityOnline.roomCode})` : 'Co-Op City'}</span>
        </button>

        {cityOnline.netState === 'connected' && friendDistM !== null && (
          <button
            onClick={() => worldRef.current?.warpToRemoteFriend()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-bold text-cyan-200 shadow-xl transition-all active:scale-95"
            title="Teleport right beside your Co-Op friend"
          >
            <span>🤝 {friendLabel}: {friendDistM}m • Warp</span>
          </button>
        )}

        <button
          onClick={() => setIsProgressOpen((p) => !p)}
          className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-black text-amber-200 shadow-xl transition-all active:scale-95"
          title="View IRAYA Coins, Driver Level, Orbs & Start City Jobs"
        >
          <Coins className="w-3.5 h-3.5 text-amber-400" />
          <span>{progression.coins.toLocaleString()}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-cyan-300 font-bold">
            Lv.{getDriverLevel(progression.xp).level}
          </span>
        </button>

        {!activeMission && (
          <button
            onClick={() => worldRef.current?.startCityMission()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 shadow-xl transition-all active:scale-95"
            title="Start a timed City Delivery / Civic Dispatch mission"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>City Job</span>
          </button>
        )}
      </div>

      {/* Mobile Compact Header Bar (Non-overlapping icons) */}
      <div className="sm:hidden absolute top-14 left-2.5 z-30 flex items-center gap-1.5 pointer-events-auto">
        <button
          onClick={() => {
            setIsMapOpen(true);
            soundEngine.playPlace('O');
          }}
          className="p-2 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-lg active:scale-90"
          title="Open Full City Map"
        >
          <Map className="w-4 h-4" />
        </button>

        <button
          onClick={() => cityOnline.setIsRoomOpen(true)}
          className={`p-2 rounded-2xl border shadow-lg active:scale-90 ${
            cityOnline.netState === 'connected'
              ? 'bg-emerald-500/30 text-emerald-300 border-emerald-400/60'
              : 'bg-slate-800/80 text-emerald-300 border-white/10'
          }`}
          title="Co-Op Online City"
        >
          <Globe className="w-4 h-4" />
        </button>

        <button
          onClick={() => {
            const muted = soundEngine.toggleCarMute();
            setIsCarMuted(muted);
          }}
          className="p-2 rounded-2xl bg-slate-800/80 text-slate-300 border border-white/10 shadow-lg active:scale-90"
          title="Toggle Sound"
        >
          {isCarMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
      </div>

      {/* Mobile Touch Gamepad Controls */}
      {isMobile && (
        <>
          {/* Left: Virtual Joystick for Steering & Walking */}
          <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-6 z-40 pointer-events-auto">
            <VirtualJoystick onMove={handleJoystickMove} />
          </div>

          {/* Right: Streamlined Driving Pedals / Action Gamepad (de-cluttered for mobile) */}
          <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-6 z-40 pointer-events-auto">
            {isDriving ? (
              <div className="flex flex-col items-end gap-1.5">
                {/* Compact Car Action Row */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => worldRef.current?.triggerHorn()}
                    className="px-2 py-1 rounded-lg bg-amber-500/30 text-amber-200 border border-amber-400/40 text-[10px] font-black uppercase tracking-wider shadow active:scale-90"
                    title="Car Horn"
                  >
                    📣
                  </button>
                  <button
                    onClick={() => {
                      if (worldRef.current) {
                        worldRef.current.isAutodrive = !worldRef.current.isAutodrive;
                        setIsAutodrive(worldRef.current.isAutodrive);
                        soundEngine.playPlace(worldRef.current.isAutodrive ? 'O' : 'X');
                      }
                    }}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider shadow active:scale-90 transition-all ${
                      isAutodrive
                        ? 'bg-cyan-500 text-black border-cyan-300'
                        : 'bg-black/75 text-slate-300 border-white/20'
                    }`}
                  >
                    Auto
                  </button>

                  <button
                    onClick={handleToggleCar}
                    className="px-2 py-1 rounded-lg bg-rose-500/35 text-rose-200 border border-rose-500/40 text-[10px] font-black uppercase tracking-wider shadow active:scale-90"
                  >
                    Exit
                  </button>
                </div>

                {/* Pedals: Drift, Brake, GAS */}
                <div className="flex items-end gap-1.5">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                      if (worldRef.current) worldRef.current.keys.handbrake = true;
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                        }
                      } catch {}
                      if (worldRef.current) worldRef.current.keys.handbrake = false;
                    }}
                    onPointerCancel={() => { if (worldRef.current) worldRef.current.keys.handbrake = false; }}
                    className="w-11 h-11 rounded-2xl bg-amber-500/25 active:bg-amber-500/45 border border-amber-500/40 flex items-center justify-center text-amber-300 font-bold text-[10px] active:scale-95 shadow-lg select-none touch-none"
                  >
                    <span>Drift</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                      if (worldRef.current) worldRef.current.keys.backward = true;
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                        }
                      } catch {}
                      if (worldRef.current) worldRef.current.keys.backward = false;
                    }}
                    onPointerCancel={() => { if (worldRef.current) worldRef.current.keys.backward = false; }}
                    className="w-14 h-14 px-2 rounded-2xl bg-rose-600/85 active:bg-rose-500 text-white border border-rose-400/50 flex flex-col items-center justify-center font-bold text-[11px] active:scale-95 shadow-xl select-none touch-none"
                  >
                    <span>🛑</span>
                    <span>Brake</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                      if (worldRef.current) worldRef.current.keys.forward = true;
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                        }
                      } catch {}
                      if (worldRef.current) worldRef.current.keys.forward = false;
                    }}
                    onPointerCancel={() => { if (worldRef.current) worldRef.current.keys.forward = false; }}
                    className="w-16 h-16 px-3 rounded-2xl bg-gradient-to-tr from-emerald-600 to-cyan-500 active:brightness-125 text-white border-2 border-white/40 flex flex-col items-center justify-center font-black text-xs active:scale-95 shadow-2xl select-none touch-none"
                  >
                    <span>⚡</span>
                    <span>GAS</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-end gap-2">
                {/* Mobile Punch / Kick + Run / Sprint Toggle + Jump */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Punch"
                    onClick={() => worldRef.current?.triggerPlayerSpar('punch')}
                    className="w-10 h-10 rounded-full bg-rose-500/85 active:bg-rose-400 text-white font-black text-xs flex items-center justify-center shadow-xl border border-white/40 active:scale-90 select-none touch-none"
                    title="Punch nearby dummy or rival [J]"
                  >
                    <span>🥊</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Kick"
                    onClick={() => worldRef.current?.triggerPlayerSpar('kick')}
                    className="w-10 h-10 rounded-full bg-orange-500/85 active:bg-orange-400 text-white font-black text-xs flex items-center justify-center shadow-xl border border-white/40 active:scale-90 select-none touch-none"
                    title="Kick nearby dummy or rival [K]"
                  >
                    <span>🦵</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !isMobileSprint;
                      setIsMobileSprint(next);
                      worldRef.current?.setMobileSprint(next);
                    }}
                    className={`w-11 h-11 rounded-full font-black text-[10px] flex flex-col items-center justify-center shadow-xl border active:scale-90 select-none touch-none transition-all ${
                      isMobileSprint
                        ? 'bg-amber-400 text-black border-white shadow-amber-400/50'
                        : 'bg-slate-800/85 text-amber-300 border-amber-400/40'
                    }`}
                  >
                    <span>🏃</span>
                    <span>{isMobileSprint ? 'RUN' : 'WALK'}</span>
                  </button>

                  {/* On-Foot Jump Button */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
                      if (worldRef.current) worldRef.current.keys.jump = true;
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                        }
                      } catch {}
                      if (worldRef.current) worldRef.current.keys.jump = false;
                    }}
                    onPointerCancel={() => { if (worldRef.current) worldRef.current.keys.jump = false; }}
                    className="w-11 h-11 rounded-full bg-cyan-500/85 active:bg-cyan-400 text-black font-black text-[10px] flex items-center justify-center shadow-xl border border-white/40 active:scale-90 select-none touch-none"
                  >
                    <span>JUMP</span>
                  </button>
                </div>

                {/* Mobile Drive / Hijack Car button (Only when right next to car) */}
                {isNearCar && (
                  <button
                    onClick={handleToggleCar}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-black font-black text-xs uppercase tracking-wider shadow-2xl active:scale-90 border border-white/40 animate-pulse ${
                      isNearTraffic
                        ? 'bg-gradient-to-r from-amber-400 to-rose-500 shadow-amber-500/50'
                        : 'bg-gradient-to-r from-cyan-400 to-emerald-400 shadow-cyan-500/50'
                    }`}
                  >
                    <Car className="w-4 h-4 fill-current" />
                    <span>{isNearTraffic ? `Hijack ${nearCarName}` : `Drive ${nearCarName || 'Car'}`}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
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
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-auto">
          <div className="px-4 py-1.5 rounded-full bg-cyan-500/85 backdrop-blur-md text-white font-black text-xs tracking-wider shadow-2xl flex items-center gap-2.5 border border-white/30">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-ping" />
            <span>{autodriveGoalLabel ? `AUTOPILOT -> ${autodriveGoalLabel}` : 'AUTODRIVE ACTIVE [C]'}</span>
            {autodriveGoalLabel && (
              <button
                onClick={() => worldRef.current?.clearAutodriveGoal()}
                className="px-2 py-0.5 rounded-full bg-black/30 hover:bg-black/50 text-[10px]"
              >
                Stop
              </button>
            )}
          </div>
        </div>
      )}

      {/* Spectator Cam Banner */}
      {spectatingRivalId && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-40 pointer-events-auto">
          <button
            onClick={() => worldRef.current?.rivalManager?.setSpectateTarget('player')}
            className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-fuchsia-600/90 hover:bg-fuchsia-500 text-white font-black text-xs tracking-wider shadow-2xl border border-white/30"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>SPECTATING AI RIVAL • CLICK OR [TAB] FOR PLAYER</span>
          </button>
        </div>
      )}

      {/* Live AI Street Race Scoreboard */}
      {activeRace && (
        <div className="absolute top-36 sm:top-20 right-28 sm:right-40 z-30 pointer-events-auto">
          <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-fuchsia-500/40 shadow-2xl text-xs">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="flex flex-col">
              <span className="font-black text-white">
                {activeRace.winner
                  ? activeRace.winner === 'player'
                    ? `YOU WIN -> ${activeRace.stationTitle}!`
                    : `${activeRace.rivalName} WINS!`
                  : `RACE -> ${activeRace.stationTitle}`}
              </span>
              <span className="text-[11px] font-mono text-slate-300">
                You: <b className="text-cyan-400">{activeRace.playerDistM}m</b> vs {activeRace.rivalName}:{' '}
                <b className="text-fuchsia-400">{activeRace.rivalDistM}m</b>
              </span>
            </div>
            <button
              onClick={() => worldRef.current?.rivalManager?.clearRace()}
              className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-300"
            >
              End
            </button>
          </div>
        </div>
      )}

      {/* On-Foot Spar AI Rival Prompt */}
      {nearbySparRival && !isDriving && !nearbyStation && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <button
            onClick={() => worldRef.current?.triggerPlayerSpar('kick')}
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-rose-500 text-white font-black text-xs uppercase tracking-wider shadow-2xl border border-white/30 active:scale-95"
          >
            <Swords className="w-4 h-4" />
            <span>Spar {nearbySparRival.name} ({nearbySparRival.health} HP) [K]</span>
          </button>
        </div>
      )}

      {/* Bottom Navigation Dock */}
      <div className="absolute bottom-2.5 sm:bottom-5 left-0 right-0 z-30 flex flex-col items-center gap-1.5 sm:gap-2 pointer-events-none px-2 sm:px-4">
        {/* Desktop Navigation Helper Hint */}
        {!isMobile && (
          <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[11px] text-slate-300">
            {isDriving ? (
              <>
                <Car className="w-3.5 h-3.5 text-amber-400" />
                <span><b>W:</b> Gas • <b>S:</b> Brake/Reverse • <b>A/D:</b> Steer • <b>Space:</b> Drift • <b>Shift:</b> Nitro Boost • <b>C:</b> Autodrive • <b>R:</b> Reset Car • <b>M:</b> Map • <b>F:</b> Exit</span>
              </>
            ) : (
              <>
                <Footprints className="w-3.5 h-3.5 text-cyan-400" />
                <span><b>W A S D:</b> Walk • <b>Shift:</b> Run • <b>Space:</b> Jump • <b>J/K:</b> Punch/Kick • <b>F:</b> Drive/Hijack • <b>M:</b> Map • <b>T:</b> Day/Night</span>
              </>
            )}
          </div>
        )}

        {/* Fast Travel Dock (desktop only; on touch it covered the controls, the Map has fast travel) */}
        <div className={`${isMobile ? 'hidden' : 'flex'} items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full p-1 sm:p-1.5 rounded-2xl bg-lounge-800/85 backdrop-blur-md border border-white/10 shadow-2xl pointer-events-auto scrollbar-none touch-pan-x`}>
          <div className="flex items-center gap-1 px-2 text-[11px] sm:text-xs font-bold text-slate-400 shrink-0">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Fast Travel:</span>
          </div>

          {/* Scenic Highway cruise jump button */}
          <button
            onClick={handleHighwayTeleport}
            className="flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-[11px] sm:text-xs font-semibold text-amber-300 hover:text-white transition-all whitespace-nowrap border border-amber-500/30 shrink-0"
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
            { id: 'air-hockey', name: 'Air Hockey', icon: '🏒' },
            { id: 'mini-golf', name: 'Mini Golf', icon: '⛳' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handleTeleport(item.id as GameId)}
              className="flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-[11px] sm:text-xs font-medium text-slate-300 hover:text-white transition-all whitespace-nowrap border border-white/5 shrink-0"
            >
              <span>{item.icon}</span>
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Civic Landmark Badge & Interactive Service Action (Garage, Fuel EV, Hospital, Cafe, etc.) */}
      {!nearbyStation && !nearbyNpc && nearbyLandmark && (() => {
        const SERVICE_LABELS: Record<string, string> = {
          'auto-garage': 'Open Garage [E]',
          'fuel-station': 'Refill Nitro [E]',
          'city-hospital': 'Heal 100 HP [E]',
          'medcare-pharmacy': 'Restore +50 HP [E]',
          'metro-cafe': 'Espresso Boost [E]',
          'spice-diner': 'Restore +35 HP [E]',
          'freshmart-shop': 'Start Delivery [E]',
          'national-bank': 'Vault Run [E]',
          'police-hq': 'Police Dispatch [E]',
          'fire-station': 'Emergency Sprint [E]',
        };
        const actionText = SERVICE_LABELS[nearbyLandmark.id];
        return (
          <div className="absolute top-14 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/90 backdrop-blur-md border border-amber-400/40 shadow-xl text-xs">
              <span className="text-base">{nearbyLandmark.icon}</span>
              <span className="font-bold text-white whitespace-nowrap">{nearbyLandmark.name}</span>
              {actionText ? (
                <button
                  onClick={() => worldRef.current?.triggerLandmarkService(nearbyLandmark.id)}
                  className="px-2.5 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 active:scale-95 text-black font-black text-[10px] uppercase tracking-wider whitespace-nowrap"
                >
                  {actionText}
                </button>
              ) : (
                <span className="hidden sm:inline text-[10px] font-bold uppercase text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full">
                  {nearbyLandmark.category}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Compact Vehicle Nitro & Player Health / Espresso Stamina Meter */}
      {(isDriving || playerHealth < 100 || staminaBoostSec > 0) && (
        <div className="hidden sm:flex fixed top-32 left-4 z-25 items-center gap-2 pointer-events-none">
          {isDriving && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-cyan-500/30 text-[11px] font-bold text-slate-200 shadow-lg">
              <Zap className={`w-3.5 h-3.5 ${nitroFuel > 20 ? 'text-cyan-400' : 'text-rose-400 animate-pulse'}`} />
              <span>NITRO</span>
              <div className="w-16 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    nitroFuel > 20 ? 'bg-gradient-to-r from-cyan-400 to-emerald-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${nitroFuel}%` }}
                />
              </div>
              <span className="font-mono text-cyan-300 w-7 text-right">{nitroFuel}%</span>
            </div>
          )}
          {(playerHealth < 100 || staminaBoostSec > 0) && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-emerald-500/30 text-[11px] font-bold text-slate-200 shadow-lg">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              <span>{playerHealth} HP</span>
              {staminaBoostSec > 0 && (
                <span className="text-amber-300 font-mono">☕ {staminaBoostSec}s</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Timed City Mission HUD Banner */}
      {activeMission && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-1.5 rounded-full bg-slate-900/95 border border-emerald-400/50 text-xs font-bold text-white shadow-2xl backdrop-blur-md">
          <span className="text-emerald-300">🚚 {activeMission.title}</span>
          <span className="text-slate-300">→ {activeMission.dropoffLabel} ({Math.round(Math.hypot(playerPos.x - activeMission.dropoffX, playerPos.z - activeMission.dropoffZ))}m)</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black font-mono font-black">
            {activeMission.timeLeft}s
          </span>
          <button
            onClick={() => worldRef.current?.cancelCityMission()}
            className="text-slate-400 hover:text-rose-400"
            title="Cancel Mission"
          >
            ✕
          </button>
        </div>
      )}

      {/* Career & City Progress Drawer */}
      {isProgressOpen && (
        <div className="fixed top-32 left-4 z-45 w-72 rounded-3xl bg-slate-900/95 border border-amber-400/40 p-4 shadow-2xl backdrop-blur-xl text-xs text-slate-200 animate-in fade-in duration-150">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="font-black text-white text-sm">
                Lv.{getDriverLevel(progression.xp).level} • {getDriverLevel(progression.xp).title}
              </div>
              <div className="text-[11px] text-amber-300 font-bold">
                🪙 {progression.coins.toLocaleString()} Coins • {progression.xp} XP
              </div>
            </div>
            <button onClick={() => setIsProgressOpen(false)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mb-3">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-cyan-400"
              style={{ width: `${getDriverLevel(progression.xp).progressPct}%` }}
            />
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-400">🪙 Golden Orbs Found</span>
              <span className="font-mono font-bold text-amber-300">{progression.orbsCollected.length} / {GOLDEN_ORBS.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">🛫 Stunt Ramps Hit</span>
              <span className="font-mono font-bold text-cyan-300">{progression.rampsHit.length} / 4</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">📸 Speed Traps Beaten</span>
              <span className="font-mono font-bold text-orange-300">{progression.trapsBeaten.length} / 4</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">🏆 Arenas Conquered</span>
              <span className="font-mono font-bold text-emerald-300">{progression.gamesWon.length} / 11</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">🚚 City Jobs Done</span>
              <span className="font-mono font-bold text-white">{progression.missionsCompleted}</span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/10 flex gap-2">
            <button
              onClick={() => {
                setIsProgressOpen(false);
                worldRef.current?.startCityMission();
              }}
              className="flex-1 py-1.5 rounded-xl bg-emerald-400 text-black font-black text-[11px] uppercase"
            >
              Start City Job
            </button>
            <button
              onClick={() => {
                setIsProgressOpen(false);
                setIsGarageOpen(true);
              }}
              className="flex-1 py-1.5 rounded-xl bg-amber-400 text-black font-black text-[11px] uppercase"
            >
              Tuner Shop
            </button>
          </div>
        </div>
      )}

      {/* Hint Toast (e.g., pressing F when not near a car) */}
      {hintToast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-in fade-in duration-150">
          <div className="px-4 py-1.5 rounded-full bg-slate-900/90 border border-amber-400/50 text-amber-200 text-xs font-bold shadow-xl backdrop-blur-md">
            {hintToast}
          </div>
        </div>
      )}

      {/* Portrait recommendation: gentle non-trapping prompt placed clear of header & thumb controls */}
      {isMobile && isPortrait && !dismissPortraitWarn && (
        <div className="absolute bottom-48 left-3 right-3 max-w-sm mx-auto z-40 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-950/90 border border-cyan-500/40 shadow-2xl pointer-events-auto">
          <div className="flex items-center gap-2 text-xs text-slate-200">
            <span className="text-lg">📱</span>
            <span>Works best in <b>Landscape mode</b> — rotate your phone.</span>
          </div>
          <button
            onClick={() => setDismissPortraitWarn(true)}
            className="px-2.5 py-1 rounded-lg bg-cyan-500 text-black font-black text-[10px] uppercase shrink-0"
          >
            Got it
          </button>
        </div>
      )}

      {/* Turbo Customs Garage Modal (Swap 7 cars + custom paint/underglow) */}
      <GarageModal
        isOpen={isGarageOpen}
        activeCarId={activeCarId}
        activePaintHex={activePaintHex}
        onClose={() => {
          setIsGarageOpen(false);
          worldRef.current?.syncGarageUpgrades();
        }}
        onSelectCar={(specId) => worldRef.current?.swapPlayerCarSpec(specId)}
        onSelectPaint={(hexColor) => worldRef.current?.customizePlayerCarPaint(hexColor)}
      />

      {/* Interactive Full City Map & Gaming Hubs Modal */}
      <WorldMapModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        stations={stations}
        playerPos={playerPos}
        playerYaw={playerYaw}
        isDriving={isDriving}
        timeOfDay={timeOfDay}
        trafficPositions={trafficPositions}
        parkedCarPositions={parkedCarPositions}
        friendMarker={friendMarker}
        waypoint={waypoint}
        onSetWaypoint={(wp) => {
          setWaypoint(wp);
          if (wp) worldRef.current?.setGpsWaypoint(wp.x, wp.z, wp.label);
          else worldRef.current?.clearGpsWaypoint();
        }}
        onFastTravel={handleTeleport}
        onTeleportCoords={(x, z) => worldRef.current?.teleportToPosition(x, 0, z)}
        onLaunchGame={onLaunchGame}
      />

      {/* Active GPS Waypoint HUD Pill */}
      {waypoint && !isMapOpen && (
        <div className="fixed top-28 right-2 sm:right-4 z-25 flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-900/90 border border-cyan-400/40 text-[11px] font-bold text-cyan-200 shadow-xl backdrop-blur-md">
          <span>📍 {waypoint.label} ({Math.round(Math.hypot(playerPos.x - waypoint.x, playerPos.z - waypoint.z))}m)</span>
          <button
            onClick={() => {
              setWaypoint(null);
              worldRef.current?.clearGpsWaypoint();
            }}
            className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white"
          >
            ✕
          </button>
        </div>
      )}

      <OnlineRoomModal
        isOpen={cityOnline.isRoomOpen}
        title="3D City Co-Op Cruise & Race"
        subtitle="Share a room link to cruise, race, and explore IRAYA City side-by-side."
        gameParam="city"
        roomCode={cityOnline.roomCode}
        netState={cityOnline.netState}
        netTransport={cityOnline.netTransport}
        netMessage={cityOnline.netMessage}
        initialJoinCode={initialJoinCode}
        onHost={cityOnline.hostRoom}
        onJoin={cityOnline.joinRoom}
        onLeave={() => {
          cityOnline.leaveRoom();
          worldRef.current?.clearRemoteFriend();
          setFriendDistM(null);
          setFriendMarker(null);
        }}
        onClose={() => cityOnline.setIsRoomOpen(false)}
      />
    </div>
  );
};
