#!/usr/bin/env node
/**
 * IRAYA 3D — MCP v2 Server (Fast, Pure-Numbers & Text Telemetry Edition)
 * Runs alongside v1 (mcp/iraya-mcp.mjs) without discarding image tools.
 * v2 uses ?shot=0 to skip heavy JPEG base64 transfers (~97% smaller payloads)
 * and outputs compact numeric telemetry + ASCII tactical radar + landmark/garage controls.
 */

import readline from 'node:readline';

const BASE_URL = process.env.IRAYA_URL || 'http://localhost:3001';

const TOOLS = [
  {
    name: 'get_world_numbers',
    description:
      'Ultra-fast numbers-only world state (?shot=0): player coords, speed, nitroFuel, health, nearest cars, citizens, traffic, landmarks, hubs, rivals, and minigame boards with zero base64 image overhead.',
    inputSchema: {
      type: 'object',
      properties: {
        includeRadar: { type: 'boolean', description: 'Include 35x15 ASCII radar text (default true)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_radar_map',
    description:
      'Lowest-token text overview: dense ASCII radar map + nearest distances to hubs, landmarks, cars, citizens, and traffic.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'move_player',
    description: 'Walk, sprint, or jump on foot inside the 3D city.',
    inputSchema: {
      type: 'object',
      properties: {
        forward: { type: 'boolean' },
        backward: { type: 'boolean' },
        left: { type: 'boolean' },
        right: { type: 'boolean' },
        sprint: { type: 'boolean' },
        jump: { type: 'boolean' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'teleport',
    description: 'Fast-travel to any Gaming Hub ID, highway, or (x, z) coordinate.',
    inputSchema: {
      type: 'object',
      properties: {
        stationId: { type: 'string' },
        x: { type: 'number' },
        z: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'vehicle_action',
    description: 'Enter/hijack a nearby parked or road car, drive manually, toggle Pure Pursuit autodrive, or exit.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['enter_or_hijack', 'drive', 'toggle_autodrive', 'exit'] },
        throttle: { type: 'number' },
        steer: { type: 'number' },
        handbrake: { type: 'boolean' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'landmark_service',
    description:
      'Trigger civic landmark services & actions: swap between all 7 cars (specId), apply metallic paint/underglow (paintHex), refill nitro (fuel-station), heal/espresso (city-hospital, metro-cafe), or punch/kick nearby dummy citizens (dummyAction).',
    inputSchema: {
      type: 'object',
      properties: {
        landmarkId: {
          type: 'string',
          enum: ['auto-garage', 'fuel-station', 'city-hospital', 'medcare-pharmacy', 'metro-cafe', 'spice-diner'],
        },
        specId: {
          type: 'string',
          description: 'roadster-gt | hyper-gt | suv-luxury | cyber-police | crimson-coupe | venom-x1 | phantom-drift',
        },
        paintHex: { type: 'number', description: 'RGB color integer e.g. 0x06b6d4' },
        dummyAction: { type: 'string', enum: ['punch', 'kick'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'play_minigame',
    description: 'Launch/exit 3D mini-games and make Tic-Tac-Toe, Connect 4, or WWE moves/combos.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'launch',
            'exit_to_world',
            'tictactoe_move',
            'connect4_drop',
            'play_full_turn',
            'wwe_start',
            'wwe_action',
            'combo_attack',
            'arcade_action',
            'chess_move',
          ],
        },
        gameId: {
          type: 'string',
          enum: [
            'wwe-fighters',
            'tictactoe-3d',
            'connect4-3d',
            'tower-stacker',
            'air-hockey',
            'darts-501',
            'mini-golf',
            'bowling',
            'chess-3d',
            'pool-8ball',
            'table-tennis',
          ],
        },
        arcadeOp: { type: 'string', enum: ['trigger', 'nudge', 'reset', 'set_difficulty'] },
        fr: { type: 'number' },
        fc: { type: 'number' },
        tr: { type: 'number' },
        tc: { type: 'number' },
        index: { type: 'number' },
        col: { type: 'number' },
        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
        wweMove: { type: 'string', enum: ['punch', 'kick', 'finisher', 'guard_on', 'guard_off', 'move'] },
        sequence: { type: 'array', items: { type: 'string', enum: ['punch', 'kick', 'finisher'] } },
        x: { type: 'number' },
        z: { type: 'number' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'agent_goal',
    description: 'Execute high-level autonomous goals: drive_to_station, hijack_nearest_car, play_full_turn, combo_attack, stop_goal.',
    inputSchema: {
      type: 'object',
      required: ['goal'],
      properties: {
        goal: {
          type: 'string',
          enum: ['drive_to_station', 'hijack_nearest_car', 'play_full_turn', 'combo_attack', 'stop_goal'],
        },
        stationId: { type: 'string' },
        x: { type: 'number' },
        z: { type: 'number' },
        maxRange: { type: 'number' },
        col: { type: 'number' },
        index: { type: 'number' },
        sequence: { type: 'array', items: { type: 'string', enum: ['punch', 'kick', 'finisher'] } },
        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'rival_agent',
    description: 'Spawn/possess named AI Rival cars or fighters, street-race, spar, or spectate.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['possess_rival', 'drive_rival', 'rival_action', 'start_race', 'spectate', 'release_rival'],
        },
        rivalId: { type: 'string' },
        name: { type: 'string' },
        mode: { type: 'string', enum: ['car', 'fighter', 'on_foot'] },
        vehicleId: { type: 'string' },
        stationId: { type: 'string' },
        targetStationId: { type: 'string' },
        autodriveToTarget: { type: 'boolean' },
        target: { type: 'string', enum: ['rival', 'player'] },
        move: { type: 'string', enum: ['walk', 'sprint', 'punch', 'kick', 'taunt', 'follow_player', 'stop'] },
        throttle: { type: 'number' },
        steer: { type: 'number' },
        x: { type: 'number' },
        z: { type: 'number' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
];

async function bridgeGet(extra = '') {
  const res = await fetch(`${BASE_URL}/api/mcp-bridge?role=agent&shot=0${extra}`);
  if (!res.ok) throw new Error(`Bridge GET failed: ${res.status}`);
  return res.json();
}

async function bridgeCommand(type, payload = {}) {
  const res = await fetch(`${BASE_URL}/api/mcp-bridge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'agent', type, payload }),
  });
  if (!res.ok) throw new Error(`Bridge POST failed: ${res.status}`);
  const { id } = await res.json();

  const deadline = Date.now() + 2800;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 90));
    const poll = await bridgeGet(`&cmdId=${encodeURIComponent(id)}`);
    if (poll.commandResult) {
      return { ack: poll.commandResult, state: compactState(poll.state), connected: poll.connected };
    }
  }
  const latest = await bridgeGet();
  return {
    ack: { ok: latest.connected, message: latest.connected ? 'Queued' : 'No active browser tab connected' },
    connected: latest.connected,
    state: compactState(latest.state),
  };
}

function compactState(state) {
  if (!state) return null;
  const w = state.world;
  if (!w) return state;
  return {
    view: state.viewMode,
    game: state.activeGameId,
    pos: w.isDriving && w.carPosition ? [w.carPosition.x, w.carPosition.z] : [w.playerPosition?.x, w.playerPosition?.z],
    yaw: w.mapYawRad,
    hp: w.playerHealth,
    nitro: w.nitroFuel,
    staminaSec: w.staminaBoostSec,
    driving: w.isDriving,
    kmh: w.carSpeedKmh,
    car: w.activeCar,
    auto: w.isAutodrive,
    goal: w.autodriveGoal,
    nearStation: w.nearbyStation,
    nearLandmark: w.nearbyLandmark,
    nearNpc: w.nearbyNpc?.name || null,
    cars: w.nearestParkedCars,
    citizens: w.nearbyCitizens,
    traffic: w.trafficVehicles,
    rivals: w.rivals,
    race: w.activeRace,
    wwe: state.wwe,
    ttt: state.tictactoe,
    c4: state.connect4,
    arcade: state.arcade,
  };
}

function buildCompactRadar(state) {
  const w = state?.world;
  if (!w) return `(No live state — open ${BASE_URL}/?mcp=1)`;
  const px = w.isDriving && w.carPosition ? w.carPosition.x : w.playerPosition.x;
  const pz = w.isDriving && w.carPosition ? w.carPosition.z : w.playerPosition.z;
  const rows = 15;
  const cols = 35;
  const span = 220;
  const grid = Array.from({ length: rows }, () => Array(cols).fill('.'));

  const plot = (wx, wz, ch) => {
    const c = Math.round(((wx - px) / span + 0.5) * (cols - 1));
    const r = Math.round(((wz - pz) / span + 0.5) * (rows - 1));
    if (r >= 0 && r < rows && c >= 0 && c < cols) grid[r][c] = ch;
  };

  for (const lm of w.landmarks || []) plot(lm.x, lm.z, 'L');
  for (const s of w.stations || []) plot(s.x, s.z, 'H');
  for (const b of w.nearbyCitizens || []) plot(b.x, b.z, 'B');
  for (const tv of w.trafficVehicles || []) plot(tv.x, tv.z, 'T');
  for (const rv of w.rivals || []) plot(rv.x, rv.z, 'R');
  if (w.activeRace) plot(w.activeRace.finishX, w.activeRace.finishZ, '*');
  plot(px, pz, w.isDriving ? 'C' : '@');

  const header = `IRAYA v2 Radar ${span}m | ${w.isDriving ? `Car(${w.activeCar?.name}, ${w.carSpeedKmh}km/h, Nitro=${w.nitroFuel}%)` : `Walk(HP=${w.playerHealth})`} @ [${px},${pz}] | H=Hub L=Landmark B=Dummy T=Traffic R=Rival`;
  return [header, ...grid.map((r) => r.join(''))].join('\n');
}

async function handleToolCall(name, args = {}) {
  if (name === 'get_world_numbers') {
    const data = await bridgeGet();
    const compact = {
      connected: data.connected,
      updatedAt: data.updatedAt,
      state: compactState(data.state),
    };
    const text =
      args.includeRadar !== false && data.state
        ? `${buildCompactRadar(data.state)}\n${JSON.stringify(compact)}`
        : JSON.stringify(compact);
    return { content: [{ type: 'text', text }] };
  }

  if (name === 'get_radar_map') {
    const data = await bridgeGet();
    const w = data.state?.world;
    const summary = w
      ? JSON.stringify({
          connected: data.connected,
          pos: w.isDriving && w.carPosition ? [w.carPosition.x, w.carPosition.z] : [w.playerPosition?.x, w.playerPosition?.z],
          kmh: w.carSpeedKmh,
          hp: w.playerHealth,
          nitro: w.nitroFuel,
          cars: w.nearestParkedCars,
          citizens: w.nearbyCitizens,
          landmarks: (w.landmarks || []).slice(0, 15),
        })
      : JSON.stringify({ connected: data.connected });
    return { content: [{ type: 'text', text: `${buildCompactRadar(data.state)}\n${summary}` }] };
  }

  const res = await bridgeCommand(name, args);
  return { content: [{ type: 'text', text: JSON.stringify(res) }] };
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === 'notifications/initialized') return;

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'iraya-3d-mcp-v2', version: '2.0.0' },
        },
      });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments);
      send({ jsonrpc: '2.0', id, result });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: String(err) }] },
      });
    }
  }
});
