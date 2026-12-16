'use client';

import type { LoungeWorld } from '@/games/world/LoungeWorld';
import type { TicTacToe3D } from '@/games/tictactoe3d/TicTacToe3D';
import type { Connect4_3D } from '@/games/connect4/Connect4_3D';
import type { WWEFighter3D, AttackKind } from '@/games/wwe/WWEFighter3D';
import type { BaseArcadeEngine, ArcadeGameState } from '@/games/ArcadeTypes';
import type { Chess3D } from '@/games/chess/Chess3D';
import type { AIDifficulty, GameId } from './types';
import type { RivalMode } from '@/games/world/RivalAgentManager';

interface BridgeHandlers {
  viewMode: 'world' | 'game';
  activeGameId: GameId;
  launchGame?: (id: GameId) => void;
  exitToWorld?: () => void;
  world?: LoungeWorld | null;
  tictactoe?: TicTacToe3D | null;
  connect4?: Connect4_3D | null;
  wwe?: WWEFighter3D | null;
  arcade?: BaseArcadeEngine | null;
  arcadeState?: ArcadeGameState | null;
}

class McpBrowserBridge {
  private handlers: BridgeHandlers = {
    viewMode: 'world',
    activeGameId: 'wwe-fighters',
  };
  private timer: number | null = null;
  private isAgentActive = false;
  private pendingCapture = false;
  private pendingScreenshot: string | null = null;
  private pendingAcks: Array<{ id: string; ok: boolean; message: string }> = [];
  private activeTimerHandle: number | null = null;

  public start() {
    if (typeof window === 'undefined' || this.timer !== null) return;
    (window as unknown as { __irayaAgent?: McpBrowserBridge }).__irayaAgent = this;

    // On deployed domains (e.g. Vercel), avoid background /api/mcp-bridge polling spam unless explicitly enabled
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const hasOptIn =
      window.location.search.includes('mcp=1') ||
      (() => {
        try {
          return localStorage.getItem('iraya_mcp_enabled') === '1';
        } catch {
          return false;
        }
      })();
    if (!isLocal && !hasOptIn) return;

    // Low-overhead polling (4s when idle, 250ms when an MCP agent is actively connected)
    const tick = async () => {
      try {
        const res = await fetch('/api/mcp-bridge?role=browser', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            active: boolean;
            commands: Array<{ id: string; type: string; payload?: Record<string, unknown> }>;
            captureRequested: boolean;
          };
          this.isAgentActive = !!data.active;
          if (data.captureRequested) {
            this.requestScreenshot();
          }
          for (const cmd of data.commands || []) {
            const ack = await this.executeCommand(cmd.type, cmd.payload || {});
            this.pendingAcks.push({ id: cmd.id, ...ack });
          }

          if (this.isAgentActive || this.pendingAcks.length > 0 || this.pendingScreenshot) {
            const screenshot = this.pendingScreenshot;
            this.pendingScreenshot = null;
            const acks = this.pendingAcks.splice(0, this.pendingAcks.length);
            await fetch('/api/mcp-bridge', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                role: 'browser',
                state: this.buildStateSnapshot(),
                screenshotBase64: screenshot,
                acks,
              }),
            });
          }
        }
      } catch {
        // Ignore transient offline/dev reloads
      } finally {
        const delay = this.isAgentActive ? 250 : 4000;
        this.timer = window.setTimeout(tick, delay);
      }
    };

    this.timer = window.setTimeout(tick, 1200);
  }

  public stop() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.activeTimerHandle !== null) {
      clearTimeout(this.activeTimerHandle);
      this.activeTimerHandle = null;
    }
  }

  public setNav(viewMode: 'world' | 'game', activeGameId: GameId, launchGame: (id: GameId) => void, exitToWorld: () => void) {
    this.handlers.viewMode = viewMode;
    this.handlers.activeGameId = activeGameId;
    this.handlers.launchGame = launchGame;
    this.handlers.exitToWorld = exitToWorld;
  }

  public setWorld(world: LoungeWorld | null) {
    this.handlers.world = world;
  }

  public setTicTacToe(game: TicTacToe3D | null) {
    this.handlers.tictactoe = game;
  }

  public setConnect4(game: Connect4_3D | null) {
    this.handlers.connect4 = game;
  }

  public setWWE(game: WWEFighter3D | null) {
    this.handlers.wwe = game;
  }

  public setArcadeEngine(engine: BaseArcadeEngine | null) {
    this.handlers.arcade = engine;
    if (!engine) this.handlers.arcadeState = null;
  }

  public updateArcadeState(state: ArcadeGameState | null) {
    this.handlers.arcadeState = state;
  }

  /** Called right after renderer.render() in LoungeWorld / BaseGameEngine */
  public onAfterRender(canvas: HTMLCanvasElement | undefined) {
    if (!this.pendingCapture || !canvas) return;
    this.pendingCapture = false;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      this.pendingScreenshot = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    } catch {
      this.pendingScreenshot = null;
    }
  }

  public requestScreenshot() {
    this.pendingCapture = true;
  }

  public buildStateSnapshot(): Record<string, unknown> {
    const w = this.handlers.world;
    const activePos = w ? (w.isDriving ? w.playerCar.group.position : w.playerPosition) : null;
    const worldSnap = w
      ? {
          playerPosition: {
            x: +w.playerPosition.x.toFixed(2),
            y: +w.playerPosition.y.toFixed(2),
            z: +w.playerPosition.z.toFixed(2),
          },
          playerHealth: Math.round(w.playerHealth),
          nitroFuel: w.vehiclePhysics ? Math.round(w.vehiclePhysics.nitroFuel) : 100,
          staminaBoostSec: +w.staminaBoostTimer.toFixed(1),
          activeCar: {
            id: w.activeSpec?.id || 'roadster-gt',
            name: w.activeSpec?.name || 'Apex Roadster',
            paintHex: w.playerCar?.currentAccentTint ?? null,
          },
          mapYawRad: +w.getMapYaw().toFixed(3),
          isDriving: w.isDriving,
          isAutodrive: w.isAutodrive,
          autodriveGoal: w.autodriveTarget
            ? {
                label: w.autodriveTargetLabel,
                x: +w.autodriveTarget.x.toFixed(1),
                z: +w.autodriveTarget.z.toFixed(1),
                remainingM: Math.round((activePos ?? w.playerPosition).distanceTo(w.autodriveTarget)),
              }
            : null,
          isNearCar: w.isNearCar,
          isNearTrafficCar: w.isNearTrafficCar,
          nearCarName: w.nearCarName,
          carSpeedKmh: w.isDriving ? Math.round(Math.abs(w.playerCar.speed) * 3.6) : 0,
          carPosition: w.isDriving
            ? {
                x: +w.playerCar.group.position.x.toFixed(2),
                z: +w.playerCar.group.position.z.toFixed(2),
              }
            : null,
          nearbyStation: w.currentNearbyStation
            ? { id: w.currentNearbyStation.id, title: w.currentNearbyStation.title, status: w.currentNearbyStation.status }
            : null,
          nearbyLandmark: w.currentNearbyLandmark
            ? {
                id: w.currentNearbyLandmark.id,
                name: w.currentNearbyLandmark.name,
                category: w.currentNearbyLandmark.category,
                x: w.currentNearbyLandmark.x,
                z: w.currentNearbyLandmark.z,
              }
            : null,
          nearbyNpc: w.npcManager?.currentNearbyNpc
            ? { name: w.npcManager.currentNearbyNpc.name, dialogue: w.npcManager.currentNearbyNpc.dialogue }
            : null,
          nearestParkedCars: w.cars
            .filter((c) => !(w.isDriving && c.car === w.playerCar))
            .map((c) => ({
              id: c.spec.id,
              name: c.spec.name,
              x: +c.car.group.position.x.toFixed(1),
              z: +c.car.group.position.z.toFixed(1),
              distM: Math.round((activePos ?? w.playerPosition).distanceTo(c.car.group.position)),
            }))
            .sort((a, b) => a.distM - b.distM)
            .slice(0, 4),
          nearbyCitizens: (w.npcManager?.citizens || [])
            .map((c) => ({
              role: c.role,
              state: c.state,
              x: +c.position.x.toFixed(1),
              z: +c.position.z.toFixed(1),
              distM: Math.round((activePos ?? w.playerPosition).distanceTo(c.position)),
            }))
            .sort((a, b) => a.distM - b.distM)
            .slice(0, 6),
          trafficVehicles: (w.trafficManager?.vehicles || [])
            .filter((v) => !v.isDespawned)
            .slice(0, 10)
            .map((v) => ({
              name: v.spec.name,
              x: +v.group.position.x.toFixed(1),
              z: +v.group.position.z.toFixed(1),
              speedMs: +v.speed.toFixed(1),
            })),
          roamingCitizenCount: w.npcManager?.citizens.length || 0,
          rivals: w.rivalManager?.getAllSnapshots() || [],
          spectatingRivalId: w.rivalManager?.spectatedRivalId || null,
          activeRace: activePos ? w.rivalManager?.getRaceSnapshot(activePos) || null : null,
          roadAxes: [-280, -120, 40, 200, 360],
          ringRoad: { cx: 40, cz: 40, radius: 260 },
          landmarks: w.getLandmarkSummary(),
          stations: w.stations.map((s) => ({
            id: s.id,
            title: s.title,
            status: s.status,
            x: s.position.x,
            z: s.position.z,
          })),
        }
      : null;

    const wwe = this.handlers.wwe;
    const wweSnap = wwe
      ? {
          phase: wwe.phase,
          mode: wwe.mode,
          winner: wwe.winner,
          p1Health: Math.round(wwe.fighters?.[0]?.health ?? 100),
          p2Health: Math.round(wwe.fighters?.[1]?.health ?? 100),
          p1Energy: Math.round(wwe.fighters?.[0]?.energy ?? 0),
          p2Energy: Math.round(wwe.fighters?.[1]?.energy ?? 0),
          distance: wwe.fighters ? +wwe.fighters[0].pos.distanceTo(wwe.fighters[1].pos).toFixed(2) : null,
        }
      : null;

    const ttt = this.handlers.tictactoe;
    const tttBoard = ttt?.getBoardSnapshot?.();
    const tttSnap = ttt
      ? {
          currentTurn: ttt.currentTurn,
          isGameOver: ttt.isGameOver,
          isAiThinking: ttt.isAiThinking,
          scoreX: ttt.scoreX,
          scoreO: ttt.scoreO,
          board: tttBoard?.board,
          emptyCells: tttBoard?.emptyCells,
        }
      : null;

    const c4 = this.handlers.connect4;
    const c4Board = c4?.getBoardSnapshot?.();
    const c4Snap = c4
      ? {
          currentTurn: c4.currentTurn,
          isGameOver: c4.isGameOver,
          isAiThinking: c4.isAiThinking,
          scoreYellow: c4.scoreYellow,
          scoreRed: c4.scoreRed,
          validCols: c4Board?.validCols,
          board: c4Board?.board,
        }
      : null;

    return {
      viewMode: this.handlers.viewMode,
      activeGameId: this.handlers.activeGameId,
      world: worldSnap,
      wwe: wweSnap,
      tictactoe: tttSnap,
      connect4: c4Snap,
      arcade: this.handlers.arcadeState ?? null,
    };
  }

  public async executeCommand(type: string, p: Record<string, unknown>): Promise<{ ok: boolean; message: string }> {
    const w = this.handlers.world;

    if (type === 'capture_view') {
      this.requestScreenshot();
      return { ok: true, message: 'Screenshot requested' };
    }

    if (type === 'move_player') {
      if (!w) return { ok: false, message: 'World not active' };
      const dur = Math.min(3000, Math.max(100, Number(p.durationMs) || 500));
      w.keys.forward = !!p.forward;
      w.keys.backward = !!p.backward;
      w.keys.left = !!p.left;
      w.keys.right = !!p.right;
      w.keys.jump = !!p.jump;
      w.isSprinting = !!p.sprint;
      if (this.activeTimerHandle !== null) clearTimeout(this.activeTimerHandle);
      this.activeTimerHandle = window.setTimeout(() => {
        w.keys.forward = false;
        w.keys.backward = false;
        w.keys.left = false;
        w.keys.right = false;
        w.keys.jump = false;
        w.isSprinting = false;
      }, dur);
      return { ok: true, message: `Moving player for ${dur}ms` };
    }

    if (type === 'teleport') {
      if (!w) return { ok: false, message: 'World not active' };
      if (typeof p.stationId === 'string') {
        if (p.stationId === 'highway') {
          w.teleportToPosition(47.2, 0, 145);
          return { ok: true, message: 'Teleported to Scenic Highway' };
        }
        w.teleportTo(p.stationId as GameId);
        return { ok: true, message: `Teleported to ${p.stationId}` };
      }
      if (typeof p.x === 'number' && typeof p.z === 'number') {
        w.teleportToPosition(p.x, 0, p.z);
        return { ok: true, message: `Teleported to (${p.x}, ${p.z})` };
      }
      return { ok: false, message: 'Provide stationId or x & z' };
    }

    if (type === 'vehicle_action') {
      if (!w) return { ok: false, message: 'World not active' };
      const action = String(p.action || '');
      if (action === 'enter_or_hijack' || action === 'exit') {
        w.toggleDriveMode();
        return { ok: true, message: `Toggled drive mode (${action})` };
      }
      if (action === 'toggle_autodrive') {
        if (!w.isDriving) return { ok: false, message: 'Not driving a vehicle' };
        w.isAutodrive = !w.isAutodrive;
        if (!w.isAutodrive) w.activeAutodriveLane = null;
        return { ok: true, message: `Autodrive ${w.isAutodrive ? 'enabled' : 'disabled'}` };
      }
      if (action === 'drive') {
        if (!w.isDriving) return { ok: false, message: 'Not driving a vehicle' };
        const dur = Math.min(4000, Math.max(100, Number(p.durationMs) || 700));
        const throttle = Number(p.throttle) || 0;
        const steer = Number(p.steer) || 0;
        w.keys.forward = throttle > 0;
        w.keys.backward = throttle < 0;
        w.keys.left = steer < 0;
        w.keys.right = steer > 0;
        w.keys.handbrake = !!p.handbrake;
        if (this.activeTimerHandle !== null) clearTimeout(this.activeTimerHandle);
        this.activeTimerHandle = window.setTimeout(() => {
          w.keys.forward = false;
          w.keys.backward = false;
          w.keys.left = false;
          w.keys.right = false;
          w.keys.handbrake = false;
        }, dur);
        return { ok: true, message: `Driving throttle=${throttle} steer=${steer} for ${dur}ms` };
      }
      return { ok: false, message: `Unknown vehicle_action: ${action}` };
    }

    if (type === 'play_minigame') {
      const action = String(p.action || '');
      if (action === 'launch') {
        const gameId = String(p.gameId || 'wwe-fighters') as GameId;
        this.handlers.launchGame?.(gameId);
        return { ok: true, message: `Launched ${gameId}` };
      }
      if (action === 'exit_to_world') {
        this.handlers.exitToWorld?.();
        return { ok: true, message: 'Returned to 3D City' };
      }
      if (action === 'tictactoe_move') {
        const g = this.handlers.tictactoe;
        if (!g) return { ok: false, message: 'Tic-Tac-Toe not active' };
        const idx = Number(p.index);
        g.makeMove(idx, g.currentTurn);
        return { ok: true, message: `Played Tic-Tac-Toe cell ${idx}` };
      }
      if (action === 'connect4_drop') {
        const g = this.handlers.connect4;
        if (!g) return { ok: false, message: 'Connect 4 not active' };
        const col = Number(p.col);
        g.dropToken(col, g.currentTurn);
        return { ok: true, message: `Dropped Connect 4 token in col ${col}` };
      }
      if (action === 'wwe_start') {
        const g = this.handlers.wwe;
        if (!g) return { ok: false, message: 'WWE Arena not active' };
        const diff = (String(p.difficulty || 'medium') as AIDifficulty);
        g.startMatch('vs-ai', diff);
        return { ok: true, message: `Started WWE vs-ai (${diff})` };
      }
      if (action === 'wwe_action') {
        const g = this.handlers.wwe;
        if (!g) return { ok: false, message: 'WWE Arena not active' };
        const move = String(p.wweMove || '');
        if (move === 'punch' || move === 'kick' || move === 'finisher') {
          g.localAttack(move);
          return { ok: true, message: `Executed WWE ${move}` };
        }
        if (move === 'guard_on') {
          g.setTouchGuard(true);
          return { ok: true, message: 'WWE guard on' };
        }
        if (move === 'guard_off') {
          g.setTouchGuard(false);
          return { ok: true, message: 'WWE guard off' };
        }
        if (move === 'move') {
          const x = Number(p.x) || 0;
          const z = Number(p.z) || 0;
          const dur = Math.min(2000, Math.max(100, Number(p.durationMs) || 350));
          g.setTouchMove(x, z);
          window.setTimeout(() => g.setTouchMove(0, 0), dur);
          return { ok: true, message: `Moved WWE fighter (${x}, ${z}) for ${dur}ms` };
        }
      }
      if (action === 'play_full_turn') {
        return this.executePlayFullTurn(p);
      }
      if (action === 'combo_attack') {
        return this.executeWweCombo(p);
      }
      if (action === 'arcade_action') {
        const eng = this.handlers.arcade;
        if (!eng) return { ok: false, message: 'No arcade/sports engine active' };
        const op = String(p.arcadeOp || 'trigger');
        if (op === 'reset') {
          eng.reset();
          return { ok: true, message: 'Reset active arena' };
        }
        if (op === 'nudge') {
          eng.nudgeControl(Number(p.x) || 0, Number(p.z) || 0);
          return { ok: true, message: `Nudged control (${Number(p.x) || 0}, ${Number(p.z) || 0})` };
        }
        if (op === 'set_difficulty' && typeof p.difficulty === 'string') {
          eng.setDifficulty(p.difficulty as AIDifficulty);
          return { ok: true, message: `Set difficulty=${p.difficulty}` };
        }
        eng.triggerPrimaryAction();
        return { ok: true, message: 'Executed primary arena action' };
      }
      if (action === 'chess_move') {
        if (this.handlers.activeGameId !== 'chess-3d' || !this.handlers.arcade) {
          return { ok: false, message: '3D Chess not active' };
        }
        const chess = this.handlers.arcade as Chess3D;
        const fr = Number(p.fr);
        const fc = Number(p.fc);
        const tr = Number(p.tr);
        const tc = Number(p.tc);
        if ([fr, fc, tr, tc].some((n) => Number.isNaN(n))) {
          return { ok: false, message: 'Provide numeric fr, fc, tr, tc (0..7)' };
        }
        chess.applyRemoteMove({ fr, fc, tr, tc });
        return { ok: true, message: `Executed Chess move (${fr},${fc}) -> (${tr},${tc})` };
      }
      return { ok: false, message: `Unknown minigame action: ${action}` };
    }

    if (type === 'agent_goal') {
      const goal = String(p.goal || '');
      if (goal === 'drive_to_station') {
        if (!w) return { ok: false, message: 'World not active' };
        const res = w.driveToGoal({
          stationId: typeof p.stationId === 'string' ? (p.stationId as GameId) : undefined,
          x: typeof p.x === 'number' ? p.x : undefined,
          z: typeof p.z === 'number' ? p.z : undefined,
        });
        return { ok: res.ok, message: res.message };
      }
      if (goal === 'hijack_nearest_car') {
        if (!w) return { ok: false, message: 'World not active' };
        const res = w.hijackNearestCarGoal(typeof p.maxRange === 'number' ? p.maxRange : 45);
        return { ok: res.ok, message: res.message };
      }
      if (goal === 'stop_goal') {
        if (!w) return { ok: false, message: 'World not active' };
        w.clearAutodriveGoal();
        return { ok: true, message: 'Cleared active autopilot goal' };
      }
      if (goal === 'play_full_turn') {
        return this.executePlayFullTurn(p);
      }
      if (goal === 'combo_attack') {
        return this.executeWweCombo(p);
      }
      return { ok: false, message: `Unknown agent_goal: ${goal}` };
    }

    if (type === 'rival_agent') {
      if (!w || !w.rivalManager) return { ok: false, message: 'World not active' };
      const rm = w.rivalManager;
      const action = String(p.action || '');
      const activePos = w.isDriving ? w.playerCar.group.position : w.playerPosition;

      if (action === 'possess_rival') {
        const snap = rm.possessRival({
          rivalId: typeof p.rivalId === 'string' ? p.rivalId : undefined,
          name: typeof p.name === 'string' ? p.name : undefined,
          mode: (p.mode as RivalMode) || 'car',
          vehicleId: typeof p.vehicleId === 'string' ? p.vehicleId : undefined,
          x: typeof p.x === 'number' ? p.x : undefined,
          z: typeof p.z === 'number' ? p.z : undefined,
          playerPos: activePos,
          playerYaw: w.yaw,
        });
        return { ok: true, message: `Possessed rival ${snap.name} (${snap.mode}) at (${snap.x}, ${snap.z})` };
      }

      if (action === 'drive_rival') {
        let targetPos: { x: number; z: number } | undefined;
        let targetLabel: string | undefined;
        if (typeof p.targetStationId === 'string') {
          const st = w.stations.find((s) => s.id === p.targetStationId);
          if (!st) return { ok: false, message: `Unknown targetStationId: ${p.targetStationId}` };
          const pos = st.entrancePosition ?? st.position;
          targetPos = { x: pos.x, z: pos.z };
          targetLabel = st.title;
        } else if (typeof p.x === 'number' && typeof p.z === 'number') {
          targetPos = { x: p.x, z: p.z };
          targetLabel = `(${Math.round(p.x)}, ${Math.round(p.z)})`;
        }
        return rm.driveRival({
          rivalId: typeof p.rivalId === 'string' ? p.rivalId : undefined,
          throttle: typeof p.throttle === 'number' ? p.throttle : undefined,
          steer: typeof p.steer === 'number' ? p.steer : undefined,
          durationMs: typeof p.durationMs === 'number' ? p.durationMs : undefined,
          targetPos,
          targetLabel,
          autodriveToTarget: p.autodriveToTarget !== false,
        });
      }

      if (action === 'rival_action') {
        const move = String(p.move || 'taunt') as 'walk' | 'sprint' | 'punch' | 'kick' | 'taunt' | 'follow_player' | 'stop';
        const res = rm.commandRivalOnFoot({
          rivalId: typeof p.rivalId === 'string' ? p.rivalId : undefined,
          move,
          x: typeof p.x === 'number' ? p.x : undefined,
          z: typeof p.z === 'number' ? p.z : undefined,
          durationMs: typeof p.durationMs === 'number' ? p.durationMs : undefined,
          playerPos: activePos,
          onHitPlayer: w.applyRivalHitToPlayer,
        });
        return { ok: res.ok, message: res.message };
      }

      if (action === 'start_race') {
        const stationId = (typeof p.stationId === 'string' ? p.stationId : 'wwe-fighters') as GameId;
        const st = w.stations.find((s) => s.id === stationId);
        if (!st) return { ok: false, message: `Unknown stationId: ${stationId}` };
        const race = rm.startRace({
          rivalId: typeof p.rivalId === 'string' ? p.rivalId : undefined,
          stationId: st.id,
          stationTitle: st.title,
          finishPos: st.entrancePosition ?? st.position,
          playerPos: activePos,
          playerYaw: w.yaw,
        });
        return {
          ok: true,
          message: `Street race started vs ${race.rivalName} -> ${race.stationTitle} (Player ${race.playerDistM}m, Rival ${race.rivalDistM}m)`,
        };
      }

      if (action === 'spectate') {
        const target = p.target === 'player' ? 'player' : 'rival';
        const res = rm.setSpectateTarget(target, typeof p.rivalId === 'string' ? p.rivalId : undefined);
        if (!res.ok) return { ok: false, message: 'No active AI rival to spectate — spawn one with possess_rival first' };
        return {
          ok: true,
          message: res.spectating ? `Spectating AI Rival ${res.spectating}` : 'Returned camera to Player',
        };
      }

      if (action === 'release_rival') {
        const removed = rm.releaseRival(typeof p.rivalId === 'string' ? p.rivalId : undefined);
        return { ok: removed, message: removed ? 'Released AI rival from city' : 'No rival found to release' };
      }

      return { ok: false, message: `Unknown rival_agent action: ${action}` };
    }

    if (type === 'landmark_service') {
      if (!w) return { ok: false, message: 'World not active' };
      if (typeof p.specId === 'string') {
        const ok = w.swapPlayerCarSpec(p.specId);
        return { ok, message: ok ? `Swapped vehicle to ${p.specId}` : `Unknown car specId: ${p.specId}` };
      }
      if (typeof p.paintHex === 'number') {
        const ok = w.customizePlayerCarPaint(p.paintHex);
        return { ok, message: ok ? `Applied custom paint 0x${p.paintHex.toString(16)}` : 'No vehicle active' };
      }
      if (p.dummyAction === 'punch' || p.dummyAction === 'kick') {
        const res = w.triggerPlayerSpar(p.dummyAction);
        return { ok: true, message: res.hit ? `Struck ${res.rivalName || res.label || 'target'}` : 'Swung strike in air' };
      }
      if (typeof p.landmarkId === 'string') {
        return w.triggerLandmarkService(p.landmarkId);
      }
      return w.triggerLandmarkService();
    }

    return { ok: false, message: `Unknown command: ${type}` };
  }

  private async executePlayFullTurn(p: Record<string, unknown>): Promise<{ ok: boolean; message: string }> {
    if (this.handlers.activeGameId === 'connect4-3d' && this.handlers.connect4) {
      const c4 = this.handlers.connect4;
      if (c4.isGameOver) return { ok: false, message: 'Connect 4 game is already over' };
      if (c4.isAiThinking) return { ok: false, message: 'Connect 4 AI is still thinking' };
      const col = typeof p.col === 'number' ? p.col : c4.getSuggestedColumn();
      if (col < 0 || col > 6) return { ok: false, message: 'No valid Connect 4 columns remaining' };
      c4.dropToken(col, c4.currentTurn);
      if (c4.mode === 'vs-ai' && !c4.isGameOver) {
        await new Promise((r) => setTimeout(r, 620));
      }
      return {
        ok: true,
        message: `Played Connect 4 col ${col}; turn=${c4.currentTurn}, gameOver=${c4.isGameOver}`,
      };
    }

    if (this.handlers.activeGameId === 'tictactoe-3d' && this.handlers.tictactoe) {
      const ttt = this.handlers.tictactoe;
      if (ttt.isGameOver) return { ok: false, message: 'Tic-Tac-Toe game is already over' };
      if (ttt.isAiThinking) return { ok: false, message: 'Tic-Tac-Toe AI is still thinking' };
      const idx = typeof p.index === 'number' ? p.index : ttt.getSuggestedMove();
      if (idx < 0 || idx > 8) return { ok: false, message: 'No empty Tic-Tac-Toe cells remaining' };
      ttt.makeMove(idx, ttt.currentTurn);
      if (ttt.mode === 'vs-ai' && !ttt.isGameOver) {
        await new Promise((r) => setTimeout(r, 620));
      }
      return {
        ok: true,
        message: `Played Tic-Tac-Toe cell ${idx}; turn=${ttt.currentTurn}, gameOver=${ttt.isGameOver}`,
      };
    }

    return { ok: false, message: 'Launch tictactoe-3d or connect4-3d before calling play_full_turn' };
  }

  private executeWweCombo(p: Record<string, unknown>): { ok: boolean; message: string } {
    const g = this.handlers.wwe;
    if (!g) return { ok: false, message: 'WWE Arena not active — launch wwe-fighters first' };
    if (g.phase !== 'fight') {
      const diff = (typeof p.difficulty === 'string' ? p.difficulty : 'medium') as AIDifficulty;
      g.startMatch('vs-ai', diff);
      return { ok: true, message: 'Started WWE match; wait for countdown (~2.5s) then call combo_attack' };
    }
    const seq = Array.isArray(p.sequence) ? (p.sequence as AttackKind[]) : undefined;
    const res = g.executeComboAttack(seq);
    return { ok: res.started, message: res.message };
  }
}

export const mcpBridge = new McpBrowserBridge();
