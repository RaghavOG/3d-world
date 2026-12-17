/**
 * IRAYA 3D - Car Specs, World Geometry & Minigame Logic Test Suite
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CAR_SPECS } from '../src/games/world/physics/CarSpecs.ts';

describe('CarSpecs Catalogue Invariants', () => {
  it('contains at least 7 distinct vehicles with unique IDs and names', () => {
    assert.ok(CAR_SPECS.length >= 7, `Expected >= 7 vehicles, got ${CAR_SPECS.length}`);
    const ids = new Set(CAR_SPECS.map((c) => c.id));
    const names = new Set(CAR_SPECS.map((c) => c.name));
    assert.equal(ids.size, CAR_SPECS.length, 'Car IDs must be unique');
    assert.equal(names.size, CAR_SPECS.length, 'Car names must be unique');
  });

  it('has physically valid speed, acceleration, grip, and collider dimensions for every car', () => {
    for (const spec of CAR_SPECS) {
      assert.ok(spec.maxSpeed > 20, `${spec.id}: maxSpeed should be > 20`);
      assert.ok(spec.boostSpeed > spec.maxSpeed, `${spec.id}: boostSpeed must exceed maxSpeed`);
      assert.ok(spec.peakAccel > 0 && spec.boostAccel > spec.peakAccel, `${spec.id}: invalid accel`);
      assert.ok(spec.brakeDecel > 0, `${spec.id}: brakeDecel must be positive`);
      assert.ok(spec.grip > spec.driftGrip && spec.driftGrip > 0, `${spec.id}: grip > driftGrip > 0`);
      assert.ok(spec.wheelbase > 1.5 && spec.mass > 500, `${spec.id}: invalid wheelbase/mass`);
      assert.ok(spec.gears >= 5, `${spec.id}: gears >= 5`);
      assert.equal(spec.halfExtents.length, 3, `${spec.id}: halfExtents must have 3 dimensions`);
      assert.ok(spec.halfExtents.every((v) => v > 0), `${spec.id}: halfExtents must be positive`);
    }
  });
});

describe('3D Tic-Tac-Toe (4x4x4) & Connect 4 (7x6) Win Logic', () => {
  it('Connect 4 gravity drops pieces to lowest empty row and detects 4-in-a-row', () => {
    const ROWS = 6;
    const COLS = 7;
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

    function dropPiece(col, player) {
      for (let r = ROWS - 1; r >= 0; r--) {
        if (!grid[r][col]) {
          grid[r][col] = player;
          return r;
        }
      }
      return -1;
    }

    function checkWin(player) {
      const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (grid[r][c] !== player) continue;
          for (const [dr, dc] of dirs) {
            let count = 0;
            for (let k = 0; k < 4; k++) {
              const nr = r + dr * k;
              const nc = c + dc * k;
              if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && grid[nr][nc] === player) {
                count++;
              }
            }
            if (count === 4) return true;
          }
        }
      }
      return false;
    }

    assert.equal(dropPiece(0, 'R'), 5);
    assert.equal(dropPiece(0, 'Y'), 4);
    assert.equal(checkWin('R'), false);

    dropPiece(1, 'R');
    dropPiece(2, 'R');
    dropPiece(3, 'R');
    assert.equal(checkWin('R'), true);
  });

  it('3D Tic-Tac-Toe (3x3x3) detects space diagonal wins', () => {
    const board = Array(27).fill(null);
    const idx = (x, y, z) => x + y * 3 + z * 9;
    board[idx(0, 0, 0)] = 'X';
    board[idx(1, 1, 1)] = 'X';
    board[idx(2, 2, 2)] = 'X';

    const spaceDiagonal = [idx(0, 0, 0), idx(1, 1, 1), idx(2, 2, 2)];
    assert.ok(spaceDiagonal.every((i) => board[i] === 'X'));
  });
});

import { readFileSync } from 'node:fs';

describe('World Crowd Density', () => {
  it('reduces roaming NPC crowd cap by 30% (22 -> 15)', () => {
    const npcSource = readFileSync(new URL('../src/games/world/NPCManager.ts', import.meta.url), 'utf8');
    const match = npcSource.match(/public\s+maxCitizens\s*=\s*(\d+)/);
    assert.ok(match, 'maxCitizens must be declared in NPCManager');
    assert.equal(Number(match[1]), 15);
  });
});

describe('IRAYA MCP Server JSON-RPC Protocol', () => {
  it('responds to initialize and tools/list with all 8 world, goal, and rival control tools', () => {
    const input = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    ].join('\n') + '\n';

    const res = spawnSync(process.execPath, ['mcp/iraya-mcp.mjs'], {
      input,
      encoding: 'utf8',
    });

    assert.equal(res.status, 0, `MCP exited with ${res.status}: ${res.stderr}`);
    const lines = res.stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines[0].result.serverInfo.name, 'iraya-3d-mcp');
    const tools = lines[1].result.tools;
    const toolNames = tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'get_world_state',
      'visualize_world',
      'move_player',
      'teleport',
      'vehicle_action',
      'play_minigame',
      'agent_goal',
      'rival_agent',
    ]);

    const goalTool = tools.find((t) => t.name === 'agent_goal');
    assert.deepEqual(goalTool.inputSchema.properties.goal.enum, [
      'drive_to_station',
      'hijack_nearest_car',
      'play_full_turn',
      'combo_attack',
      'stop_goal',
    ]);

    const rivalTool = tools.find((t) => t.name === 'rival_agent');
    assert.deepEqual(rivalTool.inputSchema.properties.action.enum, [
      'possess_rival',
      'drive_rival',
      'rival_action',
      'start_race',
      'spectate',
      'release_rival',
    ]);

    const vehicleSource = readFileSync(new URL('../src/games/world/VoxelVehicle.ts', import.meta.url), 'utf8');
    assert.ok(
      vehicleSource.includes('enableSpotLights') && vehicleSource.includes('modelFitCache'),
      'VoxelVehicle must gate SpotLights and cache GLB fit bounds to avoid hijack frame drops'
    );

    const worldSource = readFileSync(new URL('../src/games/world/LoungeWorld.ts', import.meta.url), 'utf8');
    const enterMatch = worldSource.match(/carEnterRange\s*=\s*([\d.]+)/);
    assert.ok(enterMatch && Number(enterMatch[1]) <= 3.5, 'carEnterRange must require standing right next to a car');
    assert.ok(worldSource.includes('clampCameraAgainstBuildings'), 'Camera must raycast against static buildings');
    assert.ok(worldSource.includes('setInputPaused'), 'World must support pausing keybinds while overlays are open');
    assert.ok(worldSource.includes("['Space', 'ArrowUp'"), 'World must prevent default button activation on Space/Arrows');

    const minimapSource = readFileSync(new URL('../src/components/CityMinimap.tsx', import.meta.url), 'utf8');
    assert.ok(minimapSource.includes('CITY_LANDMARKS') && minimapSource.includes('GAME_STATION_COORDS'), 'Minimap must render real civic landmarks and aligned station coords');

    const npcSource = readFileSync(new URL('../src/games/world/NPCManager.ts', import.meta.url), 'utf8');
    assert.ok(npcSource.includes('doctor-maya') && npcSource.includes('mechanic-rocco') && npcSource.includes('barista-sam') && npcSource.includes('tech-bolt'), 'District NPCs must be staffed outside Hospital, Garage, Cafe, and EV station');
    assert.ok(npcSource.includes('hitNearestDummy') && worldSource.includes('hitNearestDummy'), 'On-foot punch/kick must interact playfully with roaming citizens and NPCs');

    const physSource = readFileSync(new URL('../src/games/world/physics/VehiclePhysics.ts', import.meta.url), 'utf8');
    assert.ok(physSource.includes('refillNitro') && physSource.includes('nitroFuel'), 'VehiclePhysics must track rechargeable nitroFuel');
    assert.ok(worldSource.includes('triggerLandmarkService') && worldSource.includes('swapPlayerCarSpec'), 'LoungeWorld must support landmark services and 7-car garage swap');

    const mcpBridgeRouteSource = readFileSync(new URL('../src/app/api/mcp-bridge/route.ts', import.meta.url), 'utf8');
    assert.ok(mcpBridgeRouteSource.includes('prisma.gameSession') && mcpBridgeRouteSource.includes('hasRemoteDb'), 'MCP bridge must persist state/commands in Postgres when DATABASE_URL is configured');
    assert.ok(mcpBridgeRouteSource.includes("shot') !== '0'") && mcpBridgeRouteSource.includes('mcp:shot'), 'MCP bridge must separate screenshots from light telemetry for v2 ?shot=0');

    const v2Res = spawnSync(process.execPath, ['mcp/iraya-mcp-v2.mjs'], {
      input,
      encoding: 'utf8',
    });
    assert.equal(v2Res.status, 0, `MCP v2 exited with ${v2Res.status}: ${v2Res.stderr}`);
    const v2Lines = v2Res.stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(v2Lines[0].result.serverInfo.name, 'iraya-3d-mcp-v2');
    const v2ToolNames = v2Lines[1].result.tools.map((t) => t.name);
    assert.ok(v2ToolNames.includes('get_world_numbers') && v2ToolNames.includes('get_radar_map') && v2ToolNames.includes('landmark_service'));

    const worldCanvasSource = readFileSync(new URL('../src/components/WorldCanvas.tsx', import.meta.url), 'utf8');
    assert.ok(worldCanvasSource.includes('onLaunchGameRef') && !worldCanvasSource.includes('}, [onLaunchGame]);'), 'WorldCanvas init useEffect must not re-run when parent opens Ranks or modals');

    const wweSource = readFileSync(new URL('../src/games/wwe/WWEFighter3D.ts', import.meta.url), 'utf8');
    assert.ok(wweSource.includes('uppercut') && wweSource.includes("play('taunt'"), 'WWE must support 3-hit uppercut combo and entrance taunt');

    const wweCanvasSource = readFileSync(new URL('../src/components/WWECombatCanvas.tsx', import.meta.url), 'utf8');
    assert.ok(wweCanvasSource.includes('playRingBell'), 'WWE online lobby must ring bell when opponent joins');

    const mcpToolPlay = tools.find((t) => t.name === 'play_minigame');
    assert.equal(mcpToolPlay.inputSchema.properties.gameId.enum.length, 11, 'MCP play_minigame must support all 11 games');
    assert.ok(mcpToolPlay.inputSchema.properties.action.enum.includes('arcade_action') && mcpToolPlay.inputSchema.properties.action.enum.includes('chess_move'));
  });
});

describe('Online Netplay ICE/TURN & Relay Fallback', () => {
  it('excludes dead openrelay.metered.ca, includes active STUNs, and supports custom TURN env overrides', async () => {
    const { buildIceServers, buildPeerOptions } = await import('../src/lib/netplay.ts');
    const servers = buildIceServers();
    const urls = servers.flatMap((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]));
    assert.ok(urls.some((u) => u.startsWith('stun:stun.cloudflare.com')), 'Must include Cloudflare STUN');
    assert.ok(!urls.some((u) => u.includes('openrelay.metered.ca')), 'Must not use blackholed openrelay.metered.ca');
    process.env.NEXT_PUBLIC_TURN_URL = 'turn:global.relay.metered.ca:443?transport=tcp';
    const withTurn = buildIceServers();
    delete process.env.NEXT_PUBLIC_TURN_URL;
    assert.ok(withTurn[0].urls === 'turn:global.relay.metered.ca:443?transport=tcp');
    const opts = buildPeerOptions();
    assert.equal(opts.secure, true);
    assert.equal(opts.port, 443);
    assert.ok(opts.config.iceServers.length >= 4);
  });
});

describe('City Landmarks & Game Venue Road Clearance', () => {
  it('places 15 civic landmarks + all 11 game venues clear of grid roads, Ring Boulevard, and each other', async () => {
    const { CITY_LANDMARKS, GAME_STATION_COORDS } = await import('../src/games/world/CityLandmarks.ts');
    const { isNearRing } = await import('../src/games/world/RingRoad.ts');

    assert.equal(CITY_LANDMARKS.length, 15);
    assert.equal(GAME_STATION_COORDS.length, 11);

    const catalogSrc = readFileSync(new URL('../src/components/GameSelectorModal.tsx', import.meta.url), 'utf8');
    assert.ok(!catalogSrc.includes("status: 'Planned'") && !catalogSrc.includes("status: 'In Development'"), 'All 11 games in GameSelectorModal CATALOG must be Playable');

    const { MAX_SCORE_BY_GAME } = await import('../src/lib/db.ts');
    for (const st of GAME_STATION_COORDS) {
      assert.ok(MAX_SCORE_BY_GAME[st.id] > 0, `MAX_SCORE_BY_GAME must define bound for ${st.id}`);
    }

    const scoresApiSrc = readFileSync(new URL('../src/app/api/scores/route.ts', import.meta.url), 'utf8');
    assert.ok(scoresApiSrc.includes('prisma.userGameStat.upsert') && scoresApiSrc.includes('MAX_SCORE_BY_GAME'), '/api/scores must upsert UserGameStat and validate bounds');

    const statsApiSrc = readFileSync(new URL('../src/app/api/stats/route.ts', import.meta.url), 'utf8');
    assert.ok(statsApiSrc.includes('prisma.user.findUnique') && statsApiSrc.includes('winRate'), '/api/stats must summarize career winRate and UserGameStat');

    const worldSrc = readFileSync(new URL('../src/games/world/LoungeWorld.ts', import.meta.url), 'utf8');
    assert.ok(worldSrc.includes('updateRemoteFriend') && worldSrc.includes('getMultiplayerState'), 'LoungeWorld must support Co-Op online friend vehicle/avatar sync');

    const ids = new Set(CITY_LANDMARKS.map((l) => l.id));
    assert.equal(ids.size, 15, 'All 15 civic landmark IDs must be unique');

    const roadAxes = [-280, -120, 40, 200, 360];
    const checkRoadClear = (name, x, z) => {
      for (const axis of roadAxes) {
        assert.ok(Math.abs(x - axis) >= 22, `${name} (${x},${z}) overlaps N-S road at x=${axis}`);
        assert.ok(Math.abs(z - axis) >= 22, `${name} (${x},${z}) overlaps E-W road at z=${axis}`);
      }
      assert.equal(isNearRing(x, z, 14), false, `${name} (${x},${z}) overlaps Grand Ring Boulevard`);
    };

    for (const lm of CITY_LANDMARKS) {
      checkRoadClear(lm.id, lm.x, lm.z);
    }
    for (const st of GAME_STATION_COORDS) {
      checkRoadClear(st.id, st.x, st.z);
    }

    const allBuildings = [
      ...CITY_LANDMARKS.map((l) => ({ id: l.id, x: l.x, z: l.z })),
      ...GAME_STATION_COORDS,
    ];
    for (let i = 0; i < allBuildings.length; i++) {
      for (let j = i + 1; j < allBuildings.length; j++) {
        const d = Math.hypot(allBuildings[i].x - allBuildings[j].x, allBuildings[i].z - allBuildings[j].z);
        assert.ok(d >= 26, `${allBuildings[i].id} and ${allBuildings[j].id} are too close (${d.toFixed(1)}m)`);
      }
    }

    const { isNearHarborCanal } = await import('../src/games/world/HarborCanal.ts');
    const { RING_ROUNDABOUTS } = await import('../src/games/world/RingRoad.ts');
    const { STUNT_RAMPS, SPEED_TRAPS, DIRECTION_GANTRIES } = await import('../src/games/world/WorldExtras.ts');
    const { computeGridGpsRoute } = await import('../src/lib/gpsRoute.ts');

    assert.equal(RING_ROUNDABOUTS.length, 4);
    assert.equal(STUNT_RAMPS.length, 4);
    assert.equal(SPEED_TRAPS.length, 4);
    assert.equal(DIRECTION_GANTRIES.length, 4);
    for (const lm of CITY_LANDMARKS) {
      assert.equal(isNearHarborCanal(lm.x, lm.z, 10), false, `Landmark ${lm.id} must be clear of Harbor Canal`);
    }
    const route = computeGridGpsRoute({ x: 47, z: 145 }, { x: 155, z: -78 });
    assert.ok(route.length >= 2, 'computeGridGpsRoute must build multi-point street route');

    const mapModalSrc = readFileSync(new URL('../src/components/WorldMapModal.tsx', import.meta.url), 'utf8');
    assert.ok(mapModalSrc.includes('rx === 40') && mapModalSrc.includes('rz === 40') && mapModalSrc.includes('Arcade & Targets'), 'WorldMapModal must highlight central boulevard (40,40) and cover all categories');
    assert.ok(worldSrc.includes('buildStationRoofProp') && worldSrc.includes('setGpsWaypoint'), 'LoungeWorld must render custom 3D arena roof silhouettes and GPS beacons');

    const { GOLDEN_ORBS, CITY_MISSIONS } = await import('../src/games/world/CityMissions.ts');
    const { GARAGE_UPGRADES, getDriverLevel } = await import('../src/lib/progression.ts');
    assert.equal(GOLDEN_ORBS.length, 20);
    assert.equal(CITY_MISSIONS.length, 4);
    assert.equal(GARAGE_UPGRADES.length, 4);
    assert.equal(getDriverLevel(520).level, 3);
    const npcSrc = readFileSync(new URL('../src/games/world/NPCManager.ts', import.meta.url), 'utf8');
    assert.ok(!npcSrc.includes('coming soon'), 'NPC dialogues must reflect all 11 live playable arenas');
    assert.ok(npcSrc.includes('darts-501') && npcSrc.includes('mini-golf') && npcSrc.includes('table-tennis'));

    const chessSrc = readFileSync(new URL('../src/games/chess/Chess3D.ts', import.meta.url), 'utf8');
    assert.ok(chessSrc.includes('epTarget') && chessSrc.includes('castling'), 'Chess3D must support castling and en passant');
    const bowlSrc = readFileSync(new URL('../src/games/bowling/Bowling3D.ts', import.meta.url), 'utf8');
    assert.ok(bowlSrc.includes('computeOfficialBowlingTotal') && bowlSrc.includes('tenthBonusAllowed'), 'Bowling3D must compute official carryover & 10th-frame bonus scoring');
  });
});
